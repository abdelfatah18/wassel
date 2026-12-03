import { FormEvent, useState } from "react";
import { api, errorText } from "./api";
import { Product } from "./types";

export default function ProductExtras({ product, onChange }: { product: Product; onChange: () => void }) {
  const [error, setError] = useState("");
  const [v, setV] = useState({ label: "", stock: "0", price: "" });

  async function upload(files: FileList | null) {
    if (!files) return;
    setError("");
    try {
      for (const file of Array.from(files)) {
        const body = new FormData();
        body.append("product", String(product.id));
        body.append("image", file);
        await api("/product-images/", { method: "POST", body });
      }
      onChange();
    } catch (err) { setError(errorText(err)); }
  }
  const delImage = async (id: number) => { await api(`/product-images/${id}/`, { method: "DELETE" }); onChange(); };

  async function addVariant(e: FormEvent) {
    e.preventDefault(); setError("");
    try {
      await api("/variants/", { method: "POST", body: { product: product.id, label: v.label, stock: Number(v.stock), price_override: v.price || null } });
      setV({ label: "", stock: "0", price: "" }); onChange();
    } catch (err) { setError(errorText(err)); }
  }
  const setStock = async (id: number, stock: string) => {
    try { await api(`/variants/${id}/`, { method: "PATCH", body: { stock: Number(stock) } }); onChange(); }
    catch (err) { setError(errorText(err)); }
  };
  const delVariant = async (id: number) => { await api(`/variants/${id}/`, { method: "DELETE" }); onChange(); };

  return (
    <div className="extras">
      <h3>صور إضافية</h3>
      <div className="imgrow">
        {product.images.map((i) => (
          <div className="it" key={i.id}><img src={i.image} alt="" /><button onClick={() => delImage(i.id)} aria-label="حذف الصورة">×</button></div>
        ))}
      </div>
      <input type="file" accept="image/*" multiple onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />

      <h3 style={{ marginTop: "1.2rem" }}>الاختيارات (مقاس / لون)</h3>
      <p className="muted">لو أضفت اختيارات، الكمية بتتحسب من الاختيارات والعميل لازم يختار واحد. اكتب كل تركيبة لوحدها، مثال: "L - أسود".</p>
      {product.variants.map((x) => (
        <div className="vrow" key={x.id}>
          <span>{x.label}{x.price_override ? ` · ${x.price_override}` : ""}</span>
          <input type="number" min="0" defaultValue={x.stock} onBlur={(e) => Number(e.target.value) !== x.stock && setStock(x.id, e.target.value)} aria-label="الكمية" />
          <button className="link danger" onClick={() => delVariant(x.id)}>حذف</button>
        </div>
      ))}
      <form className="inline" onSubmit={addVariant} style={{ marginTop: ".8rem" }}>
        <label>الاسم<input value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} required /></label>
        <label>الكمية<input type="number" min="0" value={v.stock} onChange={(e) => setV({ ...v, stock: e.target.value })} required /></label>
        <label>سعر مختلف (اختياري)<input type="number" step="0.01" min="0" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} /></label>
        <button>إضافة</button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
