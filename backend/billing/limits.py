from django.utils import timezone
from .models import Subscription

FREE_PRODUCT_LIMIT = 10

def current_plan(user):
    """pro لو عنده اشتراك احترافي ولسه ماخلصش، غير كده free."""
    sub = Subscription.objects.filter(owner=user).first()
    if sub and sub.plan == "pro" and (sub.expires_at is None or sub.expires_at > timezone.now()):
        return "pro"
    return "free"

def product_limit(user):
    return None if current_plan(user) == "pro" else FREE_PRODUCT_LIMIT
