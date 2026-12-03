from rest_framework import generics, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from billing.limits import product_limit
from .models import Category, Product, ProductImage, Store, Variant
from .serializers import (CategorySerializer, ProductImageSerializer, ProductSerializer,
                          PublicStoreSerializer, StoreSerializer, VariantSerializer)

class MyStoreView(generics.RetrieveUpdateAPIView):
    serializer_class = StoreSerializer
    permission_classes = [IsAuthenticated]
    def get_object(self):
        return generics.get_object_or_404(Store, owner=self.request.user)

class CreateStoreView(generics.CreateAPIView):
    serializer_class = StoreSerializer
    permission_classes = [IsAuthenticated]
    def perform_create(self, serializer):
        if Store.objects.filter(owner=self.request.user).exists():
            raise ValidationError("عندك متجر بالفعل")
        serializer.save(owner=self.request.user)

class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        return Product.objects.filter(store__owner=self.request.user).prefetch_related("images", "variants").order_by("-id")
    def perform_create(self, serializer):
        limit = product_limit(self.request.user)
        if limit is not None and self.get_queryset().count() >= limit:
            raise ValidationError(f"وصلت للحد الأقصى في الباقة المجانية ({limit} منتجات). رقّي باقتك لإضافة المزيد.")
        serializer.save(store=self.request.user.store)

class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        return Category.objects.filter(store__owner=self.request.user)
    def perform_create(self, serializer):
        serializer.save(store=self.request.user.store)

class VariantViewSet(viewsets.ModelViewSet):
    serializer_class = VariantSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        return Variant.objects.filter(product__store__owner=self.request.user)

class ProductImageViewSet(viewsets.ModelViewSet):
    serializer_class = ProductImageSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]
    def get_queryset(self):
        return ProductImage.objects.filter(product__store__owner=self.request.user)

class PublicStoreView(generics.RetrieveAPIView):
    serializer_class = PublicStoreSerializer
    permission_classes = [AllowAny]
    queryset = Store.objects.all()
    lookup_field = "slug"
