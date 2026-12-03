// دعم الدومين الفرعي لكل متجر (my-shop.موقعك.com). بيشتغل بس لو VITE_ROOT_DOMAIN متحدد وقت البناء.
const ROOT = ((import.meta.env.VITE_ROOT_DOMAIN as string | undefined) ?? "").trim().toLowerCase();
const RESERVED = new Set(["www", "app", "api", "admin", "static", "media", "store", "mail"]);

// لو الزائر فاتح من slug.موقعك.com بنرجّع الـ slug، غير كده null
export function hostSlug(): string | null {
  if (!ROOT) return null;
  const h = window.location.hostname.toLowerCase();
  if (!h.endsWith("." + ROOT)) return null;
  const sub = h.slice(0, -(ROOT.length + 1));
  return sub && !sub.includes(".") && !RESERVED.has(sub) ? sub : null;
}

// رابط المتجر اللي بنعرضه للبائع
export const storeUrl = (slug: string) => (ROOT ? `https://${slug}.${ROOT}` : `${window.location.origin}/store/${slug}`);
