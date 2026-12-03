import os
import re
import secrets

from django.conf import settings
from django.contrib.auth.models import User
from django.core import signing
from django.core.cache import cache
from rest_framework import generics, status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .emails import notify_admin, send_email
from .models import GoogleAccount
from .serializers import RegisterSerializer

SALT = "wassel-email-verify"
MAX_AGE = 48 * 3600  # الرابط صالح 48 ساعة

class EmailNotVerified(APIException):
    status_code = 403
    default_detail = {"code": "email_not_verified", "detail": "الإيميل لسه ماتأكدش. افتح رسالة التأكيد على إيميلك."}

def _site():
    return getattr(settings, "SITE_URL", "http://localhost:5173").rstrip("/")

def send_verification(user):
    token = signing.dumps({"u": user.pk, "e": user.email}, salt=SALT)
    link = f"{_site()}/verify-email?token={token}"
    body = (f"أهلًا {user.username}،\n\nاضغط الرابط ده عشان تأكّد إيميلك وتفعّل حسابك في واصل:\n{link}\n\n"
            "الرابط صالح لمدة 48 ساعة. لو ماسجلتش في واصل، تجاهل الرسالة دي.")
    return send_email(user.email, "أكّد إيميلك في واصل", body)

def _tokens(user):
    r = RefreshToken.for_user(user)
    return {"access": str(r.access_token), "refresh": str(r)}

def _never_logged_in(user):
    # حساب موقوف من الأدمن (اتسجل دخول بيه قبل كده) مايتفعلش من الرابط ولا من جوجل
    return user.last_login is None

# ---------------- التسجيل والتأكيد ----------------
class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    def perform_create(self, serializer):
        send_verification(serializer.save())

class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    def post(self, request):
        try:
            data = signing.loads(str(request.data.get("token") or ""), salt=SALT, max_age=MAX_AGE)
        except signing.BadSignature:
            raise ValidationError({"token": "الرابط غلط أو انتهت صلاحيته. اطلب رسالة تأكيد جديدة من صفحة الدخول."})
        user = User.objects.filter(pk=data.get("u"), email=data.get("e")).first()
        if not user:
            raise ValidationError({"token": "الرابط مش صالح."})
        if not user.is_active:
            if not _never_logged_in(user):
                raise ValidationError({"token": "الحساب ده موقوف. كلّم الدعم."})
            user.is_active = True
            user.save(update_fields=["is_active"])
            notify_admin("بائع جديد أكّد إيميله", f"المستخدم: {user.username}\nالإيميل: {user.email}")
        return Response({"ok": True})

class ResendVerificationView(APIView):
    """الرد دايمًا واحد (عشان محدش يعرف مين مسجل)، وفيه فاصل دقيقة بين كل رسالة."""
    permission_classes = [AllowAny]
    def post(self, request):
        ident = str(request.data.get("identifier") or "").strip()
        user = (User.objects.filter(username__iexact=ident).first() or User.objects.filter(email__iexact=ident).first()) if ident else None
        if user and not user.is_active and user.email and _never_logged_in(user) and cache.add(f"resend:{user.pk}", 1, 60):
            send_verification(user)
        return Response({"ok": True})

# ---------------- الدخول ----------------
class SignInSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        ident = (attrs.get("username") or "").strip()
        user = User.objects.filter(username__iexact=ident).first() or User.objects.filter(email__iexact=ident).first()
        if user:
            attrs["username"] = user.username  # الدخول بالإيميل أو اسم المستخدم
            if not user.is_active and user.has_usable_password() and _never_logged_in(user) and user.check_password(attrs.get("password") or ""):
                raise EmailNotVerified()
        return super().validate(attrs)

class SignInView(TokenObtainPairView):
    serializer_class = SignInSerializer

# ---------------- جوجل ----------------
class AuthConfigView(APIView):
    permission_classes = [AllowAny]
    def get(self, request):
        return Response({"google_client_id": os.environ.get("GOOGLE_CLIENT_ID", "")})

class GoogleLoginView(APIView):
    """بيستقبل ID token من زرار جوجل، ويتحقق منه من عند جوجل (التوقيع والجمهور والانتهاء)، وبيشترط إن الإيميل متأكد عند جوجل."""
    permission_classes = [AllowAny]

    def post(self, request):
        client_id = os.environ.get("GOOGLE_CLIENT_ID", "")
        if not client_id:
            raise ValidationError({"google": "الدخول بجوجل مش متفعّل"})
        try:
            from google.auth.transport import requests as g_requests
            from google.oauth2 import id_token
        except ImportError:
            raise ValidationError({"google": "السيرفر محتاج مكتبة google-auth (pip install google-auth requests)"})
        try:
            info = id_token.verify_oauth2_token(str(request.data.get("credential") or ""), g_requests.Request(), client_id)
        except Exception:
            raise ValidationError({"google": "مقدرناش نتحقق من حساب جوجل. جرّب تاني."})
        email = str(info.get("email") or "").lower()
        if not email or info.get("email_verified") is not True:
            raise ValidationError({"google": "إيميل جوجل ده مش متأكد."})

        sub = str(info["sub"])
        ga = GoogleAccount.objects.select_related("user").filter(sub=sub).first()
        created = False
        if ga:
            user = ga.user
        else:
            user = User.objects.filter(email__iexact=email).first()
            if user is None:
                base = re.sub(r"[^a-z0-9_]", "", email.split("@")[0])[:20] or "user"
                username = base
                while User.objects.filter(username__iexact=username).exists():
                    username = f"{base}{secrets.randbelow(10000)}"
                user = User(username=username, email=email, is_active=True)
                user.set_unusable_password()
                user.save()
                created = True
            GoogleAccount.objects.create(user=user, sub=sub)

        if not user.is_active:
            if not _never_logged_in(user):
                raise ValidationError({"google": "الحساب ده موقوف. كلّم الدعم."})
            user.is_active = True  # جوجل أكدت الإيميل، فمفيش داعي لرسالة تأكيد
            user.save(update_fields=["is_active"])
        if created:
            notify_admin("بائع جديد (جوجل)", f"المستخدم: {user.username}\nالإيميل: {user.email}")
        return Response(_tokens(user))
