from django.contrib.auth.models import User
from django.db import models

class Store(models.Model):
    owner = models.OneToOneField(User, on_delete=models.CASCADE, related_name="store")
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True)  # رابط المتجر
    whatsapp = models.CharField(max_length=20, blank=True)
    currency = models.CharField(max_length=5, default="EGP")
    # مظهر المتجر
    description = models.CharField(max_length=160, blank=True)  # جملة قصيرة تحت اسم المتجر
    brand_color = models.CharField(max_length=7, default="#1d4e89")
    logo = models.ImageField(upload_to="branding/", blank=True, null=True)
    banner = models.ImageField(upload_to="branding/", blank=True, null=True)
    # معرّفات بيكسل الإعلانات (أرقام وحروف بس، بتتحقق منها في السيرفر)
    facebook_pixel = models.CharField(max_length=40, blank=True)
    tiktok_pixel = models.CharField(max_length=40, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    def __str__(self): return self.name

class Category(models.Model):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="categories")
    name = models.CharField(max_length=60)
    class Meta:
        unique_together = [("store", "name")]
        ordering = ["name"]
    def __str__(self): return self.name

class Product(models.Model):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    image = models.ImageField(upload_to="products/", blank=True, null=True)  # الصورة الرئيسية
    stock = models.PositiveIntegerField(default=0)  # بتتجاهل لو المنتج له اختيارات
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    def __str__(self): return self.name

class ProductImage(models.Model):
    """صور إضافية للمنتج غير الصورة الرئيسية."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="products/")
    class Meta:
        ordering = ["id"]

class Variant(models.Model):
    """اختيار للمنتج، مثال: 'مقاس L - أسود'. لكل اختيار مخزونه (وسعره لو مختلف)."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    label = models.CharField(max_length=80)
    stock = models.PositiveIntegerField(default=0)
    price_override = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    class Meta:
        ordering = ["id"]
    def __str__(self): return f"{self.product} - {self.label}"
