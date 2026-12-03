import { waLink } from "../orders";
import { FormEvent, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, errorText } from "../api";
import "../store.css";
import "../ship.css";

type Track = {
  id: number; status: string; is_confirmed: boolean; governorate: string;
  subtotal: string; discount: string; shipping_fee: string; total: string; created_at: string;
  items: { name: string; qty: number }[]; shipment: { carrier: string; tracking_number: string } | null; store_name: string; store_whatsapp: string; currency: string;
};
const STEPS = [["new", "جديد"], ["preparing", "بيتجهز"], ["shipped", "اتشحن"], ["delivered", "اتسلم"]];

export default function TrackOrder() {
  const { slug = "" } = useParams();
  const [sp] = useSearchParams();
  const [id, setId] = useState(sp.get("order") ?? "");
  const [phone, setPhone] = useState(sp.get("phone") ?? "");
  const [t, setT] = useState<Track | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function lookup(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true); setError("");
    try { setT(await api<Track>(`/public/${slug}/track/`, { method: "POST", body: { id, phone } })); }
    catch (err) { setT(null); setError(errorText(err)); }
    finally { setBusy(false); }
  }
  // لو جاي من الرابط اللي في رسالة واتساب، بنعرض الطلب علطول
  useEffect(() => { if (sp.get("order") && sp.get("phone")) lookup(); }, []);

  async function act(action: "confirm" | "cancel") {
    if (action === "cancel" && !confirm("متأكد إنك عايز تلغي الطلب؟")) return;
    setError("");
    try { setT(await api<Track>(`/public/${slug}/orders/${t!.id}/action/`, { method: "POST", body: { phone, action } })); }
    catch (err) { setError(errorText(err)); }
  }

  const stepIdx = t ? STEPS.findIndex(([k]) => k === t.status) : -1;

  return (
    <main className="track">
      <h1>تتبع طلبك</h1>
      <form onSubmit={lookup}>
        <label>رقم الطلب<input dir="ltr" inputMode="numeric" value={id} onChange={(e) => setId(e.target.value)} required /></label>
        <label>رقم الموبايل اللي طلبت بيه<input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} required /></label>
        <button disabled={busy}>{busy ? "جاري البحث..." : "عرض الطلب"}</button>
      </form>
      {error && <p className="error">{error}</p>}

      {t && (
        <>
          <div className="tbox">
            <strong>طلب #{t.id} من {t.store_name}</strong>
            <p className="muted">{new Date(t.created_at).toLocaleString("ar-EG")}</p>
            {t.status === "cancelled" ? <p className="error">الطلب ده اتلغى.</p> : t.status === "returned" ? <p className="error">الطلب رجع للمتجر. كلّم المتجر لو محتاج تعيد الطلب.</p> : (
              <ol className="steps">
                {STEPS.map(([k, label], i) => <li key={k} className={i <= stepIdx ? "done" : ""}>{label}</li>)}
              </ol>
            )}
            {t.status === "new" && (
              t.is_confirmed
                ? <span className="badge ok">أكدت الطلب ✓</span>
                : <><span className="badge wait">محتاج تأكيدك</span>
                    <div className="actions" style={{ marginTop: ".8rem" }}>
                      <button onClick={() => act("confirm")}>أؤكد طلبي</button>
                      <button className="danger-btn" onClick={() => act("cancel")}>إلغاء الطلب</button>
                    </div></>
            )}
          </div>

          {t.shipment?.tracking_number && <p className="muted">رقم الشحنة ({t.shipment.carrier}): <strong dir="ltr">{t.shipment.tracking_number}</strong></p>}
          <div className="tbox">
            {t.items.map((it, i) => <div className="row" key={i}><span>{it.name} × {it.qty}</span></div>)}
            <div className="row"><span>المنتجات</span><span>{t.subtotal} {t.currency}</span></div>
            {Number(t.discount) > 0 && <div className="row"><span>الخصم</span><span>-{t.discount} {t.currency}</span></div>}
            {Number(t.shipping_fee) > 0 && <div className="row"><span>الشحن ({t.governorate})</span><span>{t.shipping_fee} {t.currency}</span></div>}
            <div className="row t"><span>المطلوب عند الاستلام</span><span>{t.total} {t.currency}</span></div>
          </div>
          <p><a href={waLink(t.store_whatsapp)} target="_blank" rel="noreferrer">كلّم المتجر على واتساب</a> · <Link to={`/store/${slug}`}>رجوع للمتجر</Link></p>
        </>
      )}
    </main>
  );
}
