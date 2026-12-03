from decimal import ROUND_HALF_UP, Decimal
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone
from stores.models import Product, Store, Variant

class Coupon(models.Model):
    KINDS = [("percent", "نسبة %"), ("fixed", "مبلغ ثابت")]
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="coupons")
    code = models.CharField(max_length=30)  # بيتخزن دايمًا بحروف كبيرة
    kind = models.CharField(max_length=10, choices=KINDS, default="percent")
    value = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    min_order = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    max_uses = models.PositiveIntegerField(null=True, blank=True)  # فاضي = بلا حد
    used_count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    class Meta:
        unique_together = [("store", "code")]

    def discount_for(self, subtotal):
        """بيرجّع قيمة الخصم، أو بيرمي ValueError برسالة بتشرح ليه الكوبون مش شغال."""
        if not self.is_active:
            raise ValueError("الكوبون ده متوقف")
        if self.expires_at and self.expires_at < timezone.now():
            raise ValueError("الكوبون ده انتهى")
        if self.max_uses is not None and self.used_count >= self.max_uses:
            raise ValueError("الكوبون ده خلص عدد مرات استخدامه")
        if subtotal < self.min_order:
            raise ValueError(f"الكوبون ده لطلبات من {self.min_order} فما فوق")
        d = subtotal * self.value / 100 if self.kind == "percent" else self.value
        return min(d, subtotal).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

class Order(models.Model):
    STATUS = [
        ("new", "جديد"), ("preparing", "بيتجهز"), ("shipped", "اتشحن"),
        ("delivered", "اتسلم"), ("cancelled", "ملغي"), ("returned", "مرتجع"),
    ]
    PAYMENT = [("cod", "كاش عند الاستلام")]  # البوابة الإلكترونية هتتضاف هنا بعدين
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="orders")
    customer_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=30)
    phone_key = models.CharField(max_length=10, blank=True, default="", db_index=True)  # آخر 10 أرقام، للتاريخ والحظر
    address = models.TextField()
    status = models.CharField(max_length=12, choices=STATUS, default="new")
    payment_method = models.CharField(max_length=10, choices=PAYMENT, default="cod")
    is_paid = models.BooleanField(default=False)
    governorate = models.CharField(max_length=40, blank=True)
    shipping_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_confirmed = models.BooleanField(default=False)  # العميل أكد طلبه
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    coupon_code = models.CharField(max_length=30, blank=True)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)  # = subtotal - discount + shipping_fee
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]

class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    variant = models.ForeignKey(Variant, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=160)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    qty = models.PositiveIntegerField()

class ShippingRate(models.Model):
    """مصاريف الشحن لكل محافظة. المحافظة "*" = باقي المحافظات."""
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="shipping_rates")
    governorate = models.CharField(max_length=40)
    fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    class Meta:
        unique_together = [("store", "governorate")]
        ordering = ["id"]

class BlockedPhone(models.Model):
    """أرقام البائع قرر مايستقبلش منها طلبات (رافضة استلام كتير أو طلبات وهمية)."""
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="blocked_phones")
    phone = models.CharField(max_length=30)
    phone_key = models.CharField(max_length=10, db_index=True)
    reason = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        unique_together = [("store", "phone_key")]
        ordering = ["-id"]

class CarrierAccount(models.Model):
    """ربط البائع بشركة الشحن. المفتاح بيتخزن مشفّر ومابيرجعش للفرونت."""
    store = models.OneToOneField(Store, on_delete=models.CASCADE, related_name="carrier_account")
    provider = models.CharField(max_length=10, default="bosta")
    environment = models.CharField(max_length=10, default="staging")  # بنبدأ staging للأمان
    api_key_enc = models.TextField(blank=True)
    key_last4 = models.CharField(max_length=4, blank=True)
    webhook_secret = models.CharField(max_length=64)
    city_map = models.JSONField(default=dict, blank=True)  # {"القاهرة": "EG-01", ...}

class Shipment(models.Model):
    STATUS = [("created", "اتسجلت"), ("delivered", "اتسلمت"), ("returned", "رجعت")]
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="shipment")
    carrier = models.CharField(max_length=10)  # bosta أو manual
    carrier_name = models.CharField(max_length=40, blank=True)
    tracking_number = models.CharField(max_length=60, blank=True)
    external_id = models.CharField(max_length=60, blank=True)
    status = models.CharField(max_length=10, choices=STATUS, default="created")
    state_code = models.IntegerField(null=True, blank=True)  # رقم الحالة الخام من Bosta
    exception_reason = models.CharField(max_length=200, blank=True)
    cod_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)  # اللي المندوب هيحصّله
    settled = models.BooleanField(default=False)  # الفلوس وصلت للتاجر
    delivered_at = models.DateTimeField(null=True, blank=True)
    last_payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
