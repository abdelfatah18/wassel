import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import { Store, useAuth } from "../auth";

export default function CreateStore() {
  const { setStore, logout } = useAuth();
  const [f, setF] = useState({ name: "", slug: "", whatsapp: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try { setStore(await api<Store>("/store/create/", { method: "POST", body: f })); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return (
    <main className="auth">
      <h1>سمّي متجرك</h1>
      <p className="muted">الاسم والرابط ده اللي هيشوفه عملاءك</p>
      <form onSubmit={submit}>
        <label>اسم المتجر<input value={f.name} onChange={set("name")} required /></label>
        <label>رابط المتجر (حروف إنجليزي صغيرة وأرقام وشرطة، من 3 لـ 40 حرف)
          <input dir="ltr" pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} placeholder="my-shop" required />
        </label>
        <label>رقم واتساب (بكود الدولة)
          <input dir="ltr" value={f.whatsapp} onChange={set("whatsapp")} placeholder="201012345678" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>إنشاء المتجر</button>
      </form>
      <button className="link" onClick={logout}>خروج</button>
    </main>
  );
}
