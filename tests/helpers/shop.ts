// A shop with buyers and orders for tests of the db/ and data/ layers.
import { newId } from "../../src/core/ids";
import { createShop } from "../../src/data/newShop";
import { placeOrder } from "../../src/data/placeOrder";
import { enterShop, type Visit } from "../../src/data/tenant";
import type { Db } from "../../src/db/client";
import { ensureCustomer } from "../../src/db/repos/customers";
import type { NewOrder, NewOrderItem } from "../../src/db/repos/orders";
import type { Customer, Tenant } from "../../src/db/schema";
import { getPreset } from "../../src/presets";
import { testEnv } from "./env";

export const TZ = "Europe/Kyiv";
/** 19 December 2026, 14:00 in Kyiv. */
export const NOW = Date.UTC(2026, 11, 19, 12);

export const preset = () => getPreset("cosmetics", NOW, TZ);

/** A demo visitor with their own sandbox. */
export function visit(db: Db, tgId: number, now = NOW, limit?: number): Promise<Visit> {
  return enterShop(db, testEnv(), { tgId, firstName: `User ${tgId}`, username: null, lang: "uk" }, now, limit);
}

export async function productionShop(db: Db, owners = [1]): Promise<Tenant> {
  return (await createShop(db, { preset: "cosmetics", name: "Shop", owners, lang: "uk" }, NOW, TZ)).tenant;
}

export function orderOf(customer: Customer, over: Partial<NewOrder> = {}): NewOrder {
  return {
    id: newId(),
    customerId: customer.id,
    status: "new",
    paymentMethod: "cod",
    itemsTotal: 0,
    discount: 0,
    deliveryCost: null,
    total: 0,
    promoCode: null,
    contactName: customer.name,
    phone: "+380671234567",
    delivery: JSON.stringify({ type: "pickup" }),
    comment: null,
    ttn: null,
    cancelReason: null,
    holdUntil: null,
    createdAt: NOW,
    updatedAt: NOW,
    version: 1,
    ...over,
  };
}

/** An order line of a preset variant. */
export function lineOf(variantId: string, qty: number): NewOrderItem {
  const product = preset().products.find((p) => p.variants.some((v) => v.id === variantId))!;
  const variant = product.variants.find((v) => v.id === variantId)!;
  return {
    variantId,
    productId: product.id,
    nameUk: product.nameUk,
    nameEn: product.nameEn,
    labelUk: variant.labelUk,
    labelEn: variant.labelEn,
    price: variant.price,
    qty,
    image: product.images[0]!.src,
  };
}

export async function buy(db: Db, v: Visit, variantId: string, qty: number, over: Partial<NewOrder> = {}): Promise<NewOrder> {
  const order = orderOf(await ensureCustomer(db, v.tenant.id, v.user, NOW), over);
  await placeOrder(db, v.tenant, order, [lineOf(variantId, qty)], v.user.tgId, TZ);
  return order;
}
