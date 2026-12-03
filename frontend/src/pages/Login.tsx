import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, errorText } from "../api";
import { useAuth } from "../auth";
import GoogleButton from "../GoogleButton";

export default function Login() {
  const { login, loginWithTokens } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setInfo(""); setUnverified(false);
    try { await login(username, password); }
    catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.data?.code === "email_not_verified") { setUnverified(true); setError("لازم تأكّد إيميلك الأول. افتح رسالة التأكيد اللي بعتناها لك."); }
      else setError("بيانات الدخول غلط");
    } finally { setBusy(false); }
  }

  async function resend() {
    setInfo("");
    try { await api("/auth/resend-verification/", { method: "POST", body: { identifier: username } }); setInfo("لو الحساب موجود وغير مؤكد، بعتنا رسالة جديدة (استنى دقيقة قبل ما تطلب تاني)."); }
    catch (err) { setError(errorText(err)); }
  }

  async function google(credential: string) {
    setBusy(true); setError(""); setInfo("");
    try {
      const d = await api<{ access: string; refresh: string }>("/auth/google/", { method: "POST", body: { credential } });
      await loginWithTokens(d.access, d.refresh);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return (
    <main className="auth">
      <h1>واصل</h1>
      <p className="muted">سجّل دخولك وتابع طلبات متجرك</p>
      <GoogleButton onToken={google} />
      <form onSubmit={submit}>
        <label>اسم المستخدم أو الإيميل<input value={username} onChange={(e) => setUsername(e.target.value)} required /></label>
        <label>كلمة السر<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="error">{error}</p>}
        {unverified && <button type="button" className="link" onClick={resend}>إعادة إرسال رسالة التأكيد</button>}
        {info && <p className="muted">{info}</p>}
        <button disabled={busy}>دخول</button>
      </form>
      <p className="muted">معندكش حساب؟ <Link to="/register">أنشئ حساب</Link></p>
    </main>
  );
}
