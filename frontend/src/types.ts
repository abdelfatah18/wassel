export type Variant = { id: number; label: string; stock: number; price_override: string | null };
export type Img = { id: number; image: string };
export type Category = { id: number; name: string };
export type Product = {
  id: number; name: string; description: string; price: string;
  image: string | null; stock: number; total_stock: number; is_active: boolean;
  category: number | null; images: Img[]; variants: Variant[];
};
