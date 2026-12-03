"""
إعدادات الإنتاج. بتبني فوق settings.py من غير ما تغيّره، فجهازك بيفضل شغال زي ما هو.
بتتفعّل على السيرفر بس عن طريق DJANGO_SETTINGS_MODULE=config.prod_settings (الـ Dockerfile بيحطها).
"""
import os
import re

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from .settings import *  # noqa: F401,F403
from .settings import MIDDLEWARE, REST_FRAMEWORK, SECRET_KEY

DEBUG = False
if SECRET_KEY == "dev-only-change-me":
    raise ImproperlyConfigured("لازم تحط SECRET_KEY قوي في ملف .env")

ROOT_DOMAIN = os.environ.get("DOMAIN", "").strip().lower()
if not ROOT_DOMAIN:
    raise ImproperlyConfigured("لازم تحط DOMAIN في ملف .env")

ALLOWED_HOSTS = [ROOT_DOMAIN, f".{ROOT_DOMAIN}", "backend", "localhost"]  # "backend" عشان فحص الشهادات الداخلي

# ---- قاعدة البيانات: PostgreSQL ----
DATABASES = {"default": dj_database_url.config(env="DATABASE_URL", conn_max_age=600, conn_health_checks=True)}

# ---- الملفات الثابتة (لوحة الأدمن) ----
MIDDLEWARE = list(MIDDLEWARE)
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")

# ---- تخزين الصور: على السيرفر نفسه (volume) أو على S3/R2 لو الإعدادات موجودة ----
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
if os.environ.get("AWS_STORAGE_BUCKET_NAME"):
    STORAGES["default"] = {"BACKEND": "storages.backends.s3.S3Storage"}
    AWS_ACCESS_KEY_ID = os.environ["AWS_ACCESS_KEY_ID"]
    AWS_SECRET_ACCESS_KEY = os.environ["AWS_SECRET_ACCESS_KEY"]
    AWS_STORAGE_BUCKET_NAME = os.environ["AWS_STORAGE_BUCKET_NAME"]
    AWS_S3_ENDPOINT_URL = os.environ.get("AWS_S3_ENDPOINT_URL") or None  # لـ Cloudflare R2 وأمثاله
    AWS_S3_REGION_NAME = os.environ.get("AWS_S3_REGION_NAME") or None
    AWS_S3_CUSTOM_DOMAIN = os.environ.get("MEDIA_PUBLIC_DOMAIN") or None  # دومين الصور العام لو عندك
    AWS_QUERYSTRING_AUTH = False
    AWS_DEFAULT_ACL = None
    AWS_S3_FILE_OVERWRITE = False

# ---- الأمان ----
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")  # Caddy هو اللي بيعمل HTTPS
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
CSRF_TRUSTED_ORIGINS = [f"https://{ROOT_DOMAIN}", f"https://*.{ROOT_DOMAIN}"]
SECURE_HSTS_SECONDS = int(os.environ.get("HSTS_SECONDS", "0"))  # ارفعه لـ 31536000 بعد ما تتأكد إن HTTPS شغال تمام
SECURE_CONTENT_TYPE_NOSNIFF = True

CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGIN_REGEXES = [rf"^https://([a-z0-9-]+\.)?{re.escape(ROOT_DOMAIN)}$"]

# ورا Caddy كل الطلبات بتيجي من نفس العنوان، فلازم نقول لـ DRF يقرا IP العميل الحقيقي
# (من غير ده، كل الزوار هيتحسبوا شخص واحد وحد الطلبات هيوقف المتجر بسرعة)
REST_FRAMEWORK = {**REST_FRAMEWORK, "NUM_PROXIES": 1}

# ---- الإيميل والروابط ----
SITE_URL = os.environ.get("SITE_URL", f"https://{ROOT_DOMAIN}")
if os.environ.get("EMAIL_HOST"):
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST = os.environ["EMAIL_HOST"]
    EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
    EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
    EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
    EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "1") == "1"
    DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", EMAIL_HOST_USER)
else:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"  # الإيميل بيظهر في docker compose logs

# ---- السجلات (بتظهر في docker compose logs) ----
LOGGING = {
    "version": 1, "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}

# ---- مراقبة الأخطاء (اختياري): حط SENTRY_DSN في .env ----
if os.environ.get("SENTRY_DSN"):
    import sentry_sdk
    sentry_sdk.init(dsn=os.environ["SENTRY_DSN"], send_default_pii=False, traces_sample_rate=0.0)
