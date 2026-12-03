import { Link } from "react-router-dom";
import { BRAND, FREE_PRODUCTS, PRO_PRICE } from "../config";
import "../landing.css";
import "../dash.css";

const problems = [
  ["الطلبات ضايعة في الشات", "كل طلب بيتسجل برقم، وبتشوفه في لوحة واحدة بدل ما تدور في مئات الرسائل."],
  ["مش عارف مين دفع ومين لسه", "علّم على كل طلب 'اتحصّلت الفلوس' وشوف المبلغ اللي لسه ماوصلكش."],
  ["بتبيع آخر قطعة مرتين", "المخزون بيتخصم أوتوماتيك، والمنتج بيبان 'نفدت الكمية' لما يخلص."],
];
const steps = [
  ["أنشئ متجرك", "سجّل واكتب اسم متجرك ورقم واتساب. بياخد دقيقتين."],
  ["أضف منتجاتك", "ارفع الصور والأسعار، ومتجرك يبقى له رابط خاص."],
  ["حط الرابط في البايو", "العميل يختار ويطلب، والطلب يوصلك منظم وعلى واتساب."],
];

export default function Landing() {
  return (
    <div className="lp">
      <nav className="lp-nav">
        <strong>{BRAND}</strong>
        <span><Link to="/login">دخول</Link> &nbsp; <Link className="btn" to="/register">ابدأ مجانًا</Link></span>
      </nav>

      <section className="lp-hero">
        <h1>حوّل متابعينك لطلبات منظمة، من غير فوضى الشات</h1>
        <p>متجر جاهز برابط واحد لبائعي واتساب وإنستجرام: منتجاتك، سلة العميل، الطلبات، الكوبونات والمخزون في مكان واحد.</p>
        <Link className="btn" to="/register">أنشئ متجرك مجانًا</Link>
        <p className="sub">من غير كارت ومن غير تعقيد</p>
      </section>

      <h2>مشاكل بنحلها</h2>
      <div className="lp-grid">
        {problems.map(([t, d]) => <div className="lp-box" key={t}><h3>{t}</h3><p>{d}</p></div>)}
      </div>

      <h2>تبدأ إزاي؟</h2>
      <div className="lp-grid">
        {steps.map(([t, d], i) => <div className="lp-box" key={t}><span className="n">{i + 1}</span><h3>{t}</h3><p>{d}</p></div>)}
      </div>

      <h2>الأسعار</h2>
      <div className="plans">
        <div className="plan">
          <h3>مجانية</h3><div className="price">0</div>
          <ul><li>حتى {FREE_PRODUCTS} منتجات</li><li>طلبات بلا حد</li><li>كوبونات خصم</li></ul>
        </div>
        <div className="plan pro">
          <h3>احترافية</h3><div className="price">{PRO_PRICE} <small>جنيه / شهر</small></div>
          <ul><li>منتجات بلا حد</li><li>طلبات بلا حد</li><li>لوحة مبيعات كاملة</li></ul>
        </div>
      </div>

      <section className="lp-cta">
        <h2>جاهز تبدأ تبيع بشكل منظم؟</h2>
        <Link className="btn" to="/register">أنشئ متجرك دلوقتي</Link>
      </section>
      <footer>© {BRAND} · <Link to="/terms">شروط الاستخدام</Link> · <Link to="/privacy">سياسة الخصوصية</Link></footer>
    </div>
  );
}
