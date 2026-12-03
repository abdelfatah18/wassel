from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import (BlockedPhoneViewSet, CouponViewSet, CreateOrderView, CustomerActionView, OrderViewSet, PreviewCouponView,
                    PublicShippingView, ShippingRateViewSet, TrackOrderView)
from .shipping_views import (BostaWebhookView, CarrierTestView, CarrierView, ShipOrderView, ShipmentViewSet)

router = DefaultRouter()
router.register("orders", OrderViewSet, basename="order")
router.register("coupons", CouponViewSet, basename="coupon")
router.register("blocked-phones", BlockedPhoneViewSet, basename="blocked-phone")
router.register("shipments", ShipmentViewSet, basename="shipment")
router.register("shipping-rates", ShippingRateViewSet, basename="shipping-rate")

urlpatterns = [
    path("orders/<int:pk>/ship/", ShipOrderView.as_view()),
    path("carrier/", CarrierView.as_view()),
    path("carrier/test/", CarrierTestView.as_view()),
    path("webhooks/bosta/<int:store_id>/", BostaWebhookView.as_view()),
    path("public/<slug:slug>/orders/", CreateOrderView.as_view()),
    path("public/<slug:slug>/orders/<int:pk>/action/", CustomerActionView.as_view()),
    path("public/<slug:slug>/track/", TrackOrderView.as_view()),
    path("public/<slug:slug>/shipping/", PublicShippingView.as_view()),
    path("public/<slug:slug>/coupon/", PreviewCouponView.as_view()),
] + router.urls
