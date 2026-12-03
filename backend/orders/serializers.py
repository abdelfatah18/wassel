from rest_framework import serializers
from .governorates import GOVERNORATES
from .models import BlockedPhone, Coupon, Order, OrderItem, Shipment, ShippingRate
from .services import customer_stats, norm_phone

class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["name", "price", "qty"]

class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    customer = serializers.SerializerMethodField()
    shipment = serializers.SerializerMethodField()
    class Meta:
        model = Order
        fields = ["customer", "shipment", "id", "customer_name", "phone", "address", "governorate", "shipping_fee", "status", "payment_method", "is_paid",
                  "is_confirmed", "subtotal", "discount", "coupon_code", "total", "created_at", "items"]
        # البائع يغيّر الحالة وهل اتحصّل الفلوس بس
        read_only_fields = ["id", "customer_name", "phone", "address", "governorate", "shipping_fee", "payment_method", "subtotal",
                            "discount", "coupon_code", "total", "created_at"]

class ItemInSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    variant = serializers.IntegerField(required=False, allow_null=True)
    qty = serializers.IntegerField(min_value=1, max_value=999)

class CheckoutSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=30)
    address = serializers.CharField()
    governorate = serializers.CharField(required=False, allow_blank=True, max_length=40)
    coupon = serializers.CharField(required=False, allow_blank=True, max_length=30)
    items = ItemInSerializer(many=True, allow_empty=False)

class CouponSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coupon
        fields = ["id", "code", "kind", "value", "min_order", "max_uses", "used_count", "expires_at", "is_active"]
        read_only_fields = ["id", "used_count"]

    def validate_code(self, v):
        v = v.strip().upper()
        qs = Coupon.objects.filter(store__owner=self.context["request"].user, code=v)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("الكود ده موجود قبل كده")
        return v

    def validate(self, d):
        kind = d.get("kind", getattr(self.instance, "kind", None))
        value = d.get("value", getattr(self.instance, "value", None))
        if kind == "percent" and value is not None and value > 100:
            raise serializers.ValidationError({"value": "النسبة مينفعش تعدي 100"})
        return d

class TrackSerializer(serializers.ModelSerializer):
    """اللي العميل بيشوفه في صفحة تتبع الطلب."""
    items = OrderItemSerializer(many=True, read_only=True)
    store_name = serializers.CharField(source="store.name")
    store_whatsapp = serializers.CharField(source="store.whatsapp")
    currency = serializers.CharField(source="store.currency")
    shipment = serializers.SerializerMethodField()
    def get_shipment(self, o):
        s = getattr(o, "shipment", None)
        return {"carrier": "Bosta" if s.carrier == "bosta" else (s.carrier_name or "شركة الشحن"), "tracking_number": s.tracking_number} if s else None
    class Meta:
        model = Order
        fields = ["id", "status", "is_confirmed", "governorate", "subtotal", "discount", "shipping_fee", "total",
                  "created_at", "items", "store_name", "store_whatsapp", "currency", "shipment"]

class ShippingRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShippingRate
        fields = ["id", "governorate", "fee"]
    def validate_governorate(self, v):
        v = v.strip()
        if v != "*" and v not in GOVERNORATES:
            raise serializers.ValidationError("محافظة غلط")
        qs = ShippingRate.objects.filter(store__owner=self.context["request"].user, governorate=v)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("المحافظة دي ليها سعر قبل كده")
        return v

def _customer(self, o):
    """تاريخ العميل عند المتجر. في القايمة بيتحسب مرة واحدة لكل الطلبات (من الـ view)."""
    stats = self.context.get("cust")
    if stats is None:
        stats = customer_stats(o.store_id, [o.phone_key])
    return stats.get(o.phone_key)
OrderSerializer.get_customer = _customer

class BlockedPhoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlockedPhone
        fields = ["id", "phone", "reason", "created_at"]
        read_only_fields = ["id", "created_at"]
    def validate_phone(self, v):
        key = norm_phone(v)
        if len(key) < 9:
            raise serializers.ValidationError("رقم غلط")
        if BlockedPhone.objects.filter(store__owner=self.context["request"].user, phone_key=key).exists():
            raise serializers.ValidationError("الرقم ده محظور بالفعل")
        return v
    def create(self, vd):
        vd["phone_key"] = norm_phone(vd["phone"])
        return super().create(vd)

class ShipmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shipment
        fields = ["id", "order", "carrier", "carrier_name", "tracking_number", "status", "state_code",
                  "exception_reason", "cod_amount", "settled", "delivered_at", "created_at"]
        read_only_fields = ["id", "order", "carrier", "status", "state_code", "exception_reason", "cod_amount", "delivered_at", "created_at"]

def _shipment(self, o):
    s = getattr(o, "shipment", None)
    return ShipmentSerializer(s).data if s else None
OrderSerializer.get_shipment = _shipment
