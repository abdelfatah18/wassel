"""
إشعارات الإيميل. القاعدة: كل حدث بيروح لشخص واحد محدد:
  - حدث في متجر (طلب، مخزون، شحنة، باقة)  ->  صاحب المتجر ده بس.
  - حدث في المنصة (بائع جديد، متجر جديد، أول طلب)  ->  صاحب المنصة (ADMIN_NOTIFY_EMAIL) بس.
الإيميل بيتبعت بعد ما العملية تتحفظ فعلًا (on_commit)، ولو فشل مابيوقفش أي حاجة.
"""
from django.core.cache import cache
from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from billing.models import Subscription
from orders.models import Order, Shipment
from stores.models import Product, Store, Variant

from .emails import notify_admin, notify_store_owner

LOW_STOCK = 3  # نفس الحد المستخدم في لوحة التحكم

def _after_commit(fn):
    transaction.on_commit(fn)

def _remember(instance, name, qs_values):
    row = qs_values.first() if instance.pk else None
    setattr(instance, name, row)

# ---------------- الطلبات ----------------
@receiver(pre_save, sender=Order)
def _order_before(sender, instance, **kw):
    _remember(instance, "_old", Order.objects.filter(pk=instance.pk).values_list("is_confirmed", "status"))

@receiver(post_save, sender=Order)
def _order_after(sender, instance, created, **kw):
    order = instance
    if created:
        def first_order():
            if Order.objects.filter(store_id=order.store_id).count() == 1:
                notify_admin("أول طلب لمتجر!", f"المتجر: {order.store.name} ({order.store.slug})\nصاحبه: {order.store.owner.username}")
        _after_commit(first_order)
        return
    old = getattr(order, "_old", None)
    if not old:
        return
    was_confirmed, old_status = old
    if not was_confirmed and order.is_confirmed:
        _after_commit(lambda: notify_store_owner(order.store, f"العميل أكّد الطلب #{order.id}",
                      f"العميل {order.customer_name} أكّد طلبه #{order.id} بإجمالي {order.total} {order.store.currency}. تقدر تجهّزه وتشحنه."))
    if old_status != "cancelled" and order.status == "cancelled":
        _after_commit(lambda: notify_store_owner(order.store, f"الطلب #{order.id} اتلغى",
                      f"الطلب #{order.id} (العميل {order.customer_name}) اتلغى، والكمية رجعت للمخزون."))

# ---------------- الشحنات (تحديث من شركة الشحن) ----------------
@receiver(pre_save, sender=Shipment)
def _ship_before(sender, instance, **kw):
    _remember(instance, "_old", Shipment.objects.filter(pk=instance.pk).values_list("state_code"))

@receiver(post_save, sender=Shipment)
def _ship_after(sender, instance, created, **kw):
    old = getattr(instance, "_old", None)
    if created or not old or instance.state_code is None or instance.state_code == old[0]:
        return
    order = Order.objects.select_related("store__owner").get(pk=instance.order_id)
    word = {"delivered": "اتسلم", "returned": "رجع للمتجر"}.get(order.status)
    if word:
        _after_commit(lambda: notify_store_owner(order.store, f"شركة الشحن بلّغت: الطلب #{order.id} {word}",
                      f"شحنة الطلب #{order.id} (تتبع {instance.tracking_number or '-'}) حالتها بقت: {word}."
                      + ("\nلما الفلوس توصلك علّم عليها في الطلب." if order.status == "delivered" else "")))

# ---------------- المخزون ----------------
def _low_stock(store, name, stock, key):
    if cache.add(f"lowstock:{key}", 1, 12 * 3600):  # مرة كل 12 ساعة للصنف الواحد، عشان مانزعجش البائع
        notify_store_owner(store, f"مخزون قليل: {name}", f"باقي {stock} قطعة بس من {name}. زوّد الكمية قبل ما تخلص.")

@receiver(pre_save, sender=Product)
def _product_before(sender, instance, **kw):
    _remember(instance, "_old", Product.objects.filter(pk=instance.pk).values_list("stock"))

@receiver(post_save, sender=Product)
def _product_after(sender, instance, created, **kw):
    old = getattr(instance, "_old", None)
    if created or not old or not instance.is_active or instance.variants.exists():
        return
    if old[0] > LOW_STOCK >= instance.stock:
        s = instance.store
        _after_commit(lambda: _low_stock(s, instance.name, instance.stock, f"p{instance.pk}"))

@receiver(pre_save, sender=Variant)
def _variant_before(sender, instance, **kw):
    _remember(instance, "_old", Variant.objects.filter(pk=instance.pk).values_list("stock"))

@receiver(post_save, sender=Variant)
def _variant_after(sender, instance, created, **kw):
    old = getattr(instance, "_old", None)
    if created or not old or not instance.product.is_active:
        return
    if old[0] > LOW_STOCK >= instance.stock:
        p = instance.product
        _after_commit(lambda: _low_stock(p.store, f"{p.name} - {instance.label}", instance.stock, f"v{instance.pk}"))

# ---------------- الباقة (لصاحب الحساب اللي اتغيّرت باقته) ----------------
def _pro_active(plan, expires):
    return plan == "pro" and (expires is None or expires > timezone.now())

@receiver(pre_save, sender=Subscription)
def _sub_before(sender, instance, **kw):
    _remember(instance, "_old", Subscription.objects.filter(pk=instance.pk).values_list("plan", "expires_at"))

@receiver(post_save, sender=Subscription)
def _sub_after(sender, instance, created, **kw):
    old = getattr(instance, "_old", None)
    was = _pro_active(*old) if old else False
    now = _pro_active(instance.plan, instance.expires_at)
    user = instance.owner
    if not user.is_active or not user.email:
        return
    from .emails import send_email
    until = instance.expires_at.strftime("%Y-%m-%d") if instance.expires_at else "من غير تاريخ انتهاء"
    if now and not was:
        _after_commit(lambda: send_email(user.email, "تم تفعيل باقتك الاحترافية", f"باقتك الاحترافية اتفعّلت. صالحة لحد: {until}.\nاستمتع بمنتجات بلا حد."))
    elif now and was and old and old[1] != instance.expires_at:
        _after_commit(lambda: send_email(user.email, "تم تجديد باقتك الاحترافية", f"باقتك الاحترافية اتجددت. صالحة لحد: {until}."))
    elif was and not now:
        _after_commit(lambda: send_email(user.email, "باقتك رجعت للمجانية", "باقتك الاحترافية انتهت ورجعت للباقة المجانية. للتجديد كلّمنا على واتساب."))

# ---------------- متجر جديد (لصاحب المنصة) ----------------
@receiver(post_save, sender=Store)
def _store_created(sender, instance, created, **kw):
    if created:
        s = instance
        _after_commit(lambda: notify_admin("متجر جديد", f"المتجر: {s.name} ({s.slug})\nصاحبه: {s.owner.username} ({s.owner.email or 'من غير إيميل'})"))
