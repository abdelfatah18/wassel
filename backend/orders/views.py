from datetime import timedelta
from decimal import Decimal, InvalidOperation
from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from stores.models import Product, Store, Variant
from .models import BlockedPhone, Coupon, Order, OrderItem, ShippingRate
from .services import customer_stats, norm_phone, notify_new_order, sync_shipment
from .serializers import (BlockedPhoneSerializer, CheckoutSerializer, CouponSerializer, OrderSerializer,
                          ShippingRateSerializer, TrackSerializer)

def restock(order):
    """بيرجّع كميات الطلب للمخزون (لما الطلب يتلغي)."""
    for it in order.items.all():
        if it.variant_id:
            Variant.objects.filter(pk=it.variant_id).update(stock=F("stock") + it.qty)
        elif it.product_id:
            Product.objects.filter(pk=it.product_id).update(stock=F("stock") + it.qty)

def phone_matches(order, phone):
    """بنقارن آخر 10 أرقام، فـ 0101.. و+20101.. والأرقام العربي يتطابقوا."""
    a, b = norm_phone(order.phone), norm_phone(phone)
    return len(b) >= 9 and a == b

def apply_coupon(store, code, subtotal, lock=False):
    qs = Coupon.objects.filter(store=store, code=code.strip().upper())
    if lock:
        qs = qs.select_for_update()
    coupon = qs.first()
    if not coupon:
        raise ValidationError({"coupon": "كود الخصم غلط"})
    try:
        return coupon, coupon.discount_for(subtotal)
    except ValueError as e:
        raise ValidationError({"coupon": str(e)})

class PreviewCouponView(APIView):
    """بيعرّف العميل الخصم قبل ما يأكد الطلب. الحساب النهائي بيتعمل عند إنشاء الطلب."""
    permission_classes = [AllowAny]
    def post(self, request, slug):
        store = get_object_or_404(Store, slug=slug)
        try:
            subtotal = Decimal(str(request.data.get("subtotal", 0)))
        except InvalidOperation:
            raise ValidationError({"coupon": "مبلغ غلط"})
        _, discount = apply_coupon(store, str(request.data.get("code", "")), subtotal)
        return Response({"discount": str(discount)})

class CreateOrderView(APIView):
    """السعر والخصم بيتحسبوا هنا من قاعدة البيانات، مش من اللي جاي من المتصفح."""
    permission_classes = [AllowAny]

    def post(self, request, slug):
        store = get_object_or_404(Store, slug=slug)
        s = CheckoutSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data

        # نجمّع الكميات لكل (منتج، اختيار) عشان لو اتكرر نفس الصنف
        # حماية من الطلبات الوهمية والمتكررة
        key = norm_phone(d["phone"])
        if len(key) < 9:
            raise ValidationError({"phone": "رقم الموبايل غير صحيح"})
        if BlockedPhone.objects.filter(store=store, phone_key=key).exists():
            raise ValidationError({"phone": "مقدرناش نستلم طلبك حاليًا. كلّم المتجر على واتساب."})
        recent = Order.objects.filter(store=store, phone_key=key, status="new",
                                      created_at__gte=timezone.now() - timedelta(minutes=10)).first()
        if recent:
            raise ValidationError({"order": f"عندك طلب (#{recent.id}) لسه متسجل من دقايق. تابعه من صفحة تتبع الطلب."})

        qty_by_key = {}
        for it in d["items"]:
            key = (it["id"], it.get("variant"))
            qty_by_key[key] = qty_by_key.get(key, 0) + it["qty"]
        pids = {k[0] for k in qty_by_key}
        vids = {k[1] for k in qty_by_key if k[1]}

        with transaction.atomic():
            products = {
                p.id: p
                for p in Product.objects.select_for_update().filter(store=store, is_active=True, id__in=pids)
            }
            variants = {
                v.id: v
                for v in Variant.objects.select_for_update().filter(product_id__in=list(products), id__in=vids)
            }
            order = Order.objects.create(store=store, customer_name=d["name"], phone=d["phone"], phone_key=key, address=d["address"])
            subtotal = Decimal("0")
            for (pid, vid), qty in qty_by_key.items():
                p = products.get(pid)
                if not p:
                    raise ValidationError({"items": "منتج في السلة مبقاش متاح"})
                if Variant.objects.filter(product=p).exists():
                    # المنتج له اختيارات (مقاس/لون): لازم العميل يكون اختار واحد، والمخزون بيتخصم منه
                    v = variants.get(vid) if vid else None
                    if not v or v.product_id != pid:
                        raise ValidationError({"items": f"اختار الاختيار المطلوب لـ {p.name}"})
                    if v.stock < qty:
                        raise ValidationError({"items": f"المتاح من {p.name} ({v.label}) هو {v.stock} فقط"})
                    v.stock -= qty
                    v.save(update_fields=["stock"])
                    price, name = (v.price_override if v.price_override is not None else p.price), f"{p.name} - {v.label}"
                else:
                    v = None
                    if p.stock < qty:
                        raise ValidationError({"items": f"المتاح من {p.name} هو {p.stock} فقط"})
                    p.stock -= qty
                    p.save(update_fields=["stock"])
                    price, name = p.price, p.name
                OrderItem.objects.create(order=order, product=p, variant=v, name=name, price=price, qty=qty)
                subtotal += price * qty

            discount, code = Decimal("0"), ""
            if d.get("coupon", "").strip():
                coupon, discount = apply_coupon(store, d["coupon"], subtotal, lock=True)
                coupon.used_count += 1
                coupon.save(update_fields=["used_count"])
                code = coupon.code

            # مصاريف الشحن: لو البائع حدد أسعار، لازم العميل يختار محافظة ليها سعر (أو "باقي المحافظات")
            rates = {r.governorate: r.fee for r in ShippingRate.objects.filter(store=store)}
            gov, fee = d.get("governorate", "").strip(), Decimal("0")
            if rates:
                if not gov:
                    raise ValidationError({"governorate": "اختار المحافظة"})
                if gov in rates:
                    fee = rates[gov]
                elif "*" in rates:
                    fee = rates["*"]
                else:
                    raise ValidationError({"governorate": "التوصيل مش متاح لمحافظتك"})

            order.subtotal, order.discount, order.coupon_code = subtotal, discount, code
            order.governorate, order.shipping_fee = gov, fee
            order.total = subtotal - discount + fee
            order.save(update_fields=["subtotal", "discount", "coupon_code", "governorate", "shipping_fee", "total"])
        notify_new_order(order)
        return Response({"id": order.id, "total": str(order.total), "discount": str(discount), "shipping_fee": str(fee)}, status=status.HTTP_201_CREATED)

class OrderViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return Order.objects.filter(store__owner=self.request.user).prefetch_related("items")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.action == "list":
            store_id = Store.objects.filter(owner=self.request.user).values_list("id", flat=True).first()
            keys = list(self.get_queryset().values_list("phone_key", flat=True).distinct())
            ctx["cust"] = customer_stats(store_id, keys) if store_id else {}
        return ctx

    def perform_update(self, serializer):
        old = serializer.instance.status
        new = serializer.validated_data.get("status", old)
        closed = ("cancelled", "returned")
        if old in closed and new != old:
            raise ValidationError({"status": "الطلب الملغي أو المرتجع مينفعش يتفعّل تاني"})
        order = serializer.save()
        if new in closed and old not in closed:  # الكميات بترجع للمخزون (عدّلها يدوي لو البضاعة رجعت تالفة)
            restock(order)
        sync_shipment(order)

class CouponViewSet(viewsets.ModelViewSet):
    """كل بائع يشوف ويدير كوبونات متجره هو بس."""
    serializer_class = CouponSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        return Coupon.objects.filter(store__owner=self.request.user).order_by("-id")
    def perform_create(self, serializer):
        serializer.save(store=self.request.user.store)

class TrackOrderView(APIView):
    """العميل بيتتبع طلبه برقم الطلب + رقم موبايله (عشان محدش يخمّن أرقام طلبات غيره)."""
    permission_classes = [AllowAny]
    def post(self, request, slug):
        try:
            pk = int(request.data.get("id"))
        except (TypeError, ValueError):
            pk = None
        order = Order.objects.filter(store__slug=slug, pk=pk).select_related("store").prefetch_related("items").first()
        if not order or not phone_matches(order, request.data.get("phone")):
            raise ValidationError({"order": "مفيش طلب بالبيانات دي. راجع رقم الطلب ورقم الموبايل."})
        return Response(TrackSerializer(order).data)

class CustomerActionView(APIView):
    """العميل يأكد طلبه أو يلغيه، طالما لسه "جديد"."""
    permission_classes = [AllowAny]
    def post(self, request, slug, pk):
        action = request.data.get("action")
        with transaction.atomic():
            order = Order.objects.select_for_update().filter(store__slug=slug, pk=pk).first()
            if not order or not phone_matches(order, request.data.get("phone")):
                raise ValidationError({"order": "مفيش طلب بالبيانات دي."})
            if order.status != "new":
                raise ValidationError({"order": "الطلب اتجهز ومينفعش يتغير من هنا. كلّم المتجر."})
            if action == "confirm":
                order.is_confirmed = True
                order.save(update_fields=["is_confirmed"])
            elif action == "cancel":
                order.status = "cancelled"
                order.save(update_fields=["status"])
                restock(order)
            else:
                raise ValidationError({"order": "إجراء غلط"})
        order = Order.objects.select_related("store").prefetch_related("items").get(pk=order.pk)
        return Response(TrackSerializer(order).data)

class ShippingRateViewSet(viewsets.ModelViewSet):
    serializer_class = ShippingRateSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        return ShippingRate.objects.filter(store__owner=self.request.user)
    def perform_create(self, serializer):
        serializer.save(store=self.request.user.store)

class PublicShippingView(APIView):
    permission_classes = [AllowAny]
    def get(self, request, slug):
        store = get_object_or_404(Store, slug=slug)
        return Response(ShippingRateSerializer(ShippingRate.objects.filter(store=store), many=True, context={"request": request}).data)

class BlockedPhoneViewSet(viewsets.ModelViewSet):
    serializer_class = BlockedPhoneSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]
    def get_queryset(self):
        return BlockedPhone.objects.filter(store__owner=self.request.user)
    def perform_create(self, serializer):
        serializer.save(store=self.request.user.store)
