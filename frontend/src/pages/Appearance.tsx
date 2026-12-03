import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { useAuth } from "../auth";
import { readableOn, validColor } from "../theme";
import "../theme.css";
import "../store.css";

type Look = { description: string; brand_color: string; logo: string | null; banner: string | null; facebook_pixel: string; tiktok_pixel: string };
const PRESETS = ["#1d4e89", "#128c4a", "#c2410c", "#7c3aed", "#be123c", "#0f172a"];

export default function Appearance() {
  const { store } = useAuth();
  const [look, setLook] = useState<Look | null>(null);
  const [f, setF] = useState({ description: "", brand_color: "#1d4e89", facebook_pixel: "", tiktok_pixel: "" });
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [clearLogo, setClearLogo] = useState(false);
  const [clearBanner, setClearBanner] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  function fill(d: Look) {
    setLook(d);
    setF({ description: d.description, brand_color: validColor(d.brand_color), facebook_pixel: d.facebook_pixel, tiktok_pixel: d.tiktok_pixel });
  }
  useEffect(() => { api<Look>("/store/me/").then(fill); }, []);
  if (!look) return <p className="center">جاري التحميل...</p>;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setSaved(false);
    const body = new FormData();
    Object.entries(f).forEach(([k, v]) => body.append(k, v));
    if (logo) body.append("logo", logo);
    if (banner) body.append("banner", banner);
    if (clearLogo) body.append("clear_logo", "true");
    if (clearBanner) body.append("clear_banner", "true");
    try {
      fill(await api<Look>("/store/me/", { method: "PATCH", body }));
      setLogo(null); setBanner(null); setClearLogo(false); setClearBanner(false); setSaved(true);
      (e.target as HTMLFormElement).reset();
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const color = validColor(f.brand_color);
  const logoUrl = logo ? URL.createObjectURL(logo) : clearLogo ? null : look.logo;
  const bannerUrl = banner ? URL.createObjectURL(banner) : clearBanner ? null : look.banner;

  return (
    <div className="dash">
      <header><div><h1>مظهر المتجر</h1><p className="muted">خلّي متجرك شبه براندك، وفعّل بيكسل الإعلانات.</p></div></header>

      <form onSubmit={save}>
        <section>
          <h2>الهوية</h2>
          <div className="grid">
            <label>لوجو المتجر<input type="file" accept="image/*" onChange={(e) => { setLogo(e.target.files?.[0] ?? null); setClearLogo(false); }} />
              {look.logo && <button type="button" className="link danger" onClick={() => { setClearLogo(true); setLogo(null); }}>إزالة اللوجو</button>}
            </label>
            <label>بانر (صورة عريضة، الأفضل 3:1)<input type="file" accept="image/*" onChange={(e) => { setBanner(e.target.files?.[0] ?? null); setClearBanner(false); }} />
              {look.banner && <button type="button" className="link danger" onClick={() => { setClearBanner(true); setBanner(null); }}>إزالة البانر</button>}
            </label>
            <label className="wide">جملة تعريفية قصيرة (اختياري)<input maxLength={160} value={f.description} onChange={set("description")} placeholder="مثال: ملابس بنات بتوصل لكل مصر" /></label>
            <div className="wide">
              <strong>لون المتجر</strong>
              <div className="colors" style={{ marginTop: ".4rem" }}>
                {PRESETS.map((c) => <button type="button" key={c} style={{ background: c }} className={c === color ? "on" : ""} onClick={() => setF({ ...f, brand_color: c })} aria-label={c} />)}
                <input type="color" value={color} onChange={set("brand_color")} aria-label="لون مخصص" />
              </div>
            </div>
          </div>

          <div className="prev st">
            {bannerUrl && <img className="st-banner" src={bannerUrl} alt="" />}
            <div className="st-brand">{logoUrl && <img src={logoUrl} alt="" />}<strong>{store!.name}</strong></div>
            {f.description && <p className="st-tag" style={{ marginTop: ".4rem" }}>{f.description}</p>}
            <button type="button" className="brandbtn" style={{ "--store-color": color, "--store-text": readableOn(color) } as React.CSSProperties}>أضف للسلة</button>
            <span className="muted"> ← معاينة</span>
          </div>
        </section>

        <section>
          <h2>بيكسل الإعلانات</h2>
          <p className="muted">البيكسل بيخلي فيسبوك وتيك توك يعرفوا مين زار متجرك وأضاف وطلب، فتعمل إعلانات أذكى وأرخص. الأحداث اللي بنبعتها: مشاهدة منتج، إضافة للسلة، بدء الطلب، وإتمام الطلب. الإتمام بيتبعت لما العميل يضغط "أرسل الطلب" (لأن الدفع كاش).</p>
          <div className="grid">
            <label>Facebook Pixel ID<input dir="ltr" value={f.facebook_pixel} onChange={set("facebook_pixel")} placeholder="مثال: 123456789012345" /></label>
            <label>TikTok Pixel ID<input dir="ltr" value={f.tiktok_pixel} onChange={set("tiktok_pixel")} placeholder="مثال: C4ABCDEFGHIJKLMNOPQR" /></label>
          </div>
          <p className="muted">الرقم بتلاقيه في Meta Events Manager أو TikTok Events Manager. سيبه فاضي لو مش بتعمل إعلانات. وأي زائر لمتجرك بيتتبع بالبيكسل، فاذكر ده في سياسة الخصوصية لو عندك.</p>
        </section>

        {error && <p className="error">{error}</p>}
        {saved && <p className="okmsg">اتحفظ ✓ افتح متجرك وشوف الشكل الجديد.</p>}
        <button disabled={busy}>{busy ? "جاري الحفظ..." : "حفظ"}</button>
      </form>
    </div>
  );
}
