// The catalog in D1: production always, demo after the section «products» was copied.
import { and, asc, eq, getTableColumns, inArray } from "drizzle-orm";
import type { Ingredient } from "../../../shared/types";
import type { Catalog, Category, Product, ProductImage, StockLevel, Variant } from "../../data/types";
import { inIds } from "../batch";
import type { Db } from "../client";
import { categories, productImages, products, variants } from "../schema";

const { tenantId: _c, ...categoryColumns } = getTableColumns(categories);
const { tenantId: _i, ...imageColumns } = getTableColumns(productImages);
const { tenantId: _v, ...variantColumns } = getTableColumns(variants);
const { tenantId: _p, ...productColumns } = getTableColumns(products);
const { descUk: _1, descEn: _2, usageUk: _3, usageEn: _4, ingredients: _5, cautionsUk: _6, cautionsEn: _7, ...listColumns } = productColumns;

function byProduct<T extends { productId: string }>(rows: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const list = out.get(r.productId);
    if (list) list.push(r);
    else out.set(r.productId, [r]);
  }
  return out;
}

/** `variantIds`: only the products that have one of these variants. */
export async function readCatalog(db: Db, tenantId: string, variantIds?: readonly string[]): Promise<Catalog> {
  const wanted = variantIds && db.select({ id: variants.productId }).from(variants).where(and(eq(variants.tenantId, tenantId), inIds(variants.id, variantIds)));
  const [cats, prods, images, vars] = await db.batch([
    db.select(categoryColumns).from(categories).where(eq(categories.tenantId, tenantId)).orderBy(asc(categories.sort)),
    db.select(listColumns).from(products).where(and(eq(products.tenantId, tenantId), wanted && inArray(products.id, wanted))).orderBy(asc(products.sort)),
    db.select(imageColumns).from(productImages).where(and(eq(productImages.tenantId, tenantId), wanted && inArray(productImages.productId, wanted))).orderBy(asc(productImages.sort)),
    db.select(variantColumns).from(variants).where(and(eq(variants.tenantId, tenantId), wanted && inArray(variants.productId, wanted))).orderBy(asc(variants.sort)),
  ]);
  const imagesOf = byProduct<ProductImage>(images);
  const variantsOf = byProduct<Variant>(vars);
  return {
    categories: cats satisfies Category[],
    products: prods.map((p) => ({ ...p, images: imagesOf.get(p.id) ?? [], variants: variantsOf.get(p.id) ?? [] })),
  };
}

export async function readProduct(db: Db, tenantId: string, productId: string): Promise<Product | null> {
  const [[row], images, vars] = await db.batch([
    db.select(productColumns).from(products).where(and(eq(products.tenantId, tenantId), eq(products.id, productId))),
    db.select(imageColumns).from(productImages).where(and(eq(productImages.tenantId, tenantId), eq(productImages.productId, productId))).orderBy(asc(productImages.sort)),
    db.select(variantColumns).from(variants).where(and(eq(variants.tenantId, tenantId), eq(variants.productId, productId))).orderBy(asc(variants.sort)),
  ]);
  return row ? { ...row, ingredients: JSON.parse(row.ingredients) as Ingredient[], images, variants: vars } : null;
}

/** Stock by variant id; a variant that does not exist is missing from the map. */
export async function readStock(db: Db, tenantId: string, variantIds: readonly string[]): Promise<Map<string, StockLevel>> {
  const rows = await db
    .select({ id: variants.id, stock: variants.stock, reserved: variants.reserved })
    .from(variants)
    .where(and(eq(variants.tenantId, tenantId), inIds(variants.id, variantIds)));
  return new Map(rows.map(({ id, ...level }) => [id, level]));
}
