// What Mia can look up (07-ai §3.1). Nothing here changes anything.
import { CONCERNS, fromMask, KB_SECTIONS, SKIN_TYPES, toMask, type Lang } from "../../shared/constants";
import type { AdminOrder, Catalog, CatalogProduct, KbArticle, Product, Variant } from "../data/types";
import { formatDate, formatPrice } from "../core/format";
import { orderNo, deliveryLine } from "../bot/cards";
import { buildIndex, normalize, search } from "../shop/search";
import { available } from "../shop/stock";
import type { Tenant } from "../db/schema";
import { learn, type Facts } from "./guard";
import type { ToolCall, ToolSpec } from "./provider";

export const HANDOVER_REASONS = ["asked", "unknown", "complaint", "order_issue"] as const;
export type HandoverReason = (typeof HANDOVER_REASONS)[number];

export const TOOLS: readonly ToolSpec[] = [
  {
    name: "search_products",
    description: "Search the shop's catalog. Returns ids, prices and stock. Use the filters for a skin type or a concern, and query for a product name, an ingredient or a kind of product.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "1-3 key words in the customer's language, e.g. «ретиналь», «sunscreen». Empty if the filters are enough." },
        skin_type: { type: "string", enum: [...SKIN_TYPES] },
        concern: { type: "string", enum: [...CONCERNS] },
        category: { type: "string", description: "Category id from <shop>" },
        max_price: { type: "number", description: "In ₴" },
        in_stock_only: { type: "boolean", description: "true by default" },
      },
    },
  },
  { name: "get_product", description: "Full card of one product: description, how to use, ingredients, cautions, what it is combined with.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  {
    name: "get_kb",
    description: "The shop's own rules and tips: delivery, payment, returns, warranty, skincare, offers, about the shop.",
    parameters: { type: "object", properties: { section: { type: "string", enum: [...KB_SECTIONS] }, query: { type: "string" } } },
  },
  { name: "get_order", description: "Status and goods of this customer's own last order.", parameters: { type: "object", properties: {} } },
  { name: "handover", description: "Pass the chat to a human manager.", parameters: { type: "object", properties: { reason: { type: "string", enum: [...HANDOVER_REASONS] } }, required: ["reason"] } },
];

export interface ToolContext {
  catalog: Catalog;
  kb: readonly KbArticle[];
  tenant: Pick<Tenant, "settings">;
  lang: Lang;
  tz: string;
  /** 8, or 5 when the day's allowance is running out (§4.2). */
  maxProducts: number;
  facts: Facts;
  /** Ids the last successful search has given. */
  found: string[];
  product(id: string): Promise<Product | null>;
  /** The customer's own last order (AI-10). */
  lastOrder(): Promise<AdminOrder | null>;
}

const wrap = (v: unknown): string => `<tool_result>${JSON.stringify(v).replace(/<(?=\/?tool_result)/gi, "‹")}</tool_result>`;

const variantOf = (v: Variant, lang: Lang) => ({
  id: v.id,
  size: (lang === "en" && v.labelEn) || v.labelUk,
  price: formatPrice(v.price, lang),
  ...(v.oldPrice && v.oldPrice > v.price ? { old_price: formatPrice(v.oldPrice, lang), discount: `${Math.round((1 - v.price / v.oldPrice) * 100)}%` } : {}),
  stock: available(v),
});

