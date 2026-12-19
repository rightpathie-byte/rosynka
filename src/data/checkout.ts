// Checkout (B-08): the server counts the sums again and refuses when they are not the ones the buyer agreed to
// (E-01…E-03). The order, its goods, the emptied cart and the used code are one batch.
import { parseSettings, type CartDto, type CheckoutBody, type DeliveryType, type PriceChange } from "../../shared/types";
import { fail } from "../core/http/errors";
import { newId } from "../core/ids";
import { MINUTE_MS } from "../core/time";
import { cartChanged, emptyCartSql } from "../db/repos/carts";
import { usePromoSql } from "../db/repos/content";
import { rememberContactSql } from "../db/repos/customers";
import type { Db } from "../db/client";
import { customerOrders, getOrder, type NewOrder } from "../db/repos/orders";
import type { Customer, Tenant, User } from "../db/schema";
import { counted } from "../shop/cart";
import { quoteHash } from "../shop/pricing";
import { loadCart, type LoadedCart } from "./cart";
import { statusNewsSql } from "./moveOrder";
import { placeOrder } from "./placeOrder";
import type { DataSource } from "./source";
import type { AdminOrder } from "./types";

/** A repeated request finds the cart empty: the order it made this long ago is its answer. */
const REPEAT_WINDOW_MS = 5 * 60_000;

export interface CheckoutCtx {
  db: Db;
  source: DataSource;
  tenant: Tenant;
  user: User;
  customer: Customer;
  now: number;
  tz: string;
  /** A payment provider is configured. */
  onlinePay: boolean;
}

export const hashOf = (cart: CartDto, delivery: DeliveryType): Promise<string> =>
  quoteHash({ lines: counted(cart.items), delivery, promoCode: cart.promo?.code ?? null }, cart.totals);

/** Stock and promo code of a cart that is about to become an order. */
export function assertBuyable(cart: CartDto): void {
  const items = counted(cart.items);
  if (items.length === 0) fail("VALIDATION", { fields: ["cart"] });
  const short = items.filter((i) => i.state !== "ok");
  if (short.length > 0) fail("OUT_OF_STOCK", { items: short.map((i) => ({ variantId: i.variantId, nameUk: i.nameUk, nameEn: i.nameEn, wanted: i.qty, available: i.available })) });
  if (cart.promo?.problem) fail("PROMO_INVALID", { code: cart.promo.code, ...cart.promo.problem, total: cart.totals.total });
}

function changes(cart: CartDto, seen: CheckoutBody["seen"]): PriceChange[] {
  const old = new Map(seen.map((s) => [s.variantId, s.price]));
  return counted(cart.items).flatMap((i) => {
    const was = old.get(i.variantId);
    return was !== undefined && was !== i.price ? [{ variantId: i.variantId, nameUk: i.nameUk, nameEn: i.nameEn, old: was, new: i.price }] : [];
  });
}

/** The order this very request has already made, if its answer was lost on the way. */
async function justPlaced(c: CheckoutCtx, loaded: LoadedCart): Promise<AdminOrder | null> {
  if (!loaded.stored || loaded.stored.items.length > 0) return null;
  const [last] = await customerOrders(c.db, c.tenant.id, c.customer.id, 1);
  return last && last.createdAt >= c.now - REPEAT_WINDOW_MS && (last.status === "new" || last.status === "pending_payment") ? last : null;
}

/** `repeated` = the same request came again: nothing was written, nobody is to be told twice. */
export async function checkout(c: CheckoutCtx, body: CheckoutBody): Promise<{ order: AdminOrder; repeated: boolean }> {
  const { db, tenant, customer, now } = c;
  const settings = parseSettings(tenant.settings);
  const delivery = body.delivery.type;
  const online = body.payment === "online";
  if (online ? !c.onlinePay : !settings.codEnabled) fail("VALIDATION", { fields: ["payment"] });
  if (delivery === "pickup" && !settings.pickup) fail("VALIDATION", { fields: ["delivery"] });

  const loaded = await loadCart(db, c.source, tenant, customer, now, delivery);
  const repeated = await justPlaced(c, loaded);
  if (repeated) return { order: repeated, repeated: true };
  const { cart, stored, promo } = loaded;
  assertBuyable(cart);
  const changed = async (now: CartDto) => fail("PRICE_CHANGED", { items: changes(now, body.seen), total: now.totals.total, hash: await hashOf(now, delivery) });
  if ((await hashOf(cart, delivery)) !== body.quoteHash) await changed(cart);

  const id = newId();
  const order: NewOrder = {
    id,
    customerId: customer.id,
    status: online ? "pending_payment" : "new",
    paymentMethod: body.payment,
    itemsTotal: cart.totals.itemsTotal,
    discount: cart.totals.discount,
    deliveryCost: cart.totals.deliveryCost,
    total: cart.totals.total,
    promoCode: cart.promo?.code ?? null,
    contactName: body.contact.name,
    phone: body.contact.phone,
    delivery: JSON.stringify(body.delivery),
    comment: body.comment || null,
    ttn: null,
    cancelReason: null,
    holdUntil: online ? now + settings.holdMin * MINUTE_MS : null,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
  const items = counted(cart.items).map(({ variantId, productId, nameUk, nameEn, labelUk, labelEn, price, qty, image }) => ({ variantId, productId, nameUk, nameEn, labelUk, labelEn, price, qty, image }));
  try {
    await placeOrder(db, tenant, order, items, c.user.tgId, c.tz, [
      ...emptyCartSql(tenant.id, stored!, now),
      // An unpaid order does not use up the code (PM-07).
      ...(promo && !online ? usePromoSql(tenant.id, promo.code, promo.id, customer.id, id, now) : []),
      ...statusNewsSql(tenant.id, order, order.status, order.paymentMethod, now),
      ...rememberContactSql(tenant.id, customer.id, { ...body.contact, delivery: order.delivery }),
    ]);
  } catch (e) {
    if (!cartChanged(e)) throw e;
    // A parallel request was faster: the same one, or a change of the cart on another device.
    const again = await loadCart(db, c.source, tenant, customer, now, delivery);
    const twin = await justPlaced(c, again);
    if (twin) return { order: twin, repeated: true };
    assertBuyable(again.cart);
    return changed(again.cart);
  }
  return { order: (await getOrder(db, tenant.id, id)) ?? fail("INTERNAL"), repeated: false };
}
