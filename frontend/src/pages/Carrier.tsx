import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { GOVERNORATES } from "../governorates";
import "../catalog.css";

type Info = { environment: string; has_key: boolean; key_last4: string; webhook_url: string; city_map: Record<string, string> };
type City = { name: string; code: string };

export default function Carrier() {
  const [info, setInfo] = useState<Info | null>(null);
  const [env, setEnv] = useState("staging");
  const [key, setKey] = useState("");
  const [map, setMap] = useState<Record<string, string>>({});
  const [cities, setCities] = useState<City[]>([]);
  const [sample, setSample] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function fill(d: Info) { setInfo(d); setEnv(d.environment); setMap(d.city_map); }
  useEffect(() => { api<Info>("/carrier/").then(fill); }, []);
  if (!info) return <p className="center">جاري التحميل...</p>;

  async function save(e?: FormEvent, extra: object = {}) {
    e?.preventDefault();
    setBusy(true); setError(""); setMsg("");
    try {
      fill(await api<Info>("/carrier/", { method: "PUT", body: { environment: env, api_key: key, city_map: map, ...extra } }));
      setKey(""); setMsg("اتحفظ ✓");
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setError(""); setMsg("");
    try {
      const r = await api<{ cities: City[]; sample_keys: string[] }>("/carrier/test/", { method: "POST" });
      setCities(r.cities); setSample(r.sample_keys);
      // ملء تلقائي بأحسن محاولة: لو اسم مدينة Bosta بيطابق المحافظة
      const next = { ...map };
      GOVERNORATES.forEach((g) => { const c = r.cities.find((x) => x.code && x.name.trim() === g); if (c && !next[g]) next[g] = c.code; });
      setMap(next);
      setMsg(`الاتصال شغال ✓ (${r.cities.length} مدينة). راجع الأكواد تحت واضغط حفظ.`);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return (
    <div className="dash">
      <header><div><h1>شركة الشحن (Bosta)</h1><p className="muted">اشحن الطلب بضغطة، وتابع حالته وفلوسه.</p></div></header>

      <section>
        <h2>ميزة تجريبية</h2>
        <p className="muted">ابدأ على بيئة <strong>staging</strong> بشحنات تجريبية، وماتبعتش شحنات حقيقية قبل ما تتأكد إن العنوان والمبلغ بيوصلوا لـ Bosta صح. لو ظهر خطأ، الرسالة بتيجي من Bosta نفسها، ابعتها لينا.</p>
      </section>

      <section>
        <h2>الربط</h2>
        <form onSubmit={save} className="grid">
          <label>البيئة
            <select value={env} onChange={(e) => setEnv(e.target.value)}>
              <option value="staging">تجريبية (staging)</option>
              <option value="production">حقيقية (production)، شحنات بتتحاسب</option>
            </select>
          </label>
          <label>مفتاح API (من لوحة Bosta ← Integration / API)
            <input type="password" autoComplete="off" dir="ltr" value={key} onChange={(e) => setKey(e.target.value)} placeholder={info.has_key ? `محفوظ (آخره ${info.key_last4}). اكتب مفتاح جديد للتغيير` : ""} />
          </label>
          <div className="wide">
            <button disabled={busy}>حفظ</button>{" "}
            <button type="button" className="link" disabled={busy || !info.has_key} onClick={test}>اختبار الاتصال وجلب المدن</button>{" "}
            {info.has_key && <button type="button" className="link danger" onClick={() => confirm("حذف المفتاح؟") && save(undefined, { clear_key: true, api_key: "" })}>حذف المفتاح</button>}
          </div>
        </form>
        {error && <p className="error">{error}</p>}
        {msg && <p className="okmsg">{msg}</p>}
        <p className="muted">المفتاح بيتخزن مشفّر ومش بيظهر تاني.</p>
      </section>

      <section>
        <h2>رابط التحديث التلقائي (Webhook)</h2>
        <p className="muted">انسخ الرابط ده في لوحة Bosta، عشان حالة الشحنة تتحدث عندنا لوحدها. الرابط فيه سر، ماتشاركوش مع حد.</p>
        <input readOnly dir="ltr" value={info.webhook_url} onFocus={(e) => e.target.select()} />
        <p className="muted">لو الرابط بيبدأ بـ localhost فـ Bosta مش هتقدر توصله. ده بيشتغل بس بعد النشر على دومين حقيقي (SITE_URL).</p>
      </section>

      <section>
        <h2>أكواد مدن Bosta للمحافظات</h2>
        <p className="muted">لازم كل محافظة تشحن ليها يبقى لها كود مدينة Bosta (مثلًا EG-01). اضغط "اختبار الاتصال" يجيب المدن ويحاول يملأ الأكواد لوحده، وراجع كل كود قبل الحفظ.</p>
        {sample.length > 0 && cities.every((c) => !c.code) && <p className="error">رد Bosta بالحقول دي: {sample.join("، ")}. مقدرناش نقرا الأكواد تلقائي، اكتبها يدوي من لوحة Bosta.</p>}
        {cities.length > 0 && <details><summary>مدن Bosta ({cities.length})</summary><p dir="ltr" style={{ lineHeight: 1.9 }}>{cities.map((c) => `${c.name}=${c.code}`).join("  |  ")}</p></details>}
        <div className="grid" style={{ marginTop: ".8rem" }}>
          {GOVERNORATES.map((g) => (
            <label key={g}>{g}<input dir="ltr" value={map[g] ?? ""} onChange={(e) => setMap({ ...map, [g]: e.target.value })} placeholder="EG-01" /></label>
          ))}
        </div>
        <p style={{ marginTop: "1rem" }}><button disabled={busy} onClick={() => save()}>حفظ الأكواد</button></p>
      </section>
    </div>
  );
}
