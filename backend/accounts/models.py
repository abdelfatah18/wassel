from django.contrib.auth.models import User
from django.db import models

class GoogleAccount(models.Model):
    """ربط حساب واصل بحساب جوجل (بالـ sub اللي جوجل بتضمنه، مش بالإيميل بس)."""
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="google_account")
    sub = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
