import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { FREE_PRODUCTS, PRO_PRICE } from "../config";
import "../dash.css";

type PlanInfo = { plan: "free" | "pro"; expires_at: string | null; product_limit: number | null; products: number; upgrade_whatsapp: string; username: string };

export default function Plan() {
  const { store } = useAuth();
  const [p, setP] = useState<PlanInfo | null>(null);
  useEffect(() => { api<PlanInfo>("/plan/").then(setP); }, []);
  if (!p) return <p className="center">جاري التحميل...</p>;

  const pct = p.product_limit ? Math.min(100, (p.products / p.product_limit) * 100) : 0;
  const msg = `عايز أرقّي متجري (${store!.slug}) للباقة الاحترافية. اسم المستخدم: ${p.username}`;
  const link = `https://wa.me/${p.upgrade_whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`;

  return (
    <div className="dash">
      <header><div><h1>باقتك</h1><p className="muted">{p.plan === "pro" ? "الباقة الاحترافية" : "الباقة المجانية"}</p></div></header>

      {p.plan === "free" ? (
        <section>
          <h2>استخدام المنتجات: {p.products} من {p.product_limit}</h2>
          <div className="meter"><i style={{ width: `${pct}%` }} /></div>
          <div className="plans">
            <div className="plan"><h3>مجانية (باقتك الحالية)</h3><div className="price">0</div><ul><li>حتى {FREE_PRODUCTS} منتجات</li><li>طلبات وكوبونات بلا حد</li></ul></div>
            <div className="plan pro">
              <h3>احترافية</h3><div className="price">{PRO_PRICE} <small>جنيه / شهر</small></div>
              <ul><li>منتجات بلا حد</li><li>كل مميزات المجانية</li></ul>
              {p.upgrade_whatsapp
                ? <a href={link} target="_blank" rel="noreferrer"><button>اطلب الترقية على واتساب</button></a>
                : <p className="muted">تواصل معنا للترقية.</p>}
            </div>
          </div>
        </section>
      ) : (
        <section>
          <h2>باقتك احترافية ✓</h2>
          <p className="muted">منتجات بلا حد. {p.expires_at ? `تنتهي في ${new Date(p.expires_at).toLocaleDateString("ar-EG")}` : "من غير تاريخ انتهاء"}.</p>
        </section>
      )}
    </div>
  );
}
