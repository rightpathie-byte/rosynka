// A customer's catalog from a table (scripts/import-catalog.ts): CSV or JSON, one row per size of a product. Everything
// is checked first; a table with any mistake writes nothing.
import { sql, type SQL } from "drizzle-orm";
import { BADGES, CATEGORY_ICONS, CATEGORY_TINTS, CONCERNS, SKIN_TYPES, toMask, UNIT_LABEL, UNITS } from "../../shared/constants";
import { saveProductSchema, type Ingredient, type SaveProduct } from "../../shared/types";
import { insertRows, rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { categories, products, variants } from "../db/schema";
import { searchText } from "../shop/search";

export const COLUMNS = [
  "code", "category", "category_en", "name", "name_en", "short", "short_en", "description", "description_en", "usage", "usage_en", "components", "components_en",
  "cautions", "cautions_en", "skin", "concerns", "badges", "keywords", "amount", "unit", "price", "old_price", "stock", "sku",
] as const;
type Column = (typeof COLUMNS)[number];
const REQUIRED: readonly Column[] = ["code", "category", "name", "amount", "unit", "price", "stock"];
export type Row = Partial<Record<Column, string>>;

/** RFC 4180 with «;» or «,»: Excel writes «;» in Ukraine. The first line names the columns. */
export function parseCsv(text: string): Record<string, string>[] {
  const src = text.replace(/^\uFEFF/, "");
  const head = src.slice(0, src.search(/\r?\n|$/));
  const comma = head.split(";").length > head.split(",").length ? ";" : ",";
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => (row.push(cell.trim()), (cell = ""));
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== "")) table.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (ch === '"' && cell.trim() === "") (cell = ""), (quoted = true);
    else if (ch === comma) endCell();
    else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  if (cell !== "" || row.length > 0) endRow();
  const names = table.shift()?.map((n) => n.toLowerCase()) ?? [];
  return table.map((cells) => Object.fromEntries(names.map((n, i) => [n, cells[i] ?? ""])));
}

export interface ImportedCategory {
  key: string;
  nameUk: string;
  nameEn: string;
}
export interface ImportedProduct {
  code: string;
  category: string;
  form: Omit<SaveProduct, "categoryId" | "version" | "images">;
  keywords: string;
  skus: (string | null)[];
}
export type Parsed = { ok: true; categories: ImportedCategory[]; products: ImportedProduct[] } | { ok: false; errors: string[] };

const number = (s: string | undefined): number => (/^\d+(?:[.,]\d+)?$/.test((s ?? "").replace(/[\s\u00A0\u202F]/g, "")) ? Number(s!.replace(/[\s\u00A0\u202F]/g, "").replace(",", ".")) : NaN);
const kopiykas = (s: string | undefined): number => Math.round(number(s) * 100);
const listOf = (s: string | undefined): string[] => (s ?? "").split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean);

/** «Ретиналь: розгладжує рельєф | Сквалан: пом'якшує». */
function componentsOf(uk: string | undefined, en: string | undefined): Ingredient[] {
  const split = (s: string | undefined) => (s ?? "").split("|").map((x) => x.trim()).filter(Boolean).map((x) => [x.split(":")[0]!.trim(), x.split(":").slice(1).join(":").trim()] as const);
  const enList = split(en);
  return split(uk).map(([name, role_uk], i) => ({ name, name_en: enList[i]?.[0] ?? "", role_uk, role_en: enList[i]?.[1] ?? "" }));
}

/** Messages name the line of the table (the first line has the column names). */
export function readCatalog(raw: readonly Record<string, unknown>[]): Parsed {
  const errors: string[] = [];
  const rows = raw.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase(), v === null || v === undefined ? "" : String(v).trim()])) as Row);
  if (rows.length === 0) return { ok: false, errors: ["У файлі немає товарів."] };
  const names = new Set(rows.flatMap((r) => Object.keys(r)));
  const missing = REQUIRED.filter((c) => !names.has(c));
  if (missing.length > 0) return { ok: false, errors: [`Немає колонок: ${missing.join(", ")}.`] };
  const unknown = [...names].filter((n) => n !== "" && !(COLUMNS as readonly string[]).includes(n));
  if (unknown.length > 0) errors.push(`Невідомі колонки: ${unknown.join(", ")}.`);

  const cats = new Map<string, ImportedCategory>();
  const items = new Map<string, ImportedProduct>();
  rows.forEach((r, i) => {
    const line = i + 2;
    const wrong = (what: string) => void errors.push(`Рядок ${line}: ${what}`);
    const code = r.code?.toLowerCase() ?? "";
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(code)) return wrong("code — латинські літери, цифри й дефіс, до 40 символів.");
    const [amount, price, stock] = [number(r.amount), kopiykas(r.price), number(r.stock)];
    const oldPrice = r.old_price ? kopiykas(r.old_price) : null;
    const unit = UNITS.find((u) => u === r.unit?.toLowerCase() || UNIT_LABEL[u].uk.replace(".", "") === r.unit?.toLowerCase().replace(".", ""));
    if (!unit) wrong(`unit — одне з: ${UNITS.join(", ")}.`);
    if (Number.isNaN(amount)) wrong("amount — число.");
    if (Number.isNaN(price)) wrong("price — число.");
    if (Number.isNaN(stock)) wrong("stock — число.");
    if (oldPrice !== null && !(oldPrice > price)) wrong("old_price має бути більшою за price.");
    if (!unit || [amount, price, stock].some(Number.isNaN)) return;
    const variant = { id: null, amount, unit, price, oldPrice, stock, was: null };

    const known = items.get(code);
    if (known) {
      if (known.form.variants.some((v) => v.amount === amount && v.unit === unit)) wrong(`такий об'єм товару ${code} уже є.`);
      known.form.variants.push(variant);
      known.skus.push(r.sku || null);
      return;
    }
    const category = r.category ?? "";
    if (!category || category.length > 40) return wrong("category — назва категорії до 40 символів.");
    const key = category.toLowerCase();
    const cat = cats.get(key) ?? { key, nameUk: category, nameEn: "" };
    if (r.category_en) cat.nameEn ||= r.category_en;
    cats.set(key, cat);
    const mask = (column: "skin" | "concerns" | "badges", all: readonly string[]): number => {
      const asked = listOf(r[column]);
      const bad = asked.filter((x) => !all.includes(x));
      if (bad.length > 0) wrong(`${column} — невідоме «${bad.join(", ")}». Можна: ${all.join(", ")}.`);
      return toMask(all, asked.filter((x) => all.includes(x)));
    };
    items.set(code, {
      code,
      category: key,
      keywords: r.keywords ?? "",
      skus: [r.sku || null],
      form: {
        nameUk: r.name ?? "", nameEn: r.name_en ?? "",
        shortUk: r.short ?? "", shortEn: r.short_en ?? "",
        descUk: r.description || r.short || "", descEn: r.description_en || r.short_en || "",
        usageUk: r.usage ?? "", usageEn: r.usage_en ?? "",
        cautionsUk: r.cautions ?? "", cautionsEn: r.cautions_en ?? "",
        ingredients: componentsOf(r.components, r.components_en),
        skinTypes: mask("skin", SKIN_TYPES), concerns: mask("concerns", CONCERNS), badges: mask("badges", BADGES),
        visible: true,
        variants: [variant],
      },
    });
  });

  // The same rules as for a product typed in the admin part.
  for (const p of items.values()) {
    const r = saveProductSchema.safeParse({ ...p.form, categoryId: "c", version: null, images: [] });
    if (!r.success) for (const i of r.error.issues) errors.push(`Товар ${p.code}: поле ${i.path.join(".")} — завелике, порожнє або неправильне.`);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, categories: [...cats.values()], products: [...items.values()] };
}

