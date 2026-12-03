import re
from rest_framework import serializers
from billing.limits import current_plan
from .models import Category, Product, ProductImage, Store, Variant

MAX_IMAGE_MB = 5

def _mine(request, store):
    return store.owner_id == request.user.id

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]
    def validate_name(self, v):
        v = v.strip()
        qs = Category.objects.filter(store__owner=self.context["request"].user, name=v)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("التصنيف ده موجود قبل كده")
        return v

class ImageReadSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "image"]

class VariantReadSerializer(serializers.ModelSerializer):
    class Meta:
        model = Variant
        fields = ["id", "label", "stock", "price_override"]

class VariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Variant
        fields = ["id", "product", "label", "stock", "price_override"]
    def validate_product(self, p):
        if not _mine(self.context["request"], p.store):
            raise serializers.ValidationError("منتج غلط")
        return p

class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "product", "image"]
    def validate_product(self, p):
        if not _mine(self.context["request"], p.store):
            raise serializers.ValidationError("منتج غلط")
        return p
    def validate_image(self, f):
        if f.size > MAX_IMAGE_MB * 1024 * 1024:
            raise serializers.ValidationError(f"الصورة أكبر من {MAX_IMAGE_MB} ميجا")
        return f

class ProductSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
    images = ImageReadSerializer(many=True, read_only=True)
    variants = VariantReadSerializer(many=True, read_only=True)
    total_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "description", "price", "image", "stock", "total_stock", "is_active", "category", "images", "variants"]

    def validate_category(self, c):
        if c and not _mine(self.context["request"], c.store):
            raise serializers.ValidationError("تصنيف غلط")
        return c

    def get_total_stock(self, p):
        vs = list(p.variants.all())
        return sum(v.stock for v in vs) if vs else p.stock

class StoreSerializer(serializers.ModelSerializer):
    # علامات لإزالة اللوجو أو البانر (الرفع العادي بيتعمل بإرسال الصورة نفسها)
    clear_logo = serializers.BooleanField(write_only=True, required=False)
    clear_banner = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = Store
        fields = ["id", "name", "slug", "whatsapp", "currency", "description", "brand_color", "logo", "banner",
                  "facebook_pixel", "tiktok_pixel", "clear_logo", "clear_banner"]

    RESERVED_SLUGS = {"www", "app", "api", "admin", "static", "media", "store", "mail", "track",
                      "dashboard", "login", "register", "orders", "products"}

    def validate_slug(self, v):
        # الرابط بيتحول لدومين فرعي (slug.موقعك.com)، فلازم يكون حروف إنجليزي صغيرة وأرقام وشرطة بس
        v = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,38}[a-z0-9]", v):
            raise serializers.ValidationError("الرابط: حروف إنجليزي صغيرة وأرقام وشرطة، من 3 لـ 40 حرف")
        if v in self.RESERVED_SLUGS:
            raise serializers.ValidationError("الاسم ده محجوز، اختار اسم تاني")
        qs = Store.objects.filter(slug__iexact=v)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("الرابط ده مستخدم، اختار اسم تاني")
        return v

    def validate_brand_color(self, v):
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
            raise serializers.ValidationError("اللون لازم يكون بصيغة #RRGGBB")
        return v.lower()

    def _pixel(self, v):
        # المعرّف بيتحط جوه سكريبت في صفحة المتجر، فمنسمحش غير بالحروف والأرقام
        v = v.strip()
        if v and not re.fullmatch(r"[A-Za-z0-9]{5,40}", v):
            raise serializers.ValidationError("معرّف البيكسل غلط (حروف وأرقام بس)")
        return v
    def validate_facebook_pixel(self, v): return self._pixel(v)
    def validate_tiktok_pixel(self, v): return self._pixel(v)

    def _check_size(self, f):
        if f and f.size > MAX_IMAGE_MB * 1024 * 1024:
            raise serializers.ValidationError(f"الصورة أكبر من {MAX_IMAGE_MB} ميجا")
        return f
    def validate_logo(self, f): return self._check_size(f)
    def validate_banner(self, f): return self._check_size(f)

    def create(self, vd):
        vd.pop("clear_logo", None); vd.pop("clear_banner", None)
        return super().create(vd)

    def update(self, instance, vd):
        if vd.pop("clear_logo", False):
            instance.logo.delete(save=False); instance.logo = None
        if vd.pop("clear_banner", False):
            instance.banner.delete(save=False); instance.banner = None
        return super().update(instance, vd)

class PublicStoreSerializer(StoreSerializer):
    categories = CategorySerializer(many=True, read_only=True)
    products = serializers.SerializerMethodField()
    show_badge = serializers.SerializerMethodField()
    class Meta(StoreSerializer.Meta):
        fields = StoreSerializer.Meta.fields + ["categories", "products", "show_badge"]
    def get_show_badge(self, store):
        # المتاجر المجانية بتعرض "مبني بواسطة واصل"، وده بيجيب تجار جداد
        return current_plan(store.owner) == "free"
    def get_products(self, store):
        qs = store.products.filter(is_active=True).prefetch_related("images", "variants")
        return ProductSerializer(qs, many=True, context=self.context).data
