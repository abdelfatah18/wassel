import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import "../protect.css";

type Blocked = { id: number; phone: string; reason: string; created_at: string };

export default function Protection() {
  const [items, setItems] = useState<Blocked[]>([]);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const load = () => api<Blocked[]>("/blocked-phones/").then(setItems);
  useEffect(() => { load(); }, []);

  async function add(e: FormEvent) {
    e.preventDefault(); setError("");
    try { await api("/blocked-phones/", { method: "POST", body: { phone, reason } }); setPhone(""); setReason(""); await load(); }
    catch (err) { setError(errorText(err)); }
  }
  const remove = async (b: Blocked) => { if (confirm(`إلغاء حظر ${b.phone}؟`)) { await api(`/blocked-phones/${b.id}/`, { method: "DELETE" }); load(); } };

  return (
    <div className="dash">
      <header><div><h1>الحماية</h1><p className="muted">قلّل الطلبات الوهمية والمرتجعات اللي بتخسّرك فلوس الشحن.</p></div></header>

      <section>
        <h2>إزاي واصل بيحميك</h2>
        <ul>
          <li>أي رقم محظور مش هيقدر يسجل طلب في متجرك.</li>
          <li>لو نفس الرقم سجل طلب جديد وعنده طلب "جديد" من أقل من 10 دقايق، الطلب التاني بيترفض (بيمنع التكرار بالغلط والرشق).</li>
          <li>في شاشة الطلبات بتشوف تاريخ كل عميل عندك: كام طلب اتسلم وكام رجع وكام اتلغى، وتنبيه لو نسبة الرفض عالية.</li>
          <li>اطلب تأكيد العميل قبل الشحن، والطلب اللي ماتأكدش ماتشحنوش على طول.</li>
        </ul>
        <p className="muted">التاريخ بيتحسب من طلباتك أنت بس ومش بيتشارك مع متاجر تانية. والبيانات محفوظة بس لحماية متجرك.</p>
      </section>

      <section>
        <h2>حظر رقم</h2>
        <form onSubmit={add} className="inline" style={{ gridTemplateColumns: "1fr 1fr auto" }}>
          <label>رقم الموبايل<input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01012345678" required /></label>
          <label>السبب (اختياري)<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <button>حظر</button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>

      <section>
        <h2>الأرقام المحظورة ({items.length})</h2>
        {items.length === 0 && <p className="muted">مفيش أرقام محظورة.</p>}
        <ul className="list">
          {items.map((b) => (
            <li key={b.id}>
              <div className="info"><strong dir="ltr" style={{ textAlign: "right" }}>{b.phone}</strong><span>{b.reason || "من غير سبب"} · {new Date(b.created_at).toLocaleDateString("ar-EG")}</span></div>
              <button className="link danger" onClick={() => remove(b)}>إلغاء الحظر</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