function findProducts(ctx: ToolContext, args: Record<string, unknown>) {
  const { catalog, lang } = ctx;
  const text = typeof args.query === "string" ? args.query : "";
  const skin = SKIN_TYPES.find((s) => s === args.skin_type);
  const concern = CONCERNS.find((c) => c === args.concern);
  const named = normalize(String(args.category ?? ""));
  const category = named ? catalog.categories.find((c) => c.id === args.category || [c.nameUk, c.nameEn].some((x) => normalize(x) === named)) : undefined;
  const max = typeof args.max_price === "number" && args.max_price > 0 ? args.max_price * 100 : Infinity;
  const fits = (p: CatalogProduct) =>
    p.visible && (!skin || (p.skinTypes & toMask(SKIN_TYPES, [skin])) !== 0) && (!concern || (p.concerns & toMask(CONCERNS, [concern])) !== 0) && (!category || p.categoryId === category.id) && p.variants.some((v) => v.price <= max);

  const index = buildIndex(catalog);
  let found = search(index, text);
  // A model writes whole phrases: no product with every word → those with the most of them.
  if (found.length === 0 && text) {
    const hits = new Map<CatalogProduct, number>();
    for (const word of normalize(text).split(" ").filter((w) => w.length > 2)) for (const p of search(index, word)) hits.set(p, (hits.get(p) ?? 0) + 1);
    found = [...hits].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }
  const filtered = !!(skin || concern || category || max < Infinity);
  let list = (found.length > 0 ? found : filtered || !text ? [...catalog.products].sort((a, b) => b.popularity - a.popularity) : []).filter(fits);
  // The words were too narrow for the filters: the filters matter more.
  if (list.length === 0 && filtered) list = [...catalog.products].sort((a, b) => b.popularity - a.popularity).filter(fits);
  const inStock = (p: CatalogProduct) => p.variants.some((v) => available(v) > 0);
  const shown = (args.in_stock_only === false ? list : list.filter(inStock)).slice(0, ctx.maxProducts);
  if (shown.length > 0) ctx.found = shown.map((p) => p.id);
  const soldOut = list.filter((p) => !inStock(p) && !shown.includes(p)).slice(0, 3);
  const name = (p: CatalogProduct) => (lang === "en" ? p.nameEn : p.nameUk);
  return {
    products: shown.map((p) => ({ id: p.id, name: name(p), about: lang === "en" ? p.shortEn : p.shortUk, skin: fromMask(SKIN_TYPES, p.skinTypes), concerns: fromMask(CONCERNS, p.concerns), variants: p.variants.map((v) => variantOf(v, lang)) })),
    ...(soldOut.length > 0 ? { out_of_stock_now: soldOut.map(name) } : {}),
    ...(shown.length > 0 ? {} : { note: soldOut.length > 0 ? "the shop has it, but it is sold out now: say so, do not search for it again" : "nothing like this in the shop" }),
  };
}

const ORDER_STATUS: Record<AdminOrder["status"], string> = {
  pending_payment: "waiting for the online payment",
  new: "received, a manager will confirm it",
  confirmed: "confirmed, being packed (or ready at the pickup point)",
  shipped: "sent with Nova Poshta",
  completed: "received by the customer",
  cancelled: "cancelled",
  expired: "cancelled: it was not paid in time",
};

/** Text for the model; everything in it becomes a known fact for the guard. */
export async function runTool(ctx: ToolContext, call: ToolCall): Promise<string> {
  const result = await lookUp(ctx, call);
  const text = wrap(result);
  learn(ctx.facts, text);
  return text;
}

async function lookUp(ctx: ToolContext, { name, args }: ToolCall): Promise<unknown> {
  const { lang, kb } = ctx;
  const en = lang === "en";
  if (name === "search_products") return findProducts(ctx, args);
  if (name === "get_product") {
    const p = await ctx.product(String(args.id ?? ""));
    if (!p?.visible) return { error: "no such product; search again" };
    return {
      id: p.id,
      name: en ? p.nameEn : p.nameUk,
      description: (en ? p.descEn : p.descUk).slice(0, 700),
      usage: (en ? p.usageEn : p.usageUk).slice(0, 500),
      cautions: en ? p.cautionsEn : p.cautionsUk,
      ingredients: p.ingredients.map((i) => (en ? `${i.name_en}: ${i.role_en}` : `${i.name}: ${i.role_uk}`)),
      variants: p.variants.map((v) => variantOf(v, lang)),
    };
  }
  if (name === "get_kb") {
    const words = normalize(String(args.query ?? "")).split(" ").filter((w) => w.length > 2);
    const points = (a: KbArticle) => {
      const text = normalize(`${a.titleUk} ${a.titleEn} ${a.bodyUk} ${a.bodyEn}`);
      return (a.section === args.section ? 10 : 0) + words.filter((w) => text.includes(w.slice(0, 6))).length;
    };
    const found = kb.map((a) => ({ a, n: points(a) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).slice(0, 3);
    return found.length > 0 ? { articles: found.map(({ a }) => ({ title: (en && a.titleEn) || a.titleUk, text: (en && a.bodyEn) || a.bodyUk })) } : { articles: [], note: "nothing about this in the knowledge base" };
  }
  if (name === "get_order") {
    const o = await ctx.lastOrder();
    if (!o) return { note: "this customer has no orders" };
    return {
      number: orderNo(o.no, lang),
      made: formatDate(o.createdAt, ctx.tz, lang),
      status: ORDER_STATUS[o.status],
      goods: o.items.map((i) => `${en ? i.nameEn : i.nameUk} × ${i.qty}`),
      total: formatPrice(o.total, lang),
      delivery: deliveryLine(o, ctx.tenant, lang),
      ...(o.ttn ? { tracking_number: o.ttn } : {}),
    };
  }
  return { error: "no such tool" };
}
