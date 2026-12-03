import { FormEvent, useState } from "react";
import { api, errorText } from "./api";
import { Category } from "./types";

export default function Categories({ items, onChange }: { items: Category[]; onChange: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault(); setError("");
    try { await api("/categories/", { method: "POST", body: { name } }); setName(""); onChange(); }
    catch (err) { setError(errorText(err)); }
  }
  async function remove(c: Category) {
    if (confirm(`حذف التصنيف "${c.name}"؟ المنتجات اللي فيه هتفضل موجودة من غير تصنيف.`)) {
      await api(`/categories/${c.id}/`, { method: "DELETE" }); onChange();
    }
  }

  return (
    <section>
      <h2>التصنيفات</h2>
      <div className="chips">
        {items.map((c) => <button key={c.id} onClick={() => remove(c)} title="اضغط للحذف">{c.name} ✕</button>)}
        {items.length === 0 && <span className="muted">لسه مفيش تصنيفات (مثال: ملابس، إكسسوارات).</span>}
      </div>
      <form onSubmit={add} style={{ display: "flex", gap: ".6rem" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم تصنيف جديد" required style={{ margin: 0 }} />
        <button>إضافة</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
