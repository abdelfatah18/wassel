from django.http import Http404, HttpResponse
from django.utils.html import escape

from stores.models import Store

def share_page(request, slug):
    """
    رابط المشاركة: /api/share/<slug>/
    واتساب وفيسبوك بيقروا الـ meta tags من الصفحة دي عشان يعرضوا اسم المتجر وصورته (الموقع نفسه React
    ومابيقدمش الـ tags دي)، والزائر العادي بيتحوّل لصفحة المتجر علطول.
    """
    store = Store.objects.filter(slug__iexact=slug).first()
    if not store:
        raise Http404
    site = f"{request.scheme}://{request.get_host()}"
    target = f"{site}/store/{store.slug}"
    title = escape(store.name)
    desc = escape(store.description or f"تسوّق من {store.name} واطلب مباشرة على واتساب")
    image = store.banner or store.logo
    image_tag = ""
    if image:
        img_url = escape(request.build_absolute_uri(image.url))
        image_tag = f'<meta property="og:image" content="{img_url}"><meta name="twitter:card" content="summary_large_image">'
    html = f"""<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:type" content="website"><meta property="og:locale" content="ar_AR">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:url" content="{escape(target)}">{image_tag}
<meta http-equiv="refresh" content="0;url={escape(target)}">
</head><body><p><a href="{escape(target)}">افتح متجر {title}</a></p></body></html>"""
    resp = HttpResponse(html)
    resp["Cache-Control"] = "public, max-age=300"
    return resp
