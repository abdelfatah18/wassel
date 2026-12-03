import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";
import { useAuth } from "../auth";
import GoogleButton from "../GoogleButton";

export default function Register() {
  const { register, loginWithTokens } = useAuth();
  const [f, setF] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await register(f.username, f.email, f.password); setSentTo(f.email); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function resend() {
    setInfo("");
    try { await api("/auth/resend-verification/", { method: "POST", body: { identifier: f.username } }); setInfo("بعتنا رسالة جديدة (استنى دقيقة قبل ما تطلب تاني)."); }
    catch (err) { setError(errorText(err)); }
  }

  async function google(credential: string) {
    setBusy(true); setError("");
    try {
      const d = await api<{ access: string; refresh: string }>("/auth/google/", { method: "POST", body: { credential } });
      await loginWithTokens(d.access, d.refresh);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  if (sentTo)
    return (
      <main className="auth">
        <h1>افتح إيميلك ✉️</h1>
        <p>بعتنا رسالة تأكيد على <strong dir="ltr">{sentTo}</strong>. اضغط الرابط اللي فيها عشان تفعّل حسابك (صالح 48 ساعة).</p>
        <p className="muted">مالقتهاش؟ شوف الـ Spam. {/localhost|127\.0\.0\.1/.test(window.location.origin) && "وأثناء التطوير الرسالة بتظهر في الـ terminal بتاع السيرفر."}</p>
        {error && <p className="error">{error}</p>}
        {info && <p className="muted">{info}</p>}
        <button type="button" className="link" onClick={resend}>إعادة إرسال الرسالة</button>
        <p className="muted"><Link to="/login">رجوع لصفحة الدخول</Link></p>
      </main>
    );

  return (
    <main className="auth">
      <h1>ابدأ البيع أونلاين</h1>
      <p className="muted">حساب مجاني، ومتجرك يبقى جاهز في دقائق</p>
      <GoogleButton onToken={google} text="signup_with" />
      <form onSubmit={submit}>
        <label>اسم المستخدم<input value={f.username} onChange={set("username")} required /></label>
        <label>الإيميل (هنبعتلك رسالة تأكيد)<input type="email" value={f.email} onChange={set("email")} required /></label>
        <label>كلمة السر (8 أحرف على الأقل)<input type="password" minLength={8} value={f.password} onChange={set("password")} required /></label>
        {error && <p className="error">{error}</p>}
        <p className="muted" style={{ margin: 0 }}>بالتسجيل أنت بتوافق على <Link to="/terms">شروط الاستخدام</Link> و<Link to="/privacy">سياسة الخصوصية</Link>.</p>
        <button disabled={busy}>إنشاء الحساب</button>
      </form>
      <p className="muted">عندك حساب؟ <Link to="/login">سجّل دخول</Link></p>
    </main>
  );
}
