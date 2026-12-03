import { useEffect, useState } from "react";

// key = المنتج + الاختيار، فنفس المنتج بمقاسين مختلفين يبقوا سطرين في السلة
export type Line = { key: string; id: number; variant: number | null; name: string; price: number; qty: number; stock: number };

export function useCart(slug: string) {
  const storageKey = `wassel_cart2_${slug}`;
  const [lines, setLines] = useState<Line[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
  });
  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(lines)); }, [storageKey, lines]);

  function add(l: Omit<Line, "qty">) {
    setLines((cur) => {
      const found = cur.find((x) => x.key === l.key);
      if (!found) return [...cur, { ...l, qty: 1 }];
      return cur.map((x) => (x.key === l.key ? { ...x, qty: Math.min(x.qty + 1, x.stock) } : x));
    });
  }
  function setQty(key: string, qty: number) {
    setLines((cur) => cur.map((x) => (x.key === key ? { ...x, qty: Math.min(qty, x.stock) } : x)).filter((x) => x.qty > 0));
  }
  const clear = () => setLines([]);
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  return { lines, add, setQty, clear, total, count };
}
