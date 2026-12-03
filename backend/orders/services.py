import json
import os
import re
from django.conf import settings
from django.utils import timezone
from django.core.mail import send_mail
from django.db.models import Count
from .models import BlockedPhone, Order

# أرقام عربي وفارسي -> إنجليزي، عشان 01012345678 و٠١٠١٢٣٤٥٦٧٨ يتعاملوا كنفس الرقم
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")

def norm_phone(raw):
    """مفتاح الرقم: آخر 10 أرقام (يتجاهل 0 و+20 و0020)."""
    return re.sub(r"\D", "", str(raw or "").translate(_DIGITS))[-10:]

def customer_stats(store_id, keys):
    """تاريخ كل عميل (بالرقم) عند المتجر ده بس: كام طلب اتسلم أو اتلغى أو رجع."""
    keys = [k for k in set(keys) if k]
    out = {k: {"orders": 0, "delivered": 0, "cancelled": 0, "returned": 0, "blocked": False} for k in keys}
    rows = Order.objects.filter(store_id=store_id, phone_key__in=keys).values("phone_key", "status").annotate(n=Count("id"))
    for r in rows:
        o = out[r["phone_key"]]
        o["orders"] += r["n"]
        if r["status"] in ("delivered", "cancelled", "returned"):
            o[r["status"]] += r["n"]
    for k in BlockedPhone.objects.filter(store_id=store_id, phone_key__in=keys).values_list("phone_key", flat=True):
        out[k]["blocked"] = True
    return out

def notify_new_order(order):
    """إيميل للبائع بالطلب الجديد. لو الإيميل مش مضبوط بنتجاهل بهدوء، الطلب مايتأثرش."""
    email = order.store.owner.email
    if not email:
        return
    lines = "\n".join(f"- {i.name} × {i.qty}" for i in order.items.all())
    site = getattr(settings, "SITE_URL", "http://localhost:5173")
    body = (f"طلب جديد #{order.id} من {order.customer_name}\nالمحافظة: {order.governorate or '-'}\n"
            f"الإجمالي: {order.total} {order.store.currency}\n\n{lines}\n\nافتح لوحتك: {site}/orders")
    try:
        send_mail(f"طلب جديد #{order.id} في {order.store.name}", body, None, [email], fail_silently=True)
    except Exception:
        pass

def sync_shipment(order):
    """لما حالة الطلب تبقى اتسلم أو مرتجع، بنحدّث الشحنة (عشان مطابقة الكاش)."""
    s = getattr(order, "shipment", None)
    if s and order.status in ("delivered", "returned") and s.status != order.status:
        s.status = order.status
        s.delivered_at = timezone.now() if order.status == "delivered" else None
        s.save(update_fields=["status", "delivered_at", "updated_at"])

def bosta_state_map():
    """خريطة حالات Bosta -> حالة الطلب، من متغير BOSTA_STATE_MAP (JSON). فاضية افتراضيًا لحد ما تتأكد من أرقام الحالات في staging."""
    try:
        raw = json.loads(os.environ.get("BOSTA_STATE_MAP", "") or "{}")
    except ValueError:
        return {}
    return {str(k): v for k, v in raw.items() if v in ("delivered", "returned")}
