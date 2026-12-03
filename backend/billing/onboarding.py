from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from orders.models import Order
from stores.models import Store

class OnboardingView(APIView):
    """خطوات البداية للبائع الجديد (بتظهر في الصفحة الرئيسية لحد ما يخلّصها)."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        store = get_object_or_404(Store, owner=request.user)
        return Response({
            "slug": store.slug,
            "steps": {
                "product": store.products.exists(),
                "shipping": store.shipping_rates.exists(),
                "branding": bool(store.logo or store.banner or store.description),
                "order": Order.objects.filter(store=store).exists(),
            },
        })
