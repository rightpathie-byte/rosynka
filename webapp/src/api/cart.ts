// The cart on the phone. The quantity changes at once; the server is told 400 ms after the last tap (it allows 20
// changes a minute) and its answer, with the sums, takes the place of ours. Without a connection changes wait (E-15).
import { useQuery } from "@tanstack/react-query";
import type { CardDto, CartDto, CartLineDto, VariantDto } from "../../../shared/types";
import { codeOf, showError } from "../lib/errors";
import { createStore } from "../lib/store";
import { overlay, type Wanted } from "../lib/cartOverlay";
import { request } from "./client";
import { KEYS, queryClient } from "./queries";

const DEBOUNCE_MS = 400;
const RETRY_MS = 3000;

const wanted = new Map<string, Wanted>();
/** Changes the server does not know yet: the sums on the screen are a moment behind. */
export const cartBusy = createStore(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | null = null;

async function fetchCart(): Promise<CartDto> {
  return overlay((await request<{ cart: CartDto }>("GET", "/cart")).cart, wanted);
}
export const useCart = () => useQuery({ queryKey: KEYS.cart, queryFn: fetchCart });
export const putCart = (cart: CartDto) => queryClient.setQueryData<CartDto>(KEYS.cart, overlay(cart, wanted));

export type NewLine = Omit<CartLineDto, "qty" | "state">;
export const lineOf = (p: CardDto, v: VariantDto): NewLine => ({
  variantId: v.id,
  productId: p.id,
  categoryId: p.categoryId,
  nameUk: p.nameUk,
  nameEn: p.nameEn,
  labelUk: v.labelUk,
  labelEn: v.labelEn,
  image: p.image,
  price: v.price,
  oldPrice: v.oldPrice,
  available: v.stock,
});

export function setQty(line: NewLine, qty: number): void {
  void queryClient.cancelQueries({ queryKey: KEYS.cart });
  wanted.set(line.variantId, { line, qty });
  cartBusy.set(true);
  const now = queryClient.getQueryData<CartDto>(KEYS.cart);
  if (now) putCart(now);
  clearTimeout(timer);
  timer = setTimeout(() => void flushCart(), DEBOUNCE_MS);
}

async function send(): Promise<void> {
  while (wanted.size > 0) {
    const [id, want] = [...wanted][0]!;
    try {
      const { cart } = await request<{ cart: CartDto }>("PUT", `/cart/items/${encodeURIComponent(id)}`, { qty: want.qty });
      // Changed again meanwhile: the new number goes next.
      if (wanted.get(id) === want) wanted.delete(id);
      putCart(cart);
    } catch (e) {
      if (codeOf(e) === "NETWORK") {
        clearTimeout(timer);
        timer = setTimeout(() => void flushCart(), RETRY_MS);
        return;
      }
      wanted.clear();
      showError(e);
      void queryClient.invalidateQueries({ queryKey: KEYS.cart });
      void queryClient.invalidateQueries({ queryKey: KEYS.catalog });
    }
  }
  cartBusy.set(false);
}

/** Everything tapped so far is on the server (or waits for the connection: then false). */
export async function flushCart(): Promise<boolean> {
  clearTimeout(timer);
  sending ??= send().finally(() => (sending = null));
  await sending;
  return wanted.size === 0;
}
