"""
بيعمل بيانات تجريبية كاملة لتجربة كل ميزات واصل.

    python manage.py seed_demo            # أول مرة
    python manage.py seed_demo --reset    # يمسح بيانات التجربة القديمة ويعملها من جديد

أمان: بيشتغل بس على جهازك (DEBUG=True)، وبيمسح بس المستخدمين اللي أسماؤهم بتبدأ بـ demo_ (ومتاجرهم وطلباتهم).
بياناتك الحقيقية مابتتلمسش. مفيش إيميلات بتتبعت أثناء التشغيل.
"""
import random
from datetime import timedelta
from decimal import Decimal
from io import BytesIO

from django.conf import settings
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from billing.models import Subscription
from orders.models import BlockedPhone, CarrierAccount, Coupon, Order, OrderItem, Shipment, ShippingRate
from orders.services import norm_phone
from stores.models import Category, Product, ProductImage, Store, Variant

PASSWORD = "Demo12345!"

def make_png(color, size=(500, 500), shape="circle"):
    """صورة بسيطة ملوّنة للتجربة (مفيش حاجة محتاجة إنترنت)."""
    from PIL import Image, ImageDraw
    img = Image.new("RGB", size, color)
    d = ImageDraw.Draw(img)
    w, h = size
    box = (w * 0.3, h * 0.2, w * 0.7, h * 0.8) if shape == "circle" else (w * 0.1, h * 0.25, w * 0.9, h * 0.75)
    d.ellipse(box, fill=(255, 255, 255)) if shape == "circle" else d.rectangle(box, fill=(255, 255, 255))
    buf = BytesIO()
    img.save(buf, "PNG")
    return ContentFile(buf.getvalue())

