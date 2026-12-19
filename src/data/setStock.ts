// The stock of one variant as the team has counted it (A-03). Orders move it in data/moveOrder.ts.
import { fail } from "../core/http/errors";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { setStockSql, stockFailure } from "../db/repos/stock";
import { getPreset } from "../presets";
import { inPreset, presetStock, type DataSource, type Shop } from "./source";
import type { StockLevel } from "./types";

/** `was` — the number the manager saw: if a sale has changed it, VERSION_CONFLICT and nothing is written. */
export async function setStock(db: Db, source: DataSource, shop: Shop, variantId: string, o: { stock: number; was: number; now: number; tz: string }): Promise<StockLevel> {
  const level = (await source.stock(shop, [variantId])).get(variantId) ?? fail("NOT_FOUND");
  if (o.stock < level.reserved) fail("VALIDATION", { fields: ["stock"], reserved: level.reserved });
  if (level.stock !== o.was) fail("VERSION_CONFLICT");
  if (o.stock === level.stock) return level;
  const preset = inPreset(shop, "products") ? presetStock(getPreset(shop.preset, o.now, o.tz), [variantId]) : null;
  let changed: number | undefined;
  try {
    changed = (await rawBatch(db, setStockSql(shop.id, variantId, o, preset))).at(-1)?.meta.changes;
  } catch (e) {
    if (stockFailure(e) !== "stale_tenant") throw e;
  }
  return changed === 1 ? { stock: o.stock, reserved: level.reserved } : fail("VERSION_CONFLICT");
}
