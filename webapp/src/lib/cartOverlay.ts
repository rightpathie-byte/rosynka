// The server's cart with the taps it does not know about yet. Pure. Sums stay the server's: only it counts money.
import type { CartDto, CartLineDto } from "../../../shared/types";

export interface Wanted {
  line: Omit<CartLineDto, "qty" | "state">;
  qty: number;
}

export function overlay(cart: CartDto, wanted: ReadonlyMap<string, Wanted>): CartDto {
  if (wanted.size === 0) return cart;
  const items = cart.items.flatMap((i): CartLineDto[] => {
    const w = wanted.get(i.variantId);
    if (!w) return [i];
    if (w.qty === 0) return [];
    return [{ ...i, qty: w.qty, state: i.state === "gone" ? "gone" : i.available === 0 ? "sold_out" : i.available < w.qty ? "short" : "ok" }];
  });
  for (const [id, w] of wanted) {
    if (w.qty > 0 && !cart.items.some((i) => i.variantId === id)) items.push({ ...w.line, qty: w.qty, state: "ok" });
  }
  return { ...cart, items, count: items.reduce((n, i) => (i.state === "gone" ? n : n + i.qty), 0) };
}
