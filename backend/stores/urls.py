from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import (CategoryViewSet, CreateStoreView, MyStoreView, ProductImageViewSet,
                    ProductViewSet, PublicStoreView, VariantViewSet)

router = DefaultRouter()
router.register("products", ProductViewSet, basename="product")
router.register("categories", CategoryViewSet, basename="category")
router.register("variants", VariantViewSet, basename="variant")
router.register("product-images", ProductImageViewSet, basename="product-image")

urlpatterns = [
    path("store/create/", CreateStoreView.as_view()),
    path("store/me/", MyStoreView.as_view()),
    path("public/<slug:slug>/", PublicStoreView.as_view()),
] + router.urls
