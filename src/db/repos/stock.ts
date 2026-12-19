// Stock changes as SQL for one batch with the order (06-architecture §6.2). Never «read, check, write»: a change the
// shop has no goods for breaks CHECK (reserved <= stock), and D1 rolls the whole batch back.
import { and, eq, sql, type SQL } from "drizzle-orm";
import { SHOP_SECTIONS, toMask } from "../../../shared/constants";
import type { StockLevel } from "../../data/types";
import { stockDelta, type StockMove } from "../../shop/stock";
import { inIds } from "../batch";
import type { Db } from "../client";
import { stockOverrides, variants } from "../schema";

export interface StockLine {
  variantId: string;
  qty: number;
}

const PRODUCTS_BIT = toMask(SHOP_SECTIONS, ["products"]);

export async function readOverrides(db: Db, tenantId: string, variantIds?: readonly string[]): Promise<Map<string, StockLevel>> {
  const rows = await db
    .select({ id: stockOverrides.variantId, stock: stockOverrides.stock, reserved: stockOverrides.reserved })
    .from(stockOverrides)
    .where(and(eq(stockOverrides.tenantId, tenantId), variantIds && inIds(stockOverrides.variantId, variantIds)));
  return new Map(rows.map(({ id, ...level }) => [id, level]));
}

/**
 * `preset` — where the stock lives: null = table `variants`; a map = the demo's preset, whose numbers are put into
 * `stock_overrides` before the first change of a variant.
 * The first statements stop the batch if that is not true any more: they write NULL into a NOT NULL column.
 */
export function moveStockSql(tenantId: string, lines: readonly StockLine[], move: StockMove, preset: ReadonlyMap<string, StockLevel> | null): SQL[] {
  const ids = JSON.stringify(lines.map((l) => l.variantId));
  const table = preset ? sql.raw("stock_overrides") : sql.raw("variants");
  const idColumn = preset ? sql.raw("variant_id") : sql.raw("id");
  const moves = lines.map(({ variantId, qty }) => {
    const d = stockDelta(move, qty);
    return sql`update ${table} set stock = stock + ${d.stock}, reserved = reserved + ${d.reserved} where tenant_id = ${tenantId} and ${idColumn} = ${variantId}`;
  });
  const samePlace = samePlaceSql(tenantId, preset !== null);
  if (!preset) {
    // An UPDATE of a deleted variant changes no rows and breaks nothing, so it has to be looked for.
    const allExist = sql`update tenants set name = null where id = ${tenantId}
      and (select count(*) from variants where tenant_id = ${tenantId} and id in (select value from json_each(${ids}))) <> ${new Set(lines.map((l) => l.variantId)).size}`;
    // Giving goods back must not fail because the owner has deleted one of them since.
    return move === "restock" || move === "release" ? [samePlace, ...moves] : [samePlace, allExist, ...moves];
  }
  return [samePlace, startOverridesSql(tenantId, lines.map((l) => l.variantId), preset), ...moves];
}

/** Stops the batch if the section «products» was copied to D1 (or reset) after the caller read the tenant. */
const samePlaceSql = (tenantId: string, inPreset: boolean): SQL =>
  sql`update tenants set materialized = null where id = ${tenantId} and (materialized & ${PRODUCTS_BIT}) = ${inPreset ? PRODUCTS_BIT : 0}`;

/** The preset's numbers of these variants, where they have not been changed yet. */
function startOverridesSql(tenantId: string, variantIds: readonly string[], preset: ReadonlyMap<string, StockLevel>): SQL {
  const start = JSON.stringify(
    variantIds.map((id) => {
      const level = preset.get(id);
      if (!level) throw new Error(`No such variant in the preset: ${id}`);
      return [id, level.stock, level.reserved];
    }),
  );
  return sql`insert into stock_overrides (tenant_id, variant_id, stock, reserved)
    select ${tenantId}, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]') from json_each(${start}) where true
    on conflict do nothing`;
}

/**
 * The number the team has counted (A-03). Written only over the number they saw and never under the reserve; the last
 * statement changes no rows if a sale was faster.
 */
export function setStockSql(tenantId: string, variantId: string, o: { stock: number; was: number }, preset: ReadonlyMap<string, StockLevel> | null): SQL[] {
  const [table, idColumn] = preset ? [sql.raw("stock_overrides"), sql.raw("variant_id")] : [sql.raw("variants"), sql.raw("id")];
  return [
    samePlaceSql(tenantId, preset !== null),
    ...(preset ? [startOverridesSql(tenantId, [variantId], preset)] : []),
    sql`update ${table} set stock = ${o.stock} where tenant_id = ${tenantId} and ${idColumn} = ${variantId} and stock = ${o.was} and reserved <= ${o.stock}`,
  ];
}

/** Why a batch with moveStockSql was rolled back; null = something else broke. */
export function stockFailure(e: unknown): "out_of_stock" | "stale_tenant" | null {
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  if (/CHECK constraint failed: (variants|stock_overrides)_stock_ck/.test(text)) return "out_of_stock";
  if (text.includes("NOT NULL constraint failed: tenants.name")) return "out_of_stock"; // the variant is gone
  if (text.includes("NOT NULL constraint failed: tenants.materialized")) return "stale_tenant";
  return null;
}
