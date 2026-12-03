import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { useAuth } from "../auth";

type Coupon = { id: number; code: string; kind: "percent" | "fixed"; value: string; min_order: string; max_uses: number | null; used_count: number; expires_at: string | null; is_active: boolean };
const empty = { code: "", kind: "percent", value: "", min_order: "0", max_uses: "", expires: "" };

export default function Coupons() {
  const { store } = useAuth();
  const [items, setItems] = useState<Coupon[]>([]);
  const [f, setF] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<Coupon[]>("/coupons/").then(setItems).catch(() => setError("مقدرناش نجيب الكوبونات"));
  useEffect(() => { load(); }, []);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/coupons/", { method: "POST", body: {
        code: f.code, kind: f.kind, value: f.value, min_order: f.min_order || "0",
        max_uses: f.max_uses ? Number(f.max_uses) : null,
        expires_at: f.expires ? `${f.expires}T23:59:59` : null,
      } });
      setF(empty);
      await load();
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  const toggle = async (c: Coupon) => { await api(`/coupons/${c.id}/`, { method: "PATCH", body: { is_active: !c.is_active } }); load(); };
  const remove = async (c: Coupon) => { if (confirm(`حذف الكوبون ${c.code}؟`)) { await api(`/coupons/${c.id}/`, { method: "DELETE" }); load(); } };
  const label = (c: Coupon) => (c.kind === "percent" ? `${Number(c.value)}%` : `${c.value} ${store!.currency}`);

  return (
    <div className="dash">
      <header>
        <div>
          <h1>الكوبونات</h1>
          <p className="muted">أكواد خصم تشاركها مع عملائك في الإعلانات والستوري</p>
        </div>
      </header>

      <section>
        <h2>كوبون جديد</h2>
        <form onSubmit={add} className="grid">
          <label>الكود (مثال: RAMADAN10)<input dir="ltr" value={f.code} onChange={set("code")} required /></label>
          <label>نوع الخصم
            <select value={f.kind} onChange={set("kind")}>
              <option value="percent">نسبة %</option>
              <option value="fixed">مبلغ ثابت</option>
            </select>
          </label>
          <label>قيمة الخصم<input type="number" step="0.01" min="0.01" value={f.value} onChange={set("value")} required /></label>
          <label>أقل قيمة للطلب<input type="number" min="0" value={f.min_order} onChange={set("min_order")} /></label>
          <label>أقصى عدد استخدامات (فاضي = بلا حد)<input type="number" min="1" value={f.max_uses} onChange={set("max_uses")} /></label>
          <label>ينتهي في (اختياري)<input type="date" value={f.expires} onChange={set("expires")} /></label>
          {error && <p className="error wide">{error}</p>}
          <button disabled={busy}>حفظ الكوبون</button>
        </form>
      </section>

      <section>
        <h2>كوبوناتك ({items.length})</h2>
        {items.length === 0 && <p className="muted">لسه مفيش كوبونات.</p>}
        <ul className="list">
          {items.map((c) => (
            <li key={c.id} className={c.is_active ? "" : "off"}>
              <div className="info">
                <strong dir="ltr" style={{ textAlign: "right" }}>{c.code}</strong>
                <span>
                  خصم {label(c)} · اتستخدم {c.used_count}{c.max_uses ? ` من ${c.max_uses}` : ""}
                  {Number(c.min_order) > 0 ? ` · لطلبات من ${c.min_order}` : ""}
                  {c.expires_at ? ` · ينتهي ${new Date(c.expires_at).toLocaleDateString("ar-EG")}` : ""}
                </span>
              </div>
              <button className="link" onClick={() => toggle(c)}>{c.is_active ? "إيقاف" : "تفعيل"}</button>
              <button className="link danger" onClick={() => remove(c)}>حذف</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
