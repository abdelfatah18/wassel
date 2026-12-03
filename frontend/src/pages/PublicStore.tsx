import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, errorText } from "../api";
import { useCart } from "../cart";
import { isValidPhone, placeOrder, previewCoupon } from "../orders";
import { GOVERNORATES } from "../governorates";
import { initPixels, track } from "../pixels";
import { readableOn, validColor } from "../theme";
import { Category, Product } from "../types";
import "../store.css";
import "../coupon.css";
import "../catalog.css";
import "../theme.css";
import "../protect.css";
import { BRAND } from "../config";

type StoreData = {
  name: string; slug: string; whatsapp: string; currency: string; description: string; brand_color: string;
  logo: string | null; banner: string | null; facebook_pixel: string; tiktok_pixel: string; show_badge: boolean;
  categories: Category[]; products: Product[];
};

type Rate = { governorate: string; fee: string };
const cover = (p: Product) => p.image || p.images[0]?.image || null;

export default function PublicStore() {
  const { slug = "" } = useParams();
  const [store, setStore] = useState<StoreData | null>(null);
  const [missing, setMissing] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [cat, setCat] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [vsel, setVsel] = useState<number | null>(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [c, setC] = useState({ name: "", phone: "", address: "", governorate: "" });
  const [rates, setRates] = useState<Rate[]>([]);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cart = useCart(slug);
  const checkoutStarted = useRef(false);

  const load = () => api<StoreData>(`/public/${slug}/`).then(setStore).catch(() => setMissing(true));
  useEffect(() => { load(); }, [slug]);
  useEffect(() => { api<Rate[]>(`/public/${slug}/shipping/`).then(setRates).catch(() => setRates([])); }, [slug]);
  useEffect(() => { setApplied(null); }, [cart.total]);
  useEffect(() => { if (store) initPixels(store.facebook_pixel, store.tiktok_pixel); }, [store?.facebook_pixel, store?.tiktok_pixel]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (store?.products ?? []).filter(
      (p) => (cat === null || p.category === cat) && (!term || (p.name + " " + p.description).toLowerCase().includes(term))
    );
  }, [store, cat, q]);

  if (missing) return <p className="center">المتجر ده مش موجود. اتأكد من الرابط.</p>;
  if (!store) return <p className="center">جاري التحميل...</p>;

  const open = store.products.find((p) => p.id === openId) ?? null;
  const openProduct = (p: Product) => {
    setOpenId(p.id); setVsel(null); setImgIdx(0); window.scrollTo({ top: 0, behavior: "smooth" });
    track("ViewContent", { id: p.id, name: p.name, value: Number(p.price), currency: store.currency });
  };

  function addToCart(p: Product, variantId: number | null) {
    const v = p.variants.find((x) => x.id === variantId);
    if (p.variants.length && !v) return;
    cart.add({
      key: `${p.id}:${v?.id ?? 0}`, id: p.id, variant: v?.id ?? null,
      name: v ? `${p.name} - ${v.label}` : p.name,
      price: Number(v?.price_override ?? p.price),
      stock: v ? v.stock : p.stock,
    });
    track("AddToCart", { id: p.id, name: p.name, value: Number(v?.price_override ?? p.price), currency: store!.currency });
    setShowCart(true);
  }

  async function applyCoupon() {
    setCouponError("");
    try { setApplied({ code: code.trim().toUpperCase(), discount: await previewCoupon(slug, code, cart.total) }); }
    catch (err) { setApplied(null); setCouponError(errorText(err)); }
  }

  async function checkout(e: FormEvent) {
    e.preventDefault();
    if (!isValidPhone(c.phone)) { setError("رقم الموبايل غير صحيح، اكتبه زي 01012345678"); return; }
    setBusy(true); setError("");
    try {
      const url = await placeOrder(store!, cart.lines, { ...c, coupon: applied?.code });
      track("Purchase", { value: final, currency: store!.currency, items: cart.count });
      cart.clear();
      await new Promise((r) => setTimeout(r, 700)); // نستنى شوية عشان طلب البيكسل يلحق يتبعت قبل ما نفتح واتساب
      window.location.href = url;
    } catch (err) { setError(errorText(err)); load(); }
    finally { setBusy(false); }
  }

  function startCheckout() {
    if (checkoutStarted.current) return;
    checkoutStarted.current = true;
    track("InitiateCheckout", { value: cart.total, currency: store!.currency, items: cart.count });
  }
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setC({ ...c, [k]: e.target.value });
  // مصاريف الشحن: سعر المحافظة، أو "باقي المحافظات"، أو مش متاح
  const rateMap: Record<string, number> = Object.fromEntries(rates.map((r) => [r.governorate, Number(r.fee)]));
  const hasShipping = rates.length > 0;
  const shipFee: number | null = !hasShipping ? 0 : c.governorate ? (rateMap[c.governorate] ?? rateMap["*"] ?? null) : null;
  const unavailable = hasShipping && !!c.governorate && shipFee === null;
  const final = cart.total - (applied?.discount ?? 0) + (shipFee ?? 0);
  const gallery = open ? [open.image, ...open.images.map((i) => i.image)].filter(Boolean) as string[] : [];
  const chosen = open?.variants.find((v) => v.id === vsel);
  const shownPrice = chosen?.price_override ?? open?.price;

  return (
    <div className="st" style={{ "--store-color": validColor(store.brand_color), "--store-text": readableOn(store.brand_color) } as React.CSSProperties}>
      <header className="st-head">
        <div className="st-brand">{store.logo && <img src={store.logo} alt="" />}<h1>{store.name}</h1></div>
        <span><Link to={`/store/${slug}/track`} style={{ marginInlineEnd: "1rem" }}>تتبع طلبك</Link><button className="st-cartbtn" onClick={() => setShowCart(!showCart)}>السلة ({cart.count})</button></span>
      </header>

      {store.banner && <img className="st-banner" src={store.banner} alt="" />}
      {store.description && <p className="st-tag">{store.description}</p>}

      {open && (
        <section className="pd">
          <div>
            {gallery.length ? <img className="main" src={gallery[Math.min(imgIdx, gallery.length - 1)]} alt={open.name} /> : <div className="main" />}
            {gallery.length > 1 && (
              <div className="thumbs">
                {gallery.map((g, i) => <img key={g} src={g} alt="" className={i === imgIdx ? "on" : ""} onClick={() => setImgIdx(i)} />)}
              </div>
            )}
          </div>
          <div>
            <button className="link pd-close" onClick={() => setOpenId(null)}>إغلاق ✕</button>
            <h2>{open.name}</h2>
            <p className="st-price">{shownPrice} {store.currency}</p>
            {open.description && <p className="muted">{open.description}</p>}
            {open.variants.length > 0 && (
              <>
                <strong>اختار:</strong>
                <div className="vopts">
                  {open.variants.map((v) => (
                    <button key={v.id} className={v.id === vsel ? "on" : ""} disabled={v.stock < 1} onClick={() => setVsel(v.id)}>{v.label}</button>
                  ))}
                </div>
              </>
            )}
            {open.total_stock > 0
              ? <button className="brandbtn" disabled={open.variants.length > 0 && vsel === null} onClick={() => addToCart(open, vsel)}>
                  {open.variants.length > 0 && vsel === null ? "اختار الأول" : "أضف للسلة"}
                </button>
              : <span className="st-out">نفدت الكمية</span>}
          </div>
        </section>
      )}

      {store.products.length > 0 && (
        <input className="searchbox" placeholder="ابحث عن منتج..." value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {store.categories.length > 0 && (
        <div className="chips">
          <button className={cat === null ? "on" : ""} onClick={() => setCat(null)}>الكل</button>
          {store.categories.map((k) => <button key={k.id} className={cat === k.id ? "on" : ""} onClick={() => setCat(k.id)}>{k.name}</button>)}
        </div>
      )}

      {store.products.length === 0 && <p className="muted">المتجر لسه بيجهز منتجاته. ارجع قريب.</p>}
      {store.products.length > 0 && shown.length === 0 && <p className="muted">مفيش منتجات مطابقة. جرّب كلمة تانية أو تصنيف تاني.</p>}
      <div className="st-grid">
        {shown.map((p) => (
          <article className="st-card" key={p.id}>
            <div onClick={() => openProduct(p)} style={{ cursor: "pointer" }}>
              {cover(p) ? <img src={cover(p)!} alt={p.name} /> : <div className="st-ph" />}
            </div>
            <div className="st-body">
              <strong>{p.name}</strong>
              <span className="st-price">{p.variants.length ? "من " : ""}{p.price} {store.currency}</span>
              {p.total_stock < 1
                ? <span className="st-out">نفدت الكمية</span>
                : p.variants.length > 0
                  ? <button className="brandbtn" onClick={() => openProduct(p)}>اختار المقاس/اللون</button>
                  : <button className="brandbtn" onClick={() => addToCart(p, null)}>أضف للسلة</button>}
            </div>
          </article>
        ))}
      </div>

      {showCart && (
        <section className="st-cart">
          <h2>سلتك</h2>
          {cart.lines.length === 0 ? <p className="muted">السلة فاضية. أضف منتج وكمّل.</p> : (
            <>
              {cart.lines.map((l) => (
                <div className="st-line" key={l.key}>
                  <span className="nm">{l.name}</span>
                  <div className="st-qty">
                    <button onClick={() => cart.setQty(l.key, l.qty - 1)} aria-label="نقص">−</button>
                    <span>{l.qty}</span>
                    <button onClick={() => cart.setQty(l.key, l.qty + 1)} disabled={l.qty >= l.stock} aria-label="زود">+</button>
                  </div>
                  <span>{l.price * l.qty} {store.currency}</span>
                </div>
              ))}

              <div className="cp">
                <label>عندك كود خصم؟<input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} /></label>
                <button type="button" onClick={applyCoupon} disabled={!code.trim()}>تطبيق</button>
              </div>
              {couponError && <p className="error">{couponError}</p>}
              {applied && <p className="cp-ok">تم تطبيق الكود {applied.code}</p>}
              {applied && <div className="st-disc"><span>الخصم</span><span>-{applied.discount} {store.currency}</span></div>}

              {hasShipping && c.governorate && !unavailable && <div className="st-disc" style={{ color: "inherit" }}><span>الشحن ({c.governorate})</span><span>{shipFee} {store.currency}</span></div>}
              <div className="st-total"><span>الإجمالي</span><span>{final} {store.currency}</span></div>
              <form className="st-form" onSubmit={checkout}>
                <label>اسمك<input value={c.name} onChange={set("name")} onFocus={startCheckout} required /></label>
                <label>رقم موبايلك<input dir="ltr" inputMode="tel" placeholder="01012345678" value={c.phone} onChange={set("phone")} required /></label>
                {hasShipping && (
                  <label>المحافظة
                    <select value={c.governorate} onChange={set("governorate")} required>
                      <option value="">اختار المحافظة</option>
                      {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </label>
                )}
                {unavailable && <p className="error">التوصيل مش متاح لمحافظتك حاليًا.</p>}
                <label>عنوان التوصيل<textarea rows={2} value={c.address} onChange={set("address")} required /></label>
                <p className="st-note">الدفع: كاش عند الاستلام</p>
                {error && <p className="error">{error}</p>}
                <button className="st-wa" disabled={busy || unavailable}>{busy ? "جاري الإرسال..." : "أرسل الطلب"}</button>
              </form>
            </>
          )}
        </section>
      )}
      {store.show_badge && (
        <footer className="st-badge"><a href={`/register?ref=${store.slug}`}>متجر مبني بواسطة {BRAND} · ابدأ متجرك مجانًا</a></footer>
      )}
    </div>
  );
}
