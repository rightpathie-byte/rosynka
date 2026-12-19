// Copying a preset's sections to D1 (06-architecture §5): all of them for a production shop, one at its first change
// in the demo.
import { sql, type SQL } from "drizzle-orm";
import { SHOP_SECTIONS, toMask, type ShopSection } from "../../../shared/constants";
import type { Preset } from "../../presets";
import { insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { banners, categories, kbArticles, productImages, products, promoCodes, variants } from "../schema";

/** Statements of the copy. Each section is written only while its bit is off, so a second copy writes nothing. */
export function copySectionsSql(tenantId: string, preset: Preset, sections: readonly ShopSection[]): SQL[] {
  const own = <T extends object>(items: readonly T[]) => items.map((item) => ({ ...item, tenantId }));
  const off = (section: ShopSection) => sql`exists (select 1 from tenants where id = ${tenantId} and (materialized & ${toMask(SHOP_SECTIONS, [section])}) = 0)`;

  const copy: Record<ShopSection, (where: SQL) => SQL[]> = {
    products: (where) => [
      ...insertRows(categories, own(preset.categories), { where }),
      ...insertRows(products, own(preset.products.map((p) => ({ ...p, ingredients: JSON.stringify(p.ingredients) }))), { where }),
      ...insertRows(productImages, own(preset.products.flatMap((p) => p.images)), { where }),
      ...insertRows(variants, own(preset.products.flatMap((p) => p.variants)), { where }),
      // What was already bought moves from the overrides into the variants.
      sql`update variants set (stock, reserved) = (select o.stock, o.reserved from stock_overrides o where o.tenant_id = variants.tenant_id and o.variant_id = variants.id)
        where tenant_id = ${tenantId} and id in (select variant_id from stock_overrides where tenant_id = ${tenantId}) and ${where}`,
      sql`delete from stock_overrides where tenant_id = ${tenantId} and ${where}`,
    ],
    promos: (where) => [
      ...insertRows(promoCodes, own(preset.promos), { where }),
      sql`update promo_codes set used_count = (select count(*) from orders o join promo_uses u on u.order_id = o.id and u.promo_id = promo_codes.id where o.tenant_id = ${tenantId})
        where tenant_id = ${tenantId} and exists (select 1 from promo_uses u where u.tenant_id = ${tenantId} and u.promo_id = promo_codes.id) and ${where}`,
    ],
    kb: (where) => insertRows(kbArticles, own(preset.kb), { where }),
    banners: (where) => insertRows(banners, own(preset.banners), { where }),
  };
  const bits = toMask(SHOP_SECTIONS, sections);
  return [
    ...sections.flatMap((s) => copy[s](off(s))),
    // Last: the conditions above read this row.
    sql`update tenants set materialized = materialized | ${bits} where id = ${tenantId} and (materialized & ${bits}) <> ${bits}`,
  ];
}

/** One atomic batch. true = this call copied something; a parallel call that was faster did the same work. */
export async function copySections(db: Db, tenantId: string, preset: Preset, sections: readonly ShopSection[]): Promise<boolean> {
  const results = await rawBatch(db, copySectionsSql(tenantId, preset, sections));
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}
