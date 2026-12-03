import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, errorText } from "../api";

// الصفحة اللي بيفتحها رابط رسالة التأكيد. التأكيد بيتم بطلب POST من الصفحة، عشان برامج فحص الروابط مافعّلش الحساب لوحدها.
export default function VerifyEmail() {
  const [sp] = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const token = sp.get("token");
    if (!token) { setState("error"); setMsg("الرابط ناقص."); return; }
    api("/auth/verify-email/", { method: "POST", body: { token } })
      .then(() => setState("ok"))
      .catch((e) => { setState("error"); setMsg(errorText(e)); });
  }, []);

  return (
    <main className="auth">
      {state === "loading" && <p>جاري تأكيد إيميلك...</p>}
      {state === "ok" && (<><h1>اتأكد الإيميل ✓</h1><p>حسابك اتفعّل. تقدر تسجّل دخول دلوقتي.</p><p><Link className="btn" to="/login">تسجيل الدخول</Link></p></>)}
      {state === "error" && (<><h1>مقدرناش نأكد الإيميل</h1><p className="error">{msg}</p><p><Link to="/login">روح لصفحة الدخول</Link> واطلب رسالة جديدة.</p></>)}
    </main>
  );
}
