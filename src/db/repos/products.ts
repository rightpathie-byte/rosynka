// Changes of the catalog by the owner (A-02), as SQL for one batch each. The section «products» is already in D1.
import { sql, type SQL } from "drizzle-orm";
import type { ProductImage, Variant } from "../../data/types";
import { insertRows } from "../batch";
import { stopIf } from "../guard";
import { categories, productImages, products, variants } from "../schema";

type ProductRow = Omit<typeof products.$inferSelect, "tenantId">;
type CategoryRow = Omit<typeof categories.$inferSelect, "tenantId">;

/** A variant as the owner saved it. `was` — the stock they saw; null = a new variant. */
export interface VariantChange extends Variant {
  was: number | null;
}

/**
 * The whole product. `version` — the one the owner opened; null = a new product. Stops (nothing is written) if somebody
 * has saved it since, if a sale has changed a stock the owner changes too, if a variant to be removed or lowered holds
 * goods of an unpaid order, or if the category is gone.
 */
export function saveProductSql(tenantId: string, p: ProductRow, version: number | null, list: readonly VariantChange[], images: readonly ProductImage[] | null): SQL[] {
  const mine = sql`tenant_id = ${tenantId} and product_id = ${p.id}`;
  const kept = JSON.stringify(list.map((v) => v.id));
  const levels = JSON.stringify(list.filter((v) => v.was !== null).map((v) => [v.id, v.stock, v.was]));
  const isKept = sql`id in (select value from json_each(${kept}))`;
  const row = { ...p, tenantId };
  return [
    stopIf(tenantId, sql`not exists (select 1 from categories where tenant_id = ${tenantId} and id = ${p.categoryId})`),
    ...(version === null
      ? insertRows(products, [row])
      : [
          stopIf(tenantId, sql`not exists (select 1 from products where tenant_id = ${tenantId} and id = ${p.id} and version = ${version})`),
          stopIf(tenantId, sql`exists (select 1 from variants where ${mine} and reserved > 0 and not (${isKept}))`),
          stopIf(
            tenantId,
            sql`exists (select 1 from json_each(${levels}) l where json_extract(l.value, '$[1]') <> json_extract(l.value, '$[2]') and not exists
              (select 1 from variants v where v.tenant_id = ${tenantId} and v.product_id = ${p.id} and v.id = json_extract(l.value, '$[0]') and v.stock = json_extract(l.value, '$[2]') and v.reserved <= json_extract(l.value, '$[1]')))`,
          ),
          sql`update products set category_id = ${p.categoryId}, name_uk = ${p.nameUk}, name_en = ${p.nameEn}, short_uk = ${p.shortUk}, short_en = ${p.shortEn},
            desc_uk = ${p.descUk}, desc_en = ${p.descEn}, usage_uk = ${p.usageUk}, usage_en = ${p.usageEn}, ingredients = ${p.ingredients}, cautions_uk = ${p.cautionsUk},
            cautions_en = ${p.cautionsEn}, skin_types = ${p.skinTypes}, concerns = ${p.concerns}, badges = ${p.badges}, visible = ${p.visible ? 1 : 0},
            search_text = ${p.searchText}, updated_at = ${p.updatedAt}, version = version + 1 where tenant_id = ${tenantId} and id = ${p.id}`,
          sql`delete from variants where ${mine} and not (${isKept})`,
        ]),
    ...list
      .filter((v) => v.was !== null)
      .map(
        (v) => sql`update variants set label_uk = ${v.labelUk}, label_en = ${v.labelEn}, amount = ${v.amount}, unit = ${v.unit}, price = ${v.price}, old_price = ${v.oldPrice}, sort = ${v.sort},
          stock = case when ${v.stock} = ${v.was} then stock else ${v.stock} end where ${mine} and id = ${v.id}`,
      ),
    ...insertRows(variants, list.filter((v) => v.was === null).map(({ was: _, ...v }) => ({ ...v, tenantId }))),
    ...(images ? [sql`delete from product_images where ${mine}`, ...insertRows(productImages, images.map((i) => ({ ...i, tenantId })))] : []),
  ];
}

export const setVisibleSql = (tenantId: string, productId: string, visible: boolean, now: number): SQL =>
  sql`update products set visible = ${visible ? 1 : 0}, updated_at = ${now}, version = version + 1 where tenant_id = ${tenantId} and id = ${productId}`;

export const insertCategorySql = (tenantId: string, c: CategoryRow): SQL[] => insertRows(categories, [{ ...c, tenantId }]);

export const updateCategorySql = (tenantId: string, c: Pick<CategoryRow, "id" | "nameUk" | "nameEn" | "icon">): SQL =>
  sql`update categories set name_uk = ${c.nameUk}, name_en = ${c.nameEn}, icon = ${c.icon} where tenant_id = ${tenantId} and id = ${c.id}`;

/** Only an empty one: hidden products count too. */
export const deleteCategorySql = (tenantId: string, categoryId: string): SQL =>
  sql`delete from categories where tenant_id = ${tenantId} and id = ${categoryId} and not exists (select 1 from products where tenant_id = ${tenantId} and category_id = ${categoryId})`;

/** The places of the listed categories, 1, 2, 3…; the ones that are where they were are not written. */
export const orderCategoriesSql = (tenantId: string, ids: readonly string[]): SQL => {
  const place = sql`(select key + 1 from json_each(${JSON.stringify(ids)}) where value = categories.id)`;
  return sql`update categories set sort = ${place} where tenant_id = ${tenantId} and ${place} is not null and sort <> ${place}`;
};
