import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import "../ship.css";

type Order = {
  id: number; customer_name: string; phone: string; address: string; governorate: string; is_paid: boolean;
  total: string; shipping_fee: string; created_at: string; items: { name: string; qty: number }[];
};

export default function PrintOrder() {
  const { id } = useParams();
  const { store } = useAuth();
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Order>(`/orders/${id}/`).then(setO).catch(() => setError("الطلب مش موجود")); }, [id]);

  if (error) return <p className="error center">{error}</p>;
  if (!o) return <p className="center">جاري التحميل...</p>;
  const cur = store!.currency;

  return (
    <div className="dash">
      <p className="noprint"><button onClick={() => window.print()}>طباعة</button> <span className="muted">اطبع وألصق على الشحنة</span></p>
      <div className="waybill">
        <h2>{store!.name} · طلب #{o.id}</h2>
        <div className="row"><span>العميل</span><strong>{o.customer_name}</strong></div>
        <div className="row"><span>الموبايل</span><strong dir="ltr">{o.phone}</strong></div>
        <div className="row"><span>المحافظة</span><strong>{o.governorate || "-"}</strong></div>
        <div className="row"><span>العنوان</span><strong>{o.address}</strong></div>
        <div style={{ margin: ".6rem 0" }}>
          {o.items.map((it, i) => <div key={i}>• {it.name} × {it.qty}</div>)}
        </div>
        <p className="cod">{o.is_paid ? "مدفوع، ماتحصّلش حاجة" : `المطلوب تحصيله: ${o.total} ${cur}`}</p>
      </div>
    </div>
  );
}
