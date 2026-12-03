from django.urls import path
from .onboarding import OnboardingView
from .public import share_page
from .views import HealthView, PlanView, StatsView, TlsCheckView

urlpatterns = [
    path("stats/", StatsView.as_view()),
    path("plan/", PlanView.as_view()),
    path("health/", HealthView.as_view()),
    path("tls-check/", TlsCheckView.as_view()),
    path("onboarding/", OnboardingView.as_view()),
    path("share/<slug:slug>/", share_page),
]
