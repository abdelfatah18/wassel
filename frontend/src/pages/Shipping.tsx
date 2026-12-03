import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { useAuth } from "../auth";
import { ALL_OTHERS, GOVERNORATES } from "../governorates";
import "../catalog.css";

type Rate = { id: number; governorate: string; fee: string };

export default function Shipping() {
  const { store } = useAuth();
  const [rates, setRates] = useState<Rate[]>([]);
  const [gov, setGov] = useState(ALL_OTHERS);
  const [fee, setFee] = useState("");
  const [error, setError] = useState("");

  const load = () => api<Rate[]>("/shipping-rates/").then(setRates);
  useEffect(() => { load(); }, []);
  const used = new Set(rates.map((r) => r.governorate));
  const free = [ALL_OTHERS, ...GOVERNORATES].filter((g) => !used.has(g));
  useEffect(() => { if (!free.includes(gov)) setGov(free[0] ?? ""); }, [rates]);

  async function add(e: FormEvent) {
    e.preventDefault(); setError("");
    try { await api("/shipping-rates/", { method: "POST", body: { governorate: gov, fee } }); setFee(""); await load(); }
    catch (err) { setError(errorText(err)); }
  }
  async function setRate(r: Rate, v: string) {
    setError("");
    try { await api(`/shipping-rates/${r.id}/`, { method: "PATCH", body: { fee: v } }); await load(); }
    catch (err) { setError(errorText(err)); }
  }
  const remove = async (r: Rate) => { await api(`/shipping-rates/${r.id}/`, { method: "DELETE" }); load(); };
  const name = (g: string) => (g === ALL_OTHERS ? "باقي المحافظات" : g);

  return (
    <div className="dash">
      <header><div><h1>الشحن</h1><p className="muted">حدد سعر التوصيل لكل محافظة. العميل هيختار محافظته والسعر يتضاف على طلبه.</p></div></header>
      <section>
        <h2>إضافة سعر</h2>
        <form onSubmit={add} className="inline" style={{ gridTemplateColumns: "2fr 1fr auto" }}>
          <label>المحافظة
            <select value={gov} onChange={(e) => setGov(e.target.value)}>
              {free.map((g) => <option key={g} value={g}>{name(g)}</option>)}
            </select>
          </label>
          <label>السعر ({store!.currency})<input type="number" min="0" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} required /></label>
          <button disabled={!gov}>إضافة</button>
        </form>
        {error && <p className="error">{error}</p>}
        <p className="muted" style={{ marginTop: ".8rem" }}>
          نصيحة: ابدأ بـ "باقي المحافظات" بسعر عام، وبعدين أضف المحافظات اللي سعرها مختلف (مثلًا القاهرة). لو مفيش أي سعر، التوصيل بيبقى مجاني ومش بنسأل العميل عن المحافظة.
        </p>
      </section>
      <section>
        <h2>أسعارك ({rates.length})</h2>
        {rates.length === 0 && <p className="muted">لسه مفيش أسعار شحن، فالتوصيل حاليًا مجاني.</p>}
        {rates.map((r) => (
          <div className="vrow" key={r.id}>
            <span>{name(r.governorate)}</span>
            <input type="number" min="0" step="0.01" defaultValue={r.fee} onBlur={(e) => e.target.value !== r.fee && Number(e.target.value) !== Number(r.fee) && setRate(r, e.target.value)} aria-label="السعر" />
            <button className="link danger" onClick={() => remove(r)}>حذف</button>
          </div>
        ))}
      </section>
    </div>
  );
}
