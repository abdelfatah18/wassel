from django.contrib.auth.models import User
from django.db import models

class Subscription(models.Model):
    PLANS = [("free", "مجانية"), ("pro", "احترافية")]
    owner = models.OneToOneField(User, on_delete=models.CASCADE, related_name="subscription")
    plan = models.CharField(max_length=10, choices=PLANS, default="free")
    expires_at = models.DateTimeField(null=True, blank=True)  # فاضي = من غير تاريخ انتهاء
    def __str__(self): return f"{self.owner} - {self.plan}"
