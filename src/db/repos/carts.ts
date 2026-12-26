// The buyer's cart (B-07): one per buyer. Prices and stock are not stored — they are read when the cart is shown.
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { MAX_QTY } from "../../../shared/constants";
import { newId } from "../../core/ids";
import { rawBatch } from "../batch";
import type { Db } from "../client";
import { cartItems, carts, type Cart, type CartItem, type User } from "../schema";
import { HOUR_MS } from "../../core/time";

export interface CartWithItems extends Cart {
  items: CartItem[];
}

/** One batch: one trip, and the lines are those of this very state of the cart (checkout relies on its updatedAt). */
export async function getCart(db: Db, tenantId: string, customerId: string): Promise<CartWithItems | null> {
  const mine = and(eq(carts.tenantId, tenantId), eq(carts.customerId, customerId));
  const [[cart], items] = await db.batch([
    db.select().from(carts).where(mine),
    db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.tenantId, tenantId), inArray(cartItems.cartId, db.select({ id: carts.id }).from(carts).where(mine))))
      .orderBy(asc(cartItems.addedAt), asc(cartItems.variantId)),
  ]);
  return cart ? { ...cart, items } : null;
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
    sql`update carts set promo_code = null, reminded_at = null, updated_at = ${Math.max(now, cart.updatedAt + 1)} where id = ${cart.id} and tenant_id = ${tenantId}`,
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

// ── The reminder (F-B8) ──

/** This long after the last change; a cart the cron has missed for an hour more is let go. */
export const REMIND_AFTER_MS = 2 * HOUR_MS;
export const REMIND_WINDOW_MS = HOUR_MS;

/** Cron: carts of all shops left with goods in them, by people who have not ordered since and may be reminded. */
export async function forgottenCarts(db: Db, now: number, limit: number): Promise<{ id: string; tenantId: string; customerId: string; lang: User["lang"] }[]> {
  const [r] = await rawBatch(db, [
    sql`select c.id, c.tenant_id as tenantId, c.customer_id as customerId, u.lang from carts c
      join customers b on b.id = c.customer_id join users u on u.tg_id = b.tg_id join tenants t on t.id = c.tenant_id
      where c.updated_at > ${now - REMIND_AFTER_MS - REMIND_WINDOW_MS} and c.updated_at <= ${now - REMIND_AFTER_MS} and c.reminded_at is null
        and b.cart_remind_opt_in = 1 and u.bot_blocked = 0 and coalesce(json_extract(t.settings, '$.cartReminder'), 1) = 1
        and exists (select 1 from cart_items i where i.cart_id = c.id)
        and not exists (select 1 from orders o where o.tenant_id = c.tenant_id and o.customer_id = c.customer_id and o.created_at >= c.updated_at)
      order by c.updated_at limit ${limit}`,
  ]);
  return (r?.results ?? []) as { id: string; tenantId: string; customerId: string; lang: User["lang"] }[];
}

/** Once per cart; an order starts a new one. false = another run was faster. */
export async function claimReminder(db: Db, tenantId: string, cartId: string, now: number): Promise<boolean> {
  const [r] = await rawBatch(db, [sql`update carts set reminded_at = ${now} where id = ${cartId} and tenant_id = ${tenantId} and reminded_at is null`]);
  return r?.meta.changes === 1;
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
