import logging
import os

from django.conf import settings
from django.core.mail import send_mail

log = logging.getLogger(__name__)

def send_email(to, subject, body):
    """بيبعت إيميل لعنوان أو أكتر. مابيرميش خطأ أبدًا (الإيميل مايوقّفش العملية الأساسية). بيرجّع True لو اتبعت."""
    to = [to] if isinstance(to, str) else list(to or [])
    to = [t for t in to if t]
    if not to:
        return False
    try:
        send_mail(subject, body, None, to, fail_silently=False)
        return True
    except Exception:
        log.exception("فشل إرسال إيميل: %s", subject)
        return False

def admin_emails():
    """إيميلات صاحب المنصة (إنت) من ADMIN_NOTIFY_EMAIL، مفصولة بفاصلة."""
    return [e.strip() for e in os.environ.get("ADMIN_NOTIFY_EMAIL", "").split(",") if e.strip()]

def notify_admin(subject, body):
    return send_email(admin_emails(), f"[واصل] {subject}", body)

def notify_store_owner(store, subject, body):
    """إيميل لصاحب المتجر ده بس (لو حسابه شغال وعنده إيميل). مفيش حد تاني بيستلمه."""
    owner = store.owner
    if not owner.is_active or not owner.email:
        return False
    site = getattr(settings, "SITE_URL", "http://localhost:5173").rstrip("/")
    return send_email(owner.email, subject, f"{body}\n\nلوحتك: {site}/orders")
