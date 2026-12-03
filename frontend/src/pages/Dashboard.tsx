import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import "../dash.css";

type Block = { revenue: string; orders: number };
type Stats = {
  today: Block; week: Block; month: Block; new_orders: number; uncollected: string;
  series: { day: string; revenue: number; orders: number }[];
  top: { name: string; qty: number; revenue: string }[];
  quality: { total: number; delivered: number; returned: number; cancelled: number; confirmed: number; return_rate: number | null; confirm_rate: number | null };
  low_stock: { name: string; stock: number }[];
  carrier_pending: { count: number; amount: string };
};

export default function Dashboard() {
  const { store } = useAuth();
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Stats>("/stats/").then(setS).catch(() => setError("مقدرناش نجيب الأرقام")); }, []);

  if (error) return <p className="error center">{error}</p>;
  if (!s) return <p className="center">جاري التحميل...</p>;

  const cur = store!.currency;
  const n = (v: string | number) => Number(v).toLocaleString("ar-EG");
  const max = Math.max(...s.series.map((d) => d.revenue), 1);

  return (
    <div className="dash">
      <header><div><h1>لوحة التحكم</h1><p className="muted">مبيعات متجرك (الطلبات الملغية مش محسوبة)</p></div></header>

      <div className="cards">
        <div className="card hl"><small>طلبات جديدة</small><strong>{n(s.new_orders)}</strong><span><Link to="/orders">افتح الطلبات</Link></span></div>
        <div className="card"><small>النهاردة</small><strong>{n(s.today.revenue)} {cur}</strong><span>{n(s.today.orders)} طلب</span></div>
        <div className="card"><small>آخر 7 أيام</small><strong>{n(s.week.revenue)} {cur}</strong><span>{n(s.week.orders)} طلب</span></div>
        <div className="card"><small>آخر 30 يوم</small><strong>{n(s.month.revenue)} {cur}</strong><span>{n(s.month.orders)} طلب</span></div>
        <div className="card hl"><small>فلوس عند شركة الشحن</small><strong>{n(s.carrier_pending.amount)} {cur}</strong><span>{n(s.carrier_pending.count)} شحنة اتسلمت وفلوسها لسه ماوصلتش</span></div>
        <div className="card"><small>فلوس لسه ماتحصّلتش</small><strong>{n(s.uncollected)} {cur}</strong><span>طلبات معلّم عليها "مش مدفوعة"</span></div>
      </div>

      <section>
        <h2>مبيعات آخر 14 يوم</h2>
        <div className="bars" role="img" aria-label="رسم بياني للمبيعات">
          {s.series.map((d) => (
            <div key={d.day} style={{ height: `${(d.revenue / max) * 100}%` }} data-tip={`${d.day}: ${n(d.revenue)} ${cur}`} />
          ))}
        </div>
        <div className="bar-axis"><span>{s.series[0].day}</span><span>{s.series[13].day}</span></div>
      </section>

      <section>
        <h2>جودة الطلبات (آخر 30 يوم)</h2>
        {s.quality.total === 0 ? <p className="muted">لسه مفيش طلبات في آخر 30 يوم.</p> : (
          <div className="cards" style={{ marginBottom: 0 }}>
            <div className="card"><small>نسبة التأكيد</small><strong>{s.quality.confirm_rate ?? 0}%</strong><span>{n(s.quality.confirmed)} من {n(s.quality.total)} طلب أكّدوا</span></div>
            <div className={`card${(s.quality.return_rate ?? 0) >= 20 ? " hl" : ""}`}><small>نسبة المرتجعات</small><strong>{s.quality.return_rate === null ? "-" : `${s.quality.return_rate}%`}</strong><span>رجع {n(s.quality.returned)} من {n(s.quality.delivered + s.quality.returned)} اتحسم</span></div>
            <div className="card"><small>اتسلم</small><strong>{n(s.quality.delivered)}</strong><span>اتلغى {n(s.quality.cancelled)}</span></div>
          </div>
        )}
        <p className="muted" style={{ marginTop: ".8rem" }}>عشان تقلل المرتجعات: اطلب تأكيد العميل قبل الشحن من شاشة الطلبات، وحظر الأرقام اللي بترفض كتير.</p>
      </section>

      {s.low_stock.length > 0 && (
        <section>
          <h2>مخزون قليل</h2>
          <ul className="list">
            {s.low_stock.map((x) => <li key={x.name}><div className="info"><strong>{x.name}</strong><span>{x.stock === 0 ? "نفد" : `باقي ${n(x.stock)}`}</span></div></li>)}
          </ul>
          <p className="muted"><Link to="/products">عدّل الكميات من المنتجات</Link></p>
        </section>
      )}

      <section>
        <h2>الأكتر مبيعًا</h2>
        {s.top.length === 0 ? <p className="muted">لسه مفيش مبيعات.</p> : (
          <ul className="list">
            {s.top.map((t) => (
              <li key={t.name}><div className="info"><strong>{t.name}</strong><span>اتباع {n(t.qty)} قطعة</span></div><strong>{n(t.revenue)} {cur}</strong></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
