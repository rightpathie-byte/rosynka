// Writes an order and takes its goods in ONE batch (S-02, 06-architecture §6.2). Prices, promo code and contacts are
// checked by the caller (stage 4).
import type { SQL } from "drizzle-orm";
import { fail } from "../core/http/errors";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { insertOrderSql, type NewOrder, type NewOrderItem } from "../db/repos/orders";
import { moveStockSql, stockFailure } from "../db/repos/stock";
import { getTenant } from "../db/repos/tenants";
import { getPreset } from "../presets";
import { shortages } from "../shop/stock";
import { dataSourceFor, inPreset, presetStock, type Shop } from "./source";

/**
 * `extra` — statements of the same batch: the cart emptied, the promo code used, the contact remembered.
 * `pending_payment` holds the goods, `new` (payment on delivery) sells them. Not enough → OUT_OF_STOCK, nothing written.
 */
export async function placeOrder(db: Db, shop: Shop, order: NewOrder, items: readonly NewOrderItem[], byTgId: number | null, tz: string, extra: readonly SQL[] = []): Promise<void> {
  const lines = items.map(({ variantId, qty }) => ({ variantId, qty }));
  const ids = lines.map((l) => l.variantId);
  let current = shop;
  // Twice: the first try is refused if the demo's products moved to D1 after `shop` had been read.
  for (let attempt = 1; ; attempt++) {
    const preset = inPreset(current, "products") ? presetStock(getPreset(current.preset, order.createdAt, tz), ids) : null;
    // Goods first: the batch stops before it writes the order.
    if (preset && ids.some((id) => !preset.has(id))) fail("OUT_OF_STOCK", { items: shortages(lines, preset) });
    const move = order.status === "pending_payment" ? "reserve" : "sell";
    try {
      await rawBatch(db, [...moveStockSql(current.id, lines, move, preset), ...insertOrderSql(current.id, order, items, byTgId), ...extra]);
      return;
    } catch (e) {
      const why = stockFailure(e);
      if (why === "stale_tenant" && attempt === 1) {
        current = (await getTenant(db, current.id)) ?? fail("NOT_FOUND");
        continue;
      }
      if (why !== "out_of_stock") throw e;
      const levels = await dataSourceFor(db, current, order.createdAt, tz).stock(current, ids);
      fail("OUT_OF_STOCK", { items: shortages(lines, levels) });
    }
  }
}
