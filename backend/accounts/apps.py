from django.apps import AppConfig

class AccountsConfig(AppConfig):
    name = "accounts"

    def ready(self):
        from django.conf import settings
        # أثناء التطوير: لو الإيميل مش مضبوط، الرسائل بتظهر في الـ terminal بدل ما تفشل
        if (settings.DEBUG and settings.EMAIL_BACKEND == "django.core.mail.backends.smtp.EmailBackend"
                and settings.EMAIL_HOST == "localhost"):
            settings.EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
        from . import notifications  # noqa: F401  (بيسجّل إشعارات الإيميل)