class Command(BaseCommand):
    help = "بيانات تجريبية لتجربة واصل"

    def add_arguments(self, p):
        p.add_argument("--reset", action="store_true", help="امسح بيانات التجربة القديمة الأول")
        p.add_argument("--no-images", action="store_true", help="من غير صور")
        p.add_argument("--force", action="store_true", help="تشغيل برغم إن DEBUG=False (مش مفضّل)")

    def handle(self, *args, **o):
        if not settings.DEBUG and not o["force"]:
            raise CommandError("الأمر ده للتجربة على جهازك بس (DEBUG=True). مش هيشتغل على سيرفر حقيقي.")
        settings.EMAIL_BACKEND = "django.core.mail.backends.dummy.EmailBackend"  # من غير إيميلات أثناء التجهيز
        old = User.objects.filter(username__startswith="demo_")
        if old.exists():
            if not o["reset"]:
                raise CommandError("بيانات التجربة موجودة بالفعل. شغّل: python manage.py seed_demo --reset")
            old.delete()
        with transaction.atomic():
            self.seed(images=not o["no_images"])

    # ------------------------------------------------------------
    def user(self, name, email, active=True):
        return User.objects.create_user(username=name, email=email, password=PASSWORD, is_active=active)

    def seed(self, images):
        random.seed(7)
        now = timezone.now()

        seller = self.user("demo_seller", "seller@demo.test")
        limit = self.user("demo_limit", "limit@demo.test")
        pro = self.user("demo_pro", "pro@demo.test")
        self.user("demo_new", "new@demo.test")                     # من غير متجر
        self.user("demo_unverified", "unverified@demo.test", active=False)  # غير مؤكد الإيميل
        expired = self.user("demo_expired", "expired@demo.test")

        Subscription.objects.create(owner=pro, plan="pro", expires_at=now + timedelta(days=30))
        Subscription.objects.create(owner=expired, plan="pro", expires_at=now - timedelta(days=5))

        # ---------------- المتجر الرئيسي ----------------
        shop = Store.objects.create(
            owner=seller, name="متجر تجريبي", slug="demo-shop", whatsapp="201000000001", currency="EGP",
            description="ملابس وإكسسوارات وعطور بتوصل لكل مصر", brand_color="#c2410c",
        )
        if images:
            shop.logo.save("logo.png", make_png((194, 65, 12)), save=False)
            shop.banner.save("banner.png", make_png((254, 215, 170), (1500, 500), "rect"), save=False)
            shop.save()
        cats = {n: Category.objects.create(store=shop, name=n) for n in ("ملابس", "إكسسوارات", "عطور")}

        colors = [(37, 99, 235), (22, 163, 74), (147, 51, 234), (225, 29, 72), (8, 145, 178), (217, 119, 6), (100, 116, 139), (190, 24, 93)]
        P, V = {}, {}

        def product(name, price, stock, cat=None, active=True, i=0, extra_images=0):
            p = Product.objects.create(store=shop, category=cats.get(cat), name=name, price=Decimal(price), stock=stock,
                                       is_active=active, description=f"وصف تجريبي لـ {name}")
            if images:
                p.image.save(f"p{p.pk}.png", make_png(colors[i % len(colors)]), save=True)
                for k in range(extra_images):
                    ProductImage.objects.create(product=p).image.save(f"p{p.pk}-{k}.png", make_png(colors[(i + k + 1) % len(colors)], shape="rect"), save=True)
            P[name] = p
            return p

        t = product("تيشيرت قطن", "250", 0, "ملابس", i=0, extra_images=2)
        for label, stock, price in (("M", 10, None), ("L", 2, None), ("XL", 0, None), ("XXL", 5, "280")):
            V[(t.name, label)] = Variant.objects.create(product=t, label=label, stock=stock, price_override=Decimal(price) if price else None)
        product("جاكيت جينز", "700", 15, "ملابس", i=1)
        product("حقيبة يد", "450", 2, "إكسسوارات", i=2)       # مخزون قليل
        product("ساعة كلاسيك", "900", 0, "إكسسوارات", i=3)    # نفدت
        product("عطر ليلي", "600", 30, "عطور", i=4)
        product("سلسلة فضة", "320", 8, "إكسسوارات", i=5)
        product("منتج مخفي", "100", 5, "عطور", active=False, i=6)
        product("وشاح حرير", "150", 40, "ملابس", i=7, extra_images=3)

        # ---------------- الشحن والكوبونات ----------------
        rates = {"*": 60, "القاهرة": 40, "الجيزة": 40, "الإسكندرية": 55, "أسوان": 90}
        for g, f in rates.items():
            ShippingRate.objects.create(store=shop, governorate=g, fee=Decimal(f))
        cp = {
            "WELCOME10": Coupon.objects.create(store=shop, code="WELCOME10", kind="percent", value=Decimal("10"), used_count=2),
            "SAVE50": Coupon.objects.create(store=shop, code="SAVE50", kind="fixed", value=Decimal("50"), min_order=Decimal("300")),
            "EXPIRED": Coupon.objects.create(store=shop, code="EXPIRED", kind="percent", value=Decimal("20"), expires_at=now - timedelta(days=1)),
            "LIMITED": Coupon.objects.create(store=shop, code="LIMITED", kind="percent", value=Decimal("15"), max_uses=1, used_count=1),
            "INACTIVE": Coupon.objects.create(store=shop, code="INACTIVE", kind="fixed", value=Decimal("30"), is_active=False),
        }
        BlockedPhone.objects.create(store=shop, phone="01088888888", phone_key=norm_phone("01088888888"), reason="طلبات وهمية (بيانات تجربة)")
        CarrierAccount.objects.create(store=shop, webhook_secret="demo-secret-123")  # لتجربة الويب هوك من غير مفتاح Bosta

        # ---------------- الطلبات ----------------
        # (الاسم، الموبايل، المحافظة، الحالة، أكّد؟، مدفوع؟، من كام يوم، [(منتج، اختيار، كمية)], كوبون، شحنة)
        specs = [
            ("أحمد علي", "01011111111", "القاهرة", "new", False, False, 0, [("تيشيرت قطن", "M", 1), ("عطر ليلي", None, 1)], None, None),
            ("منى حسن", "01022222222", "الجيزة", "new", True, False, 0, [("جاكيت جينز", None, 1)], "WELCOME10", None),
            ("سارة محمود", "01033333333", "الإسكندرية", "preparing", True, False, 1, [("وشاح حرير", None, 2)], None,
             dict(carrier="bosta", name="", tracking="BT1001", status="created")),
            ("كريم سعيد", "01044444444", "الدقهلية", "shipped", True, False, 2, [("سلسلة فضة", None, 1)], None,
             dict(carrier="manual", name="Aramex", tracking="AR100001", status="created")),
            ("نورا إبراهيم", "01055555555", "القاهرة", "delivered", True, False, 3, [("عطر ليلي", None, 2)], None,
             dict(carrier="manual", name="Mylerz", tracking="MY200002", status="delivered", settled=False)),
            ("هدى فتحي", "01066666666", "الجيزة", "delivered", True, True, 5, [("جاكيت جينز", None, 1), ("وشاح حرير", None, 1)], "WELCOME10",
             dict(carrier="manual", name="Bosta", tracking="BO300003", status="delivered", settled=True)),
            ("عمرو خالد", "01099999999", "القاهرة", "returned", True, False, 6, [("حقيبة يد", None, 1)], None, None),
            ("عمرو خالد", "01099999999", "القاهرة", "cancelled", False, False, 9, [("وشاح حرير", None, 1)], None, None),
            ("عمرو خالد", "01099999999", "الجيزة", "returned", True, False, 12, [("تيشيرت قطن", "XXL", 1)], None, None),
            ("ياسمين طارق", "01077777777", "الإسماعيلية", "delivered", True, True, 8, [("عطر ليلي", None, 1), ("سلسلة فضة", None, 1)], None, None),
            ("مصطفى جابر", "01088888888", "القاهرة", "cancelled", False, False, 4, [("حقيبة يد", None, 1)], None, None),
            ("رنا عادل", "01012121212", "أسوان", "delivered", True, True, 15, [("جاكيت جينز", None, 2)], None, None),
            ("خالد منصور", "01022223333", "القاهرة", "delivered", True, True, 18, [("وشاح حرير", None, 3)], None, None),
        ]
        first_id = None
        for name, phone, gov, status, confirmed, paid, days, items, coupon, ship in specs:
            lines = []
            for pname, label, qty in items:
                p = P[pname]
                v = V.get((pname, label)) if label else None
                price = v.price_override if v and v.price_override is not None else p.price
                lines.append((p, v, f"{pname} - {label}" if label else pname, price, qty))
            subtotal = sum(price * qty for _, _, _, price, qty in lines)
            discount = cp[coupon].discount_for(subtotal) if coupon else Decimal("0")
            fee = Decimal(rates.get(gov, rates["*"]))
            o = Order.objects.create(
                store=shop, customer_name=name, phone=phone, phone_key=norm_phone(phone), address=f"{gov}، شارع التجربة {random.randint(1, 90)}",
                governorate=gov, status=status, is_confirmed=confirmed, is_paid=paid, subtotal=subtotal, discount=discount,
                coupon_code=coupon or "", shipping_fee=fee, total=subtotal - discount + fee,
            )
            Order.objects.filter(pk=o.pk).update(created_at=timezone.now() - timedelta(days=days, hours=random.randint(0, 5)))
            first_id = first_id or o.pk
            for p, v, nm, price, qty in lines:
                OrderItem.objects.create(order=o, product=p, variant=v, name=nm, price=price, qty=qty)
            if ship:
                done = ship["status"] == "delivered"
                Shipment.objects.create(
                    order=o, carrier=ship["carrier"], carrier_name=ship["name"], tracking_number=ship["tracking"], status=ship["status"],
                    cod_amount=Decimal("0") if paid else o.total, settled=ship.get("settled", False),
                    delivered_at=timezone.now() - timedelta(days=max(days - 1, 0)) if done else None,
                )

        # ---------------- حسابات الحدود ----------------
        lim = Store.objects.create(owner=limit, name="متجر الحد المجاني", slug="demo-limit", whatsapp="201000000002")
        for i in range(1, 11):
            Product.objects.create(store=lim, name=f"منتج {i}", price=Decimal("100") + i, stock=10)
        pr = Store.objects.create(owner=pro, name="متجر الباقة الاحترافية", slug="demo-pro", whatsapp="201000000003")
        for i in range(1, 13):
            Product.objects.create(store=pr, name=f"منتج برو {i}", price=Decimal("200") + i, stock=10)
        ex = Store.objects.create(owner=expired, name="متجر الباقة المنتهية", slug="demo-expired", whatsapp="201000000004")
        Product.objects.create(store=ex, name="منتج وحيد", price=Decimal("99"), stock=5)

        w = self.stdout.write
        w("\n✔ تمت بيانات التجربة. كلمة السر لكل الحسابات:  " + PASSWORD + "\n")
        w("  demo_seller      متجر كامل بطلبات بكل الحالات    →  /store/demo-shop")
        w("  demo_limit       10 منتجات بالظبط (جرّب تضيف الـ11)")
        w("  demo_pro         باقة احترافية (12 منتج)")
        w("  demo_expired     باقة احترافية منتهية (بقت مجانية)")
        w("  demo_new         حساب من غير متجر (جرّب إنشاء المتجر والبداية)")
        w("  demo_unverified  إيميل غير مؤكد (جرّب الدخول بيه)")
        w("\nكوبونات متجر demo-shop:  WELCOME10 · SAVE50 (حد أدنى 300) · EXPIRED · LIMITED · INACTIVE")
        w("رقم محظور للتجربة:  01088888888")
        w(f"تتبع طلب:  رقم الطلب {first_id}  وموبايل 01011111111  →  /store/demo-shop/track")
        w(f"\nويب هوك تجريبي لشحنة BT1001 (شغّل السيرفر قبلها بالمتغير BOSTA_STATE_MAP، الخطوات في TEST-GUIDE-AR.md):")
        w(f'  Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/webhooks/bosta/{shop.pk}/?secret=demo-secret-123" '
          f'-ContentType "application/json" -Body \'{{"trackingNumber":"BT1001","state":45}}\'\n')
