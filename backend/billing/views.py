
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.db.models import (
    Count,
    DecimalField,
    ExpressionWrapper,
    F,
    Sum,
)
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from orders.models import Order, OrderItem, Shipment
from stores.models import Product, Store, Variant

from .limits import current_plan, product_limit
from .models import Subscription


class StatsView(APIView):
    """أرقام لوحة التحكم. الطلبات الملغية مش بتتحسب."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        store = get_object_or_404(Store, owner=request.user)

        today = timezone.localtime().replace(
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        )

        valid = Order.objects.filter(store=store).exclude(
            status__in=["cancelled", "returned"]
        )

        def block(since):
            a = valid.filter(
                created_at__gte=since
            ).aggregate(
                r=Sum("total"),
                n=Count("id"),
            )

            return {
                "revenue": str(a["r"] or 0),
                "orders": a["n"],
            }

        # آخر 14 يوم
        start = today - timedelta(days=13)

        rows = {
            r["day"]: r
            for r in (
                valid.filter(created_at__gte=start)
                .annotate(day=TruncDate("created_at"))
                .values("day")
                .annotate(
                    r=Sum("total"),
                    n=Count("id"),
                )
            )
        }

        series = []

        for i in range(14):
            d = (start + timedelta(days=i)).date()
            row = rows.get(d)

            series.append({
                "day": d.isoformat(),
                "revenue": float(row["r"]) if row else 0,
                "orders": row["n"] if row else 0,
            })

        # حساب إيرادات المنتجات
        revenue_expression = ExpressionWrapper(
            F("price") * F("qty"),
            output_field=DecimalField(
                max_digits=14,
                decimal_places=2,
            ),
        )

        top = (
            OrderItem.objects.filter(order__store=store)
            .exclude(
                order__status__in=["cancelled", "returned"]
            )
            .values("name")
            .annotate(
                qty=Sum("qty"),
                revenue=Sum(revenue_expression),
            )
            .order_by("-qty")[:5]
        )

        return Response({
            "today": block(today),
            "week": block(today - timedelta(days=6)),
            "month": block(today - timedelta(days=29)),

            "new_orders": valid.filter(status="new").count(),

            "uncollected": str(
                valid.filter(is_paid=False)
                .aggregate(r=Sum("total"))["r"] or 0
            ),

            "carrier_pending": self.carrier_pending(store),
            "quality": self.quality(store),
            "low_stock": self.low_stock(store),

            "series": series,

            "top": [
                {
                    "name": t["name"],
                    "qty": t["qty"],
                    "revenue": str(t["revenue"]),
                }
                for t in top
            ],
        })

    @staticmethod
    def carrier_pending(store):
        """شحنات اتسلمت وفلوسها لسه ماوصلتش للتاجر."""

        a = Shipment.objects.filter(
            order__store=store,
            status="delivered",
            settled=False,
        ).aggregate(
            n=Count("id"),
            amount=Sum("cod_amount"),
        )

        return {
            "count": a["n"],
            "amount": str(a["amount"] or 0),
        }

    @staticmethod
    def quality(store):
        """مؤشرات الجودة آخر 30 يوم."""

        since = timezone.now() - timedelta(days=30)

        qs = Order.objects.filter(
            store=store,
            created_at__gte=since,
        )

        c = {
            r["status"]: r["n"]
            for r in qs.values("status").annotate(n=Count("id"))
        }

        total = sum(c.values())

        done = c.get("delivered", 0) + c.get("returned", 0)

        confirmed = qs.filter(is_confirmed=True).count()

        return {
            "total": total,
            "delivered": c.get("delivered", 0),
            "returned": c.get("returned", 0),
            "cancelled": c.get("cancelled", 0),
            "confirmed": confirmed,

            "return_rate": (
                round(100 * c.get("returned", 0) / done)
                if done else None
            ),

            "confirm_rate": (
                round(100 * confirmed / total)
                if total else None
            ),
        }

    @staticmethod
    def low_stock(store, limit=3):
        items = [
            {
                "name": p.name,
                "stock": p.stock,
            }
            for p in Product.objects.filter(
                store=store,
                is_active=True,
                stock__lte=limit,
                variants__isnull=True,
            )[:10]
        ]

        items += [
            {
                "name": f"{v.product.name} - {v.label}",
                "stock": v.stock,
            }
            for v in Variant.objects.filter(
                product__store=store,
                product__is_active=True,
                stock__lte=limit,
            ).select_related("product")[:10]
        ]

        return sorted(
            items,
            key=lambda x: x["stock"],
        )[:10]


class PlanView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sub = Subscription.objects.filter(
            owner=request.user
        ).first()

        return Response({
            "plan": current_plan(request.user),
            "expires_at": sub.expires_at if sub else None,
            "product_limit": product_limit(request.user),
            "products": Product.objects.filter(
                store__owner=request.user
            ).count(),
            "upgrade_whatsapp": settings.UPGRADE_WHATSAPP,
            "username": request.user.username,
        })


class HealthView(APIView):
    """بيقول إن الموقع والقاعدة شغالين."""

    permission_classes = []
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        try:
            connection.ensure_connection()
        except Exception:
            return Response(
                {"ok": False},
                status=503,
            )

        return Response({"ok": True})


class TlsCheckView(APIView):
    """Caddy بيسأله قبل ما يطلب شهادة HTTPS لدومين فرعي."""

    permission_classes = []
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        domain = (
            request.query_params.get("domain") or ""
        ).strip().lower()

        root = getattr(settings, "ROOT_DOMAIN", "")

        if root and domain in (root, f"www.{root}"):
            return HttpResponse(status=200)

        if root and domain.endswith("." + root):
            sub = domain[: -(len(root) + 1)]

            if "." not in sub and Store.objects.filter(
                slug__iexact=sub
            ).exists():
                return HttpResponse(status=200)

        return HttpResponse(status=404)
