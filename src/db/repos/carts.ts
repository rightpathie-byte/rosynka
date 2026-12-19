// The buyer's cart (B-07): one per buyer. Prices and stock are not stored — they are read when the cart is shown.
import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { MAX_QTY } from "../../../shared/constants";
import { newId } from "../../core/ids";
import { rawBatch } from "../batch";
import type { Db } from "../client";
import { cartItems, carts, type Cart, type CartItem } from "../schema";

export interface CartWithItems extends Cart {
  items: CartItem[];
}

export async function getCart(db: Db, tenantId: string, customerId: string): Promise<CartWithItems | null> {
  const cart = await db.select().from(carts).where(and(eq(carts.tenantId, tenantId), eq(carts.customerId, customerId))).get();
  if (!cart) return null;
  const items = await db.select().from(cartItems).where(and(eq(cartItems.tenantId, tenantId), eq(cartItems.cartId, cart.id))).orderBy(asc(cartItems.addedAt), asc(cartItems.variantId));
  return { ...cart, items };
}

/** The cart made or marked as changed: the 2 hours before a reminder start again. */
const touch = (tenantId: string, customerId: string, now: number) =>
  sql`insert into carts (id, tenant_id, customer_id, updated_at) values (${newId()}, ${tenantId}, ${customerId}, ${now})
    on conflict (customer_id) do update set updated_at = excluded.updated_at where carts.tenant_id = excluded.tenant_id`;

/** After an order: the cart is empty, its code is spent. Part of the order's batch. */
export function emptyCartSql(tenantId: string, cart: Pick<Cart, "id" | "updatedAt">, now: number): SQL[] {
  return [
    // Two requests with one cart (a double tap, a repeat after a lost answer): the second finds it changed, and the
    // batch stops on NULL in a NOT NULL column.
    sql`update tenants set seed = null where id = ${tenantId} and not exists (select 1 from carts where id = ${cart.id} and tenant_id = ${tenantId} and updated_at = ${cart.updatedAt})`,
    sql`delete from cart_items where tenant_id = ${tenantId} and cart_id = ${cart.id}`,
    sql`update carts set promo_code = null, updated_at = ${Math.max(now, cart.updatedAt + 1)} where id = ${cart.id} and tenant_id = ${tenantId}`,
  ];
}

/** The order was not paid in time: its goods and code go back to the cart (F-B6). Part of the order's batch. */
export function returnToCartSql(tenantId: string, customerId: string, orderId: string, promoCode: string | null, now: number): SQL[] {
  return [
    touch(tenantId, customerId, now),
    sql`insert into cart_items (tenant_id, cart_id, variant_id, qty, added_at)
      select ${tenantId}, (select id from carts where tenant_id = ${tenantId} and customer_id = ${customerId}), variant_id, qty, ${now}
      from order_items where tenant_id = ${tenantId} and order_id = ${orderId}
      on conflict (cart_id, variant_id) do update set qty = max(qty, excluded.qty)`,
    sql`update carts set promo_code = coalesce(promo_code, ${promoCode}) where tenant_id = ${tenantId} and customer_id = ${customerId}`,
  ];
}

export function cartChanged(e: unknown): boolean {
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  return text.includes("NOT NULL constraint failed: tenants.seed");
}

/** Several lines at once («Повторити замовлення»). */
export async function setCartItems(db: Db, tenantId: string, customerId: string, lines: readonly { variantId: string; qty: number }[], now: number): Promise<void> {
  if (lines.length === 0) return;
  await rawBatch(db, [
    touch(tenantId, customerId, now),
    sql`insert into cart_items (tenant_id, cart_id, variant_id, qty, added_at)
      select ${tenantId}, (select id from carts where tenant_id = ${tenantId} and customer_id = ${customerId}), json_extract(value, '$[0]'), json_extract(value, '$[1]'), ${now}
      from json_each(${JSON.stringify(lines.map((l) => [l.variantId, l.qty]))}) where true
      on conflict (cart_id, variant_id) do update set qty = excluded.qty`,
  ]);
}

/** Pieces in the cart, for the badge. */
export async function cartCount(db: Db, tenantId: string, customerId: string): Promise<number> {
  const row = await db
    .select({ n: sql<number>`coalesce(sum(${cartItems.qty}), 0)` })
    .from(cartItems)
    .innerJoin(carts, eq(carts.id, cartItems.cartId))
    .where(and(eq(carts.tenantId, tenantId), eq(carts.customerId, customerId)))
    .get();
  return row?.n ?? 0;
}

/** Sets the quantity (0 = removes the line). */
export async function setCartItem(db: Db, tenantId: string, customerId: string, variantId: string, qty: number, now: number): Promise<void> {
  if (!Number.isInteger(qty) || qty < 0 || qty > MAX_QTY) throw new Error(`Bad quantity: ${qty}`);
  const cart = sql`(select id from carts where tenant_id = ${tenantId} and customer_id = ${customerId})`;
  await rawBatch(db, [
    touch(tenantId, customerId, now),
    qty === 0
      ? sql`delete from cart_items where tenant_id = ${tenantId} and cart_id = ${cart} and variant_id = ${variantId}`
      : sql`insert into cart_items (tenant_id, cart_id, variant_id, qty, added_at) values (${tenantId}, ${cart}, ${variantId}, ${qty}, ${now})
          on conflict (cart_id, variant_id) do update set qty = excluded.qty`,
  ]);
}

/** One code at a time: a new one replaces the old one (PM-09); null removes it. Returns the replaced code. */
export async function setCartPromo(db: Db, tenantId: string, customerId: string, code: string | null, now: number): Promise<string | null> {
  const before = await db.select({ code: carts.promoCode }).from(carts).where(and(eq(carts.tenantId, tenantId), eq(carts.customerId, customerId))).get();
  await rawBatch(db, [
    touch(tenantId, customerId, now),
    sql`update carts set promo_code = ${code} where tenant_id = ${tenantId} and customer_id = ${customerId}`,
  ]);
  return before?.code && before.code !== code ? before.code : null;
}
