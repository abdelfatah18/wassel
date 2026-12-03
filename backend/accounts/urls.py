from django.urls import path
from .views import (AuthConfigView, GoogleLoginView, RegisterView, ResendVerificationView,
                    SignInView, VerifyEmailView)

urlpatterns = [
    path("register/", RegisterView.as_view()),
    path("signin/", SignInView.as_view()),
    path("verify-email/", VerifyEmailView.as_view()),
    path("resend-verification/", ResendVerificationView.as_view()),
    path("google/", GoogleLoginView.as_view()),
    path("config/", AuthConfigView.as_view()),
]
