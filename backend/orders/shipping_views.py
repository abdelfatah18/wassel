import re
import secrets
from decimal import Decimal

from django.conf import settings
from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from stores.models import Store
from . import crypto
from .carriers import BostaClient, BostaError, build_bosta_payload, cod_for
from .governorates import GOVERNORATES
from .models import CarrierAccount, Order, Shipment
from .serializers import OrderSerializer, ShipmentSerializer
from .services import bosta_state_map, sync_shipment
from .views import restock

def _store(user):
    return get_object_or_404(Store, owner=user)

def _account(store):
    acct, _ = CarrierAccount.objects.get_or_create(store=store, defaults={"webhook_secret": secrets.token_urlsafe(24)})
    return acct

def _client(acct):
    if not acct.api_key_enc:
        raise ValidationError({"carrier": "اربط حساب Bosta الأول من صفحة شركة الشحن"})
    try:
        return BostaClient(crypto.decrypt(acct.api_key_enc), acct.environment)
    except Exception:
        raise ValidationError({"carrier": "مقدرناش نفك تشفير المفتاح. احفظ مفتاح Bosta تاني."})

def _carrier_data(store, acct):
    site = getattr(settings, "SITE_URL", "http://localhost:5173").rstrip("/")
    return {
        "provider": "bosta", "environment": acct.environment, "has_key": bool(acct.api_key_enc),
        "key_last4": acct.key_last4, "city_map": acct.city_map,
        "webhook_url": f"{site}/api/webhooks/bosta/{store.id}/?secret={acct.webhook_secret}",
    }

class CarrierView(APIView):
    """إعدادات ربط شركة الشحن. المفتاح بيتخزن مشفّر ومابنرجّعوش أبدًا."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        store = _store(request.user)
        return Response(_carrier_data(store, _account(store)))

    def put(self, request):
        store = _store(request.user)
        acct = _account(store)
        d = request.data
        if "environment" in d:
            if d["environment"] not in ("staging", "production"):
                raise ValidationError({"environment": "بيئة غلط"})
            acct.environment = d["environment"]
        if d.get("clear_key"):
            acct.api_key_enc, acct.key_last4 = "", ""
        key = str(d.get("api_key") or "").strip()
        if key:
            try:
                acct.api_key_enc = crypto.encrypt(key)
            except ImportError:
                raise ValidationError({"api_key": "السيرفر محتاج مكتبة cryptography (pip install cryptography)"})
            acct.key_last4 = key[-4:]
        if "city_map" in d:
            cm = d["city_map"]
            if not isinstance(cm, dict):
                raise ValidationError({"city_map": "صيغة غلط"})
            clean = {}
            for g, code in cm.items():
                code = str(code or "").strip()
                if g not in GOVERNORATES or not re.fullmatch(r"[A-Za-z0-9_-]{0,20}", code):
                    raise ValidationError({"city_map": f"قيمة غلط عند {g}"})
                if code:
                    clean[g] = code
            acct.city_map = clean
        acct.save()
        return Response(_carrier_data(store, acct))

class CarrierTestView(APIView):
    """بيجرّب الاتصال بـ Bosta وبيرجّع قايمة المدن (أحسن محاولة لقراءتها) عشان تربط محافظاتك بأكوادها."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        acct = _account(_store(request.user))
        try:
            res = _client(acct).cities()
        except BostaError as e:
            raise ValidationError({"carrier": str(e)})
        items = res if isinstance(res, list) else (res.get("data") or res.get("cities") or []) if isinstance(res, dict) else []
        cities = []
        for c in items if isinstance(items, list) else []:
            if isinstance(c, dict):
                name = c.get("nameAr") or c.get("name") or ""
                code = c.get("code") or c.get("cityCode") or ""
                cities.append({"name": str(name), "code": str(code)})
        sample = list(items[0].keys()) if isinstance(items, list) and items and isinstance(items[0], dict) else []
        return Response({"ok": True, "cities": cities, "sample_keys": sample})

