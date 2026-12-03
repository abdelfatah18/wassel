import { FormEvent, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { useAuth } from "../auth";
import Categories from "../Categories";
import ProductExtras from "../ProductExtras";
import { storeUrl } from "../host";
import { Category, Product } from "../types";
import "../catalog.css";

const empty = { name: "", description: "", price: "", stock: "0", category: "" };

export default function Products() {
  const { store, logout } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [f, setF] = useState(empty);
  const [image, setImage] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<Product[]>("/products/").then(setItems).catch(() => setError("مقدرناش نجيب المنتجات"));
  const loadCats = () => api<Category[]>("/categories/").then(setCats);
  const reload = () => { load(); loadCats(); };
  useEffect(() => { reload(); }, []);

  const editing = items.find((p) => p.id === editingId) ?? null; // دايمًا النسخة الأحدث
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  function startEdit(p: Product) {
    setEditingId(p.id);
    setF({ name: p.name, description: p.description, price: p.price, stock: String(p.stock), category: String(p.category ?? "") });
    setImage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function reset(form?: HTMLFormElement) { setEditingId(null); setF(empty); setImage(null); form?.reset(); }

  async function save(e: FormEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    setBusy(true); setError("");
    const body = new FormData();
    Object.entries(f).forEach(([k, v]) => body.append(k, v));
    if (image) body.append("image", image);
    try {
      if (editing) await api(`/products/${editing.id}/`, { method: "PATCH", body });
      else await api("/products/", { method: "POST", body });
      reset(form);
      await load();
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  const toggle = async (p: Product) => { await api(`/products/${p.id}/`, { method: "PATCH", body: { is_active: !p.is_active } }); load(); };
  const remove = async (p: Product) => { if (confirm(`حذف "${p.name}"؟`)) { await api(`/products/${p.id}/`, { method: "DELETE" }); if (editingId === p.id) reset(); load(); } };
  const catName = (id: number | null) => cats.find((c) => c.id === id)?.name;
  const hasVariants = (p: Product) => p.variants.length > 0;

  return (
    <div className="dash">
      <header>
        <div>
          <h1>{store!.name}</h1>
          <p className="muted">
            رابط متجرك: <a href={storeUrl(store!.slug)} target="_blank" dir="ltr">{storeUrl(store!.slug)}</a>
          </p>
        </div>
        <button className="link" onClick={logout}>خروج</button>
      </header>

      <Categories items={cats} onChange={reload} />

      <section>
        <h2>{editing ? `تعديل: ${editing.name}` : "إضافة منتج"}</h2>
        <form onSubmit={save} className="grid">
          <label>اسم المنتج<input value={f.name} onChange={set("name")} required /></label>
          <label>السعر ({store!.currency})<input type="number" step="0.01" min="0" value={f.price} onChange={set("price")} required /></label>
          <label>الكمية المتاحة{editing && hasVariants(editing) ? " (متجاهلة، الكمية من الاختيارات)" : ""}
            <input type="number" min="0" value={f.stock} onChange={set("stock")} required />
          </label>
          <label>التصنيف
            <select value={f.category} onChange={set("category")}>
              <option value="">بدون تصنيف</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>{editing ? "الصورة الرئيسية الجديدة (اختياري)" : "الصورة الرئيسية"}<input type="file" accept="image/*" onChange={(e) => setImage(e.target.files?.[0] ?? null)} /></label>
          <label className="wide">الوصف<textarea rows={2} value={f.description} onChange={set("description")} /></label>
          {error && <p className="error wide">{error}</p>}
          <div>
            <button disabled={busy}>{editing ? "حفظ التعديل" : "حفظ المنتج"}</button>
            {editing && <button type="button" className="link" onClick={(e) => reset((e.target as HTMLElement).closest("form")!)}>إلغاء</button>}
          </div>
        </form>
        {editing ? <ProductExtras product={editing} onChange={load} /> : <p className="muted" style={{ marginTop: ".8rem" }}>احفظ المنتج الأول، وبعدين اضغط "تعديل" عشان تضيف صور إضافية واختيارات (مقاس/لون).</p>}
      </section>

      <section>
        <h2>منتجاتك ({items.length})</h2>
        {items.length === 0 && <p className="muted">لسه مفيش منتجات. أضف أول منتج من الفورم اللي فوق.</p>}
        <ul className="list">
          {items.map((p) => (
            <li key={p.id} className={p.is_active ? "" : "off"}>
              {p.image ? <img src={p.image} alt="" /> : <div className="ph" />}
              <div className="info">
                <strong>{p.name}</strong>
                <span>
                  {p.price} {store!.currency} · متاح {p.total_stock}
                  {catName(p.category) ? ` · ${catName(p.category)}` : ""}
                  {hasVariants(p) ? ` · ${p.variants.length} اختيارات` : ""}
                  {p.images.length ? ` · ${p.images.length + 1} صور` : ""}
                </span>
              </div>
              <button className="link" onClick={() => startEdit(p)}>تعديل</button>
              <button className="link" onClick={() => toggle(p)}>{p.is_active ? "إخفاء" : "إظهار"}</button>
              <button className="link danger" onClick={() => remove(p)}>حذف</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
