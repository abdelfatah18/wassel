import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api";
import "./onboarding.css";

type Data = { slug: string; steps: { product: boolean; shipping: boolean; branding: boolean; order: boolean } };
const SHARED_KEY = "wassel_shared";

// بيظهر في الصفحة الرئيسية لحد ما البائع يخلّص كل الخطوات
export default function Onboarding() {
  const [d, setD] = useState<Data | null>(null);
  const [shared, setShared] = useState(localStorage.getItem(SHARED_KEY) === "1");
  const [copied, setCopied] = useState("");

  useEffect(() => { api<Data>("/onboarding/").then(setD).catch(() => setD(null)); }, []);
  if (!d) return null;

  const origin = window.location.origin;
  const storeLink = `${origin}/store/${d.slug}`;
  const shareLink = `${origin}/api/share/${d.slug}/`; // بيظهر بصورة واسم المتجر على واتساب وفيسبوك
  const local = /localhost|127\.0\.0\.1/.test(origin);

  const items: { ok: boolean; label: string; to?: string }[] = [
    { ok: d.steps.product, label: "أضف أول منتج", to: "/products" },
    { ok: d.steps.shipping, label: "حدد أسعار الشحن", to: "/shipping" },
    { ok: d.steps.branding, label: "ظبّط شكل متجرك (لوجو أو جملة تعريفية)", to: "/design" },
    { ok: shared, label: "شارك رابط متجرك مع أول 5 ناس تعرفهم" },
    { ok: d.steps.order, label: "استلم أول طلب 🎉" },
  ];
  const done = items.filter((i) => i.ok).length;
  if (done === items.length) return null;

  function markShared() { localStorage.setItem(SHARED_KEY, "1"); setShared(true); }
  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); markShared(); } catch { /* المتصفح مانع النسخ */ }
  }
  const waShare = `https://wa.me/?text=${encodeURIComponent(`متجري الجديد 🛍️ تقدر تطلب مباشرة من هنا:\n${shareLink}`)}`;

  return (
    <div className="dash ob-wrap">
      <div className="ob">
        <h2>ابدأ من هنا ({done} من {items.length})</h2>
        <p className="muted" style={{ margin: 0 }}>خطوات بسيطة تجهّز متجرك لأول طلب.</p>
        <div className="bar"><i style={{ width: `${(done / items.length) * 100}%` }} /></div>
        <ol>
          {items.map((i) => (
            <li key={i.label} className={i.ok ? "done" : ""}>
              <span className="dot">{i.ok ? "✓" : ""}</span>
              <span className="t">{i.label}</span>
              {!i.ok && i.to && <Link to={i.to} style={{ marginInlineStart: "auto" }}>ابدأ</Link>}
            </li>
          ))}
        </ol>

        <strong>روابط متجرك</strong>
        <div className="links">
          <div className="row">
            <input readOnly dir="ltr" value={shareLink} onFocus={(e) => e.target.select()} aria-label="رابط المشاركة" />
            <button type="button" onClick={() => copy(shareLink, "share")}>{copied === "share" ? "اتنسخ ✓" : "نسخ رابط المشاركة"}</button>
            <a href={waShare} target="_blank" rel="noreferrer" onClick={markShared}>شاركه على واتساب</a>
          </div>
          <p className="muted" style={{ margin: 0 }}>رابط المشاركة بيظهر باسم وصورة متجرك على واتساب وفيسبوك. الرابط المباشر: <a href={storeLink} target="_blank" rel="noreferrer" dir="ltr">{storeLink}</a></p>
          {local && <p className="error" style={{ margin: 0 }}>الروابط دي شغالة على جهازك بس. هتشتغل مع الناس بعد ما تنشر الموقع على دومين حقيقي.</p>}
        </div>
      </div>
    </div>
  );
}