export type ImportResult = { added: string[]; skipped: string[]; categories: number } | "has_orders";

/**
 * Without `add` the shop's products are replaced: only while nobody has ordered anything. With it the new codes are
 * added and those already in the shop are left as they are. One batch: all or nothing.
 */
export async function importCatalog(db: Db, tenantId: string, input: Extract<Parsed, { ok: true }>, o: { add: boolean; now: number }): Promise<ImportResult> {
  const one = async (q: SQL) => (await rawBatch(db, [q]))[0]!.results as Record<string, string | number>[];
  if (!o.add && (await one(sql`select 1 from orders where tenant_id = ${tenantId} limit 1`)).length > 0) return "has_orders";
  const old = o.add ? await one(sql`select id, name_uk as name, sort from categories where tenant_id = ${tenantId}`) : [];
  const there = new Set(o.add ? (await one(sql`select id from products where tenant_id = ${tenantId}`)).map((r) => String(r.id)) : []);
  const [{ last } = { last: 0 }] = o.add ? await one(sql`select coalesce(max(sort), 0) as last from products where tenant_id = ${tenantId}`) : [];

  const list = input.products.filter((p) => !there.has(`p_${p.code}`));
  const idOf = new Map(old.map((c) => [String(c.name).toLowerCase(), String(c.id)]));
  const sortFrom = Math.max(0, ...old.map((c) => Number(c.sort)));
  const newCats = input.categories
    .filter((c) => !idOf.has(c.key) && list.some((p) => p.category === c.key))
    .map((c, i) => {
      const n = sortFrom + i;
      const id = `c_${o.now.toString(36)}_${i + 1}`;
      idOf.set(c.key, id);
      return { tenantId, id, nameUk: c.nameUk, nameEn: c.nameEn, icon: CATEGORY_ICONS[n % CATEGORY_ICONS.length]!, tint: `c${(n % CATEGORY_TINTS) + 1}`, sort: n + 1 };
    });
  const rows = list.map(({ code, category, form: { variants: _, ingredients, ...f }, keywords }, i) => ({
    ...f,
    tenantId,
    id: `p_${code}`,
    categoryId: idOf.get(category)!,
    ingredients: JSON.stringify(ingredients),
    popularity: 0,
    sort: Number(last) + i + 1,
    searchText: searchText({ ...f, ingredients, keywords }),
    createdAt: o.now,
    updatedAt: o.now,
    version: 1,
  }));
  const sizes = list.flatMap((p) =>
    p.form.variants.map(({ id: _, was: __, ...v }, i) => ({
      ...v, tenantId, id: `v_${p.code}_${v.amount}${v.unit}`, productId: `p_${p.code}`, reserved: 0, sku: p.skus[i] ?? null, sort: i + 1,
      labelUk: `${v.amount} ${UNIT_LABEL[v.unit].uk}`, labelEn: `${v.amount} ${UNIT_LABEL[v.unit].en}`,
    })),
  );
  const wipe = o.add
    ? []
    : [
        ...["product_images", "variants", "products", "categories", "cart_items", "favorites"].map((t) => sql`delete from ${sql.raw(t)} where tenant_id = ${tenantId}`),
        // Banners and codes of the old catalog lead nowhere now.
        sql`delete from banners where tenant_id = ${tenantId} and (link like '/catalog/%' or link like '/product/%')`,
        sql`delete from promo_codes where tenant_id = ${tenantId} and category_id is not null`,
      ];
  await rawBatch(db, [...wipe, ...insertRows(categories, newCats), ...insertRows(products, rows), ...insertRows(variants, sizes)]);
  return { added: list.map((p) => p.code), skipped: input.products.filter((p) => there.has(`p_${p.code}`)).map((p) => p.code), categories: newCats.length };
}