class ShipOrderView(APIView):
    """اشحن الطلب: يدوي (رقم تتبع من عندك) أو عن طريق Bosta."""
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(Order.objects.select_related("store"), pk=pk, store__owner=request.user)
        if order.status in ("cancelled", "returned", "delivered"):
            raise ValidationError({"carrier": "الطلب ده اتقفل ومينفعش يتشحن"})
        if getattr(order, "shipment", None):
            raise ValidationError({"carrier": "الطلب ده له شحنة بالفعل"})
        carrier = request.data.get("carrier")

        if carrier == "manual":
            tracking = str(request.data.get("tracking_number") or "").strip()[:60]
            if not tracking:
                raise ValidationError({"tracking_number": "اكتب رقم التتبع"})
            ship = Shipment.objects.create(
                order=order, carrier="manual", carrier_name=str(request.data.get("carrier_name") or "").strip()[:40],
                tracking_number=tracking, cod_amount=cod_for(order),
            )
            new_status = "shipped"
        elif carrier == "bosta":
            acct = _account(order.store)
            code = acct.city_map.get(order.governorate)
            if not code:
                raise ValidationError({"carrier": f"حدد كود مدينة Bosta لمحافظة {order.governorate or '(بدون محافظة)'} من صفحة شركة الشحن"})
            site = getattr(settings, "SITE_URL", "http://localhost:5173").rstrip("/")
            hook = f"{site}/api/webhooks/bosta/{order.store_id}/?secret={acct.webhook_secret}"
            try:
                res = _client(acct).create_delivery(build_bosta_payload(order, code, hook))
            except BostaError as e:
                raise ValidationError({"carrier": str(e)})
            data = res.get("data", res) if isinstance(res, dict) else {}
            tracking = str(data.get("trackingNumber") or "")
            ship = Shipment.objects.create(
                order=order, carrier="bosta", tracking_number=tracking, external_id=str(data.get("_id") or ""),
                cod_amount=cod_for(order), last_payload=res if isinstance(res, dict) else {},
            )
            new_status = "preparing"
            if not tracking:
                # الشحنة اتعملت عند Bosta لكن مقدرناش نقرا رقمها: بنسجلها عشان ماتتكررش
                raise ValidationError({"carrier": f"الشحنة اتعملت عند Bosta لكن مقدرناش نقرا رقم التتبع. ابحث عن WASSEL-{order.id} في لوحة Bosta وحط الرقم يدويًا."})
        else:
            raise ValidationError({"carrier": "اختار طريقة الشحن"})

        if order.status in ("new", "preparing"):
            order.status = new_status
            order.save(update_fields=["status"])
        return Response(OrderSerializer(Order.objects.get(pk=order.pk), context={"request": request}).data, status=201)

class ShipmentViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """البائع يعدّل رقم التتبع ويعلّم إن فلوس الشحنة وصلته."""
    serializer_class = ShipmentSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]
    def get_queryset(self):
        return Shipment.objects.filter(order__store__owner=self.request.user)
    def perform_update(self, serializer):
        ship = serializer.save()
        if ship.settled and not ship.order.is_paid:
            ship.order.is_paid = True
            ship.order.save(update_fields=["is_paid"])

class BostaWebhookView(APIView):
    """Bosta بتبعت هنا كل تغيير في حالة الشحنة. الأمان: السر في الرابط (بيتقارن بطريقة آمنة)."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    def post(self, request, store_id):
        acct = CarrierAccount.objects.filter(store_id=store_id).first()
        secret = str(request.query_params.get("secret") or "")
        if not acct or not secrets.compare_digest(secret, acct.webhook_secret):
            return Response(status=401)
        data = request.data if isinstance(request.data, dict) else {}
        tracking = str(data.get("trackingNumber") or "")
        ship = Shipment.objects.filter(order__store_id=store_id, tracking_number=tracking).select_related("order").first() if tracking else None
        if not ship:
            return Response({"ok": True})  # شحنة مش عندنا، نتجاهلها من غير ما نرجّع خطأ

        state = data.get("state")
        ship.state_code = state if isinstance(state, int) else None
        ship.exception_reason = str(data.get("exceptionReason") or "")[:200]
        ship.last_payload = data
        target = bosta_state_map().get(str(state))  # بس لو خريطة الحالات متظبطة
        order = ship.order
        if target and order.status not in ("cancelled", "returned") and order.status != target:
            order.status = target
            order.save(update_fields=["status"])
            if target == "returned":
                restock(order)
        ship.save()
        if target:
            sync_shipment(order)
        return Response({"ok": True})
