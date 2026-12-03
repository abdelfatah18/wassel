import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";
import { useAuth } from "../auth";
import { trackLink, waLink } from "../orders";
import "../ship.css";
import "../protect.css";
import "../catalog.css";

type Item = { name: string; price: string; qty: number };
type Ship = { id: number; carrier: string; carrier_name: string; tracking_number: string; status: string; state_code: number | null; exception_reason: string; settled: boolean };
type Cust = { orders: number; delivered: number; cancelled: number; returned: number; blocked: boolean };
type Order = { shipment: Ship | null; customer: Cust | null; id: number; customer_name: string; phone: string; address: string; governorate: string; shipping_fee: string; is_confirmed: boolean; status: string; is_paid: boolean; subtotal: string; discount: string; coupon_code: string; total: string; created_at: string; items: Item[] };

const STATUS: Record<string, string> = { new: "جديد", preparing: "بيتجهز", shipped: "اتشحن", delivered: "اتسلم", cancelled: "ملغي", returned: "مرتجع" };

export default function Orders() {
  const { store } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [shipFor, setShipFor] = useState<number | null>(null);
  const [sf, setSf] = useState({ carrier: "manual", name: "", tracking: "" });
  const [shipBusy, setShipBusy] = useState(false);

  const load = () => api<Order[]>("/orders/").then(setOrders).catch(() => setError("مقدرناش نجيب الطلبات")).finally(() => setLoading(false));
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []); // تحديث تلقائي كل 30 ثانية

  async function patch(o: Order, body: object) {
    setError("");
    try { await api(`/orders/${o.id}/`, { method: "PATCH", body }); await load(); }
    catch (e) { setError(errorText(e)); }
  }

  // رسالة جاهزة للعميل فيها رابط يأكد منه الطلب بنفسه
  const askConfirm = (o: Order) => {
    const text = `أهلًا ${o.customer_name}، طلبك #${o.id} من ${store!.name} بإجمالي ${o.total} ${cur}.\nمن فضلك أكّد طلبك من الرابط ده:\n${trackLink(store!.slug, o.id, o.phone)}`;
    return waLink(o.phone, text);
  };
  const fresh = orders.filter((o) => o.status === "new").length;
  const cur = store!.currency;
  useEffect(() => { document.title = fresh > 0 ? `(${fresh}) طلبات جديدة` : "الطلبات"; }, [fresh]);
  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  async function ship(o: Order) {
    setShipBusy(true); setError("");
    try {
      await api(`/orders/${o.id}/ship/`, { method: "POST", body: { carrier: sf.carrier, carrier_name: sf.name, tracking_number: sf.tracking } });
      setShipFor(null); setSf({ carrier: "manual", name: "", tracking: "" }); await load();
    } catch (e) { setError(errorText(e)); }
    finally { setShipBusy(false); }
  }
  const settle = async (sh: Ship, settled: boolean) => {
    try { await api(`/shipments/${sh.id}/`, { method: "PATCH", body: { settled } }); await load(); }
    catch (e) { setError(errorText(e)); }
  };

  async function block(o: Order) {
    if (!confirm(`حظر رقم ${o.phone}؟ مش هيقدر يطلب من متجرك تاني.`)) return;
    setError("");
    try { await api("/blocked-phones/", { method: "POST", body: { phone: o.phone, reason: `طلب #${o.id}` } }); await load(); }
    catch (e) { setError(errorText(e)); }
  }

  // تاريخ العميل عند متجرك بس (آخر الطلبات اللي اتسجلت بعد التحديث ده)
  function history(c: Cust | null) {
    if (!c) return null;
    if (c.blocked) return <span className="badge bad">رقم محظور</span>;
    if (c.orders <= 1) return <span className="badge">عميل جديد</span>;
    const bad = c.returned + c.cancelled;
    return <span className={bad >= 2 && bad * 2 >= c.orders ? "badge bad" : "badge ok"}>
      {c.orders} طلبات: اتسلم {c.delivered} · رجع {c.returned} · اتلغى {c.cancelled}{bad >= 2 && bad * 2 >= c.orders ? " ⚠ انتبه" : ""}
    </span>;
  }

  return (
    <div className="dash">
      <header>
        <div>
          <h1>الطلبات</h1>
          <p className="muted">{fresh > 0 ? `عندك ${fresh} طلب جديد` : "مفيش طلبات جديدة"}</p>
        </div>
      </header>
      {orders.length > 0 && (
        <div className="chips">
          {[["all", "الكل"], ...Object.entries(STATUS)].map(([k, v]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{v}</button>)}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">جاري التحميل...</p>}
      {!loading && orders.length === 0 && <p className="muted">لسه مفيش طلبات. شارك رابط متجرك مع عملائك وهتظهر هنا.</p>}

      {shown.map((o) => (
        <article key={o.id} className={`ord ${o.status}`}>
          <div className="ord-top">
            <strong>طلب #{o.id} · {o.customer_name}</strong>
            <select value={o.status} onChange={(e) => patch(o, { status: e.target.value })} disabled={o.status === "cancelled" || o.status === "returned"} aria-label="حالة الطلب">
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <p className="ord-meta">{new Date(o.created_at).toLocaleString("ar-EG")} · {o.governorate ? `${o.governorate} · ` : ""}{o.address}</p>
          <p style={{ margin: ".3rem 0" }}>{history(o.customer)}</p>
          {o.shipment ? (
            <p className="ord-meta">
              شحنة {o.shipment.carrier === "bosta" ? "Bosta" : o.shipment.carrier_name || "يدوي"} · تتبع: <strong dir="ltr">{o.shipment.tracking_number || "—"}</strong>
              {o.shipment.state_code !== null && ` · حالة Bosta: ${o.shipment.state_code}`}
              {o.shipment.exception_reason && ` · ${o.shipment.exception_reason}`}
              {o.shipment.status === "delivered" && (
                <label style={{ display: "inline-flex", gap: ".4rem", alignItems: "center", marginInlineStart: "1rem" }}>
                  <input type="checkbox" style={{ width: "auto", margin: 0 }} checked={o.shipment.settled} onChange={(e) => settle(o.shipment!, e.target.checked)} />
                  فلوس الشحنة وصلتني
                </label>
              )}
            </p>
          ) : ["new", "preparing", "shipped"].includes(o.status) && (
            <p style={{ margin: ".3rem 0" }}><button className="link" onClick={() => setShipFor(shipFor === o.id ? null : o.id)}>اشحن الطلب</button></p>
          )}
          {shipFor === o.id && (
            <div className="tbox">
              <label>طريقة الشحن
                <select value={sf.carrier} onChange={(e) => setSf({ ...sf, carrier: e.target.value })}>
                  <option value="manual">يدوي (عندي رقم تتبع)</option>
                  <option value="bosta">Bosta (تجريبي)</option>
                </select>
              </label>
              {sf.carrier === "manual" ? (
                <>
                  <label>اسم الشركة (اختياري)<input value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} /></label>
                  <label>رقم التتبع<input dir="ltr" value={sf.tracking} onChange={(e) => setSf({ ...sf, tracking: e.target.value })} /></label>
                </>
              ) : <p className="muted">هنبعت الطلب لـ Bosta بالعنوان والمبلغ المطلوب تحصيله. لازم تكون ربطت حسابك وحددت كود مدينة المحافظة في صفحة "شركة الشحن".</p>}
              <button onClick={() => ship(o)} disabled={shipBusy}>{shipBusy ? "جاري الشحن..." : "تأكيد الشحن"}</button>
            </div>
          )}
          <ul>{o.items.map((it, i) => <li key={i}>{it.name} × {it.qty}</li>)}</ul>
          {Number(o.shipping_fee) > 0 && <p className="ord-meta">شحن: {o.shipping_fee} {cur}</p>}
          {Number(o.discount) > 0 && <p className="ord-meta">خصم {o.coupon_code}: -{o.discount} {cur} (من {o.subtotal})</p>}
          <div className="ord-foot">
            <div>
              <strong>{o.total} {cur}</strong> <span className="ord-meta">· كاش عند الاستلام</span>
              <label style={{ display: "inline-flex", gap: ".4rem", alignItems: "center", marginInlineStart: "1rem" }}>
                <input type="checkbox" style={{ width: "auto", margin: 0 }} checked={o.is_paid} onChange={(e) => patch(o, { is_paid: e.target.checked })} />
                اتحصّلت الفلوس
              </label>
            </div>
            <div style={{ display: "flex", gap: ".8rem", alignItems: "center", flexWrap: "wrap" }}>
              {o.status === "new" && (o.is_confirmed
                ? <span className="badge ok">العميل أكد ✓</span>
                : <a href={askConfirm(o)} target="_blank" rel="noreferrer">اطلب تأكيد العميل</a>)}
              <Link to={`/orders/${o.id}/print`}>طباعة</Link>
              <a href={waLink(o.phone)} target="_blank" rel="noreferrer">واتساب العميل</a>
              {!o.customer?.blocked && <button className="link danger" onClick={() => block(o)}>حظر الرقم</button>}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
