import base64
import hashlib

from django.conf import settings

def _fernet():
    # استيراد متأخر عشان لو المكتبة مش متسطّبة بقية الموقع يفضل شغال
    from cryptography.fernet import Fernet
    key = base64.urlsafe_b64encode(hashlib.sha256(settings.SECRET_KEY.encode()).digest())
    return Fernet(key)

def encrypt(text: str) -> str:
    return _fernet().encrypt(text.encode()).decode()

def decrypt(token: str) -> str:
    return _fernet().decrypt(token.encode()).decode()
