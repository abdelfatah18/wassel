import { api } from "./api";
import { Line } from "./cart";

export type Customer = { name: string; phone: string; address: string; governorate: string; coupon?: string };
type StoreInfo = { name: string; slug: string; whatsapp: string; currency: string };


// يحوّل أي رقم مصري (بأرقام عربي أو إنجليزي، بصفر أو +20 أو 0020) للصيغة الدولية اللي واتساب عايزها: 201012345678
export function waNumber(raw: string): string {
  const ar = "٠١٢٣٤٥٦٧٨٩";
  let p = String(raw ?? "").replace(/[٠-٩]/g, (d) => String(ar.indexOf(d))).replace(/\D/g, "");
  if (p.startsWith("00")) p = p.slice(2);
  if (p.startsWith("0")) p = "20" + p.slice(1);
  else if (/^1[0-9]{9}$/.test(p)) p = "20" + p;
  return p;
}
export const isValidPhone = (raw: string) => /^[0-9]{10,15}$/.test(waNumber(raw));
export const waLink = (phone: string, text?: string) =>
  `https://wa.me/${waNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export async function previewCoupon(slug: string, code: string, subtotal: number): Promise<number> {
  const r = await api<{ discount: string }>(`/public/${slug}/coupon/`, { method: "POST", body: { code, subtotal } });
  return Number(r.discount);
}

export const trackLink = (slug: string, id: number, phone: string) =>
  `${window.location.origin}/store/${slug}/track?order=${id}&phone=${encodeURIComponent(phone)}`;

export async function placeOrder(store: StoreInfo, lines: Line[], c: Customer): Promise<string> {
  const res = await api<{ id: number; total: string; discount: string; shipping_fee: string }>(`/public/${store.slug}/orders/`, {
    method: "POST",
    body: {
      name: c.name, phone: c.phone, address: c.address, governorate: c.governorate, coupon: c.coupon ?? "",
      items: lines.map((l) => ({ id: l.id, variant: l.variant, qty: l.qty })),
    },
  });
  const items = lines.map((l) => `• ${l.name} × ${l.qty}`).join("\n");
  const disc = Number(res.discount) > 0 ? `الخصم (${c.coupon}): -${res.discount} ${store.currency}\n` : "";
  const ship = Number(res.shipping_fee) > 0 ? `الشحن (${c.governorate}): ${res.shipping_fee} ${store.currency}\n` : "";
  const text =
    `طلب جديد #${res.id} من متجر ${store.name}\n\n${items}\n\n${disc}${ship}` +
    `الإجمالي: ${res.total} ${store.currency}\nالدفع: كاش عند الاستلام\n\n` +
    `الاسم: ${c.name}\nالموبايل: ${c.phone}\nالمحافظة: ${c.governorate || "-"}\nالعنوان: ${c.address}\n\n` +
    `تتبع الطلب: ${trackLink(store.slug, res.id, c.phone)}`;
  return waLink(store.whatsapp, text);
}
