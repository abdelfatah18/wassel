from django.contrib import admin
from .models import Category, Product, ProductImage, Store, Variant
for m in (Store, Category, Product, ProductImage, Variant):
    admin.site.register(m)
