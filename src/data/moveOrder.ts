// A new status of an order with everything that follows for the goods, in ONE batch (08-payments §6.2).
import type { SQL } from "drizzle-orm";
import type { Delivery, OrderStatus, PaymentMethod } from "../../shared/types";
import { fail } from "../core/http/errors";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { freePromoSql } from "../db/repos/content";
import { newsSql, type BuyerNews } from "../db/repos/jobs";
import { getOrder, moveOrderSql, orderMoved } from "../db/repos/orders";
import { requestRefundSql } from "../db/repos/payments";
import { moveStockSql, stockFailure } from "../db/repos/stock";
import { getTenant } from "../db/repos/tenants";
import { getPreset } from "../presets";
import { checkMove, type Actor } from "../shop/orderStatus";
import { stockMoveOf } from "../shop/stock";
import { inPreset, presetStock, type Shop } from "./source";
import type { AdminOrder } from "./types";

export interface MoveOptions {
  actor: Actor;
  byTgId: number | null;
  now: number;
  tz: string;
  cancelReason?: string | null;
  ttn?: string;
  /** «Оплатити при отриманні» instead of the card (PAY-13). */
  method?: PaymentMethod;
  /** More statements of the same batch. */
  extra?: readonly SQL[];
}

/** What the buyer is told about a new status (F-B6). */
function buyerNews(order: Pick<AdminOrder, "delivery">, to: OrderStatus, method: PaymentMethod): BuyerNews | null {
  if (to === "new") return method === "cod" ? "new_cod" : "paid";
  if (to === "shipped") return (JSON.parse(order.delivery) as Delivery).type === "pickup" ? "pickup_ready" : "shipped";
  return to === "pending_payment" ? null : to;
}

/** Messages of a new status, for its batch. */
export const statusNewsSql = (tenantId: string, order: Pick<AdminOrder, "id" | "delivery">, to: OrderStatus, method: PaymentMethod, now: number): SQL[] =>
  newsSql(tenantId, order.id, { buyer: buyerNews(order, to, method), team: to === "new" ? "new" : null }, now);

/** Refused → the code of shop/orderStatus.ts; changed by somebody else meanwhile → VERSION_CONFLICT. */
export async function moveOrder(db: Db, shop: Shop, order: AdminOrder, to: OrderStatus, o: MoveOptions): Promise<AdminOrder> {
  const refusal = checkMove(order.status, to, o.actor);
  if (refusal) fail(refusal);
  const move = stockMoveOf(order.status, to);
  // An unpaid order has not used its code (PM-07).
  const code = to === "cancelled" && order.status !== "pending_payment" ? order.promoCode : null;
  const presetCode = code === null ? undefined : getPreset(shop.preset, o.now, o.tz).promos.find((p) => p.code === code)?.id;
  let current = shop;
  for (let attempt = 1; ; attempt++) {
    const preset = inPreset(current, "products") ? presetStock(getPreset(current.preset, o.now, o.tz), order.items.map((i) => i.variantId)) : null;
    const lines = preset ? order.items.filter((i) => preset.has(i.variantId)) : order.items;
    const stock = move && lines.length > 0 ? moveStockSql(current.id, lines, move, preset) : [];
    try {
      await rawBatch(db, [
        ...moveOrderSql(current.id, order, to, o),
        ...stock,
        ...(to === "cancelled" ? requestRefundSql(current.id, order.id, o.now) : []),
        ...(code === null ? [] : freePromoSql(current.id, code, presetCode, order.id)),
        ...statusNewsSql(current.id, order, to, o.method ?? order.paymentMethod, o.now),
        ...(o.extra ?? []),
      ]);
      return (await getOrder(db, current.id, order.id)) ?? fail("NOT_FOUND");
    } catch (e) {
      if (orderMoved(e)) fail("VERSION_CONFLICT");
      const why = stockFailure(e);
      if (why === "stale_tenant" && attempt === 1) {
        current = (await getTenant(db, current.id)) ?? fail("NOT_FOUND");
        continue;
      }
      if (why === "out_of_stock") fail("OUT_OF_STOCK");
      throw e;
    }
  }
}
