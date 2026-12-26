// Promo codes, knowledge base and banners in D1.
import { and, asc, eq, getTableColumns, notInArray, sql, type SQL } from "drizzle-orm";
import type { Banner, KbArticle, PromoCode } from "../../data/types";
import { inIds, insertRows } from "../batch";
import type { Db } from "../client";
import { banners, kbArticles, orders, promoCodes, promoUses } from "../schema";

const { tenantId: _p, ...promoColumns } = getTableColumns(promoCodes);
const { tenantId: _k, ...kbColumns } = getTableColumns(kbArticles);
const { tenantId: _b, ...bannerColumns } = getTableColumns(banners);

export async function readPromos(db: Db, tenantId: string): Promise<PromoCode[]> {
  return db.select(promoColumns).from(promoCodes).where(eq(promoCodes.tenantId, tenantId)).orderBy(asc(promoCodes.createdAt), asc(promoCodes.code));
}

export async function readKb(db: Db, tenantId: string): Promise<KbArticle[]> {
  return db.select(kbColumns).from(kbArticles).where(eq(kbArticles.tenantId, tenantId)).orderBy(asc(kbArticles.section), asc(kbArticles.id));
}

export async function readBanners(db: Db, tenantId: string): Promise<Banner[]> {
  return db.select(bannerColumns).from(banners).where(eq(banners.tenantId, tenantId)).orderBy(asc(banners.sort));
}

/** Orders that used the code, for «один раз на покупця». */
export async function customerPromoUses(db: Db, tenantId: string, promoId: string, customerId: string): Promise<number> {
  const row = await db
    .select({ n: sql<number>`count(*)` })
    .from(promoUses)
    .where(and(eq(promoUses.promoId, promoId), eq(promoUses.customerId, customerId), eq(promoUses.tenantId, tenantId)))
    .get();
  return row?.n ?? 0;
}

/** A code is used when its order becomes `new` (PM-07). `used_count` exists only where the codes live in D1. */
export function usePromoSql(tenantId: string, code: string, promoId: string, customerId: string, orderId: string, now: number): SQL[] {
  return [
    sql`insert into promo_uses (tenant_id, promo_id, customer_id, order_id, at) values (${tenantId}, ${promoId}, ${customerId}, ${orderId}, ${now}) on conflict do nothing`,
    sql`update promo_codes set used_count = used_count + 1 where tenant_id = ${tenantId} and code = ${code}`,
  ];
}

/**
 * The order was cancelled: its code is the buyer's again. `presetPromoId` — the code's id while the demo's codes are not
 * in D1. The first statement reads the use that the second one removes.
 */
export function freePromoSql(tenantId: string, code: string, presetPromoId: string | undefined, orderId: string): SQL[] {
  return [
    sql`update promo_codes set used_count = used_count - 1 where tenant_id = ${tenantId} and code = ${code} and used_count > 0
      and exists (select 1 from promo_uses u where u.promo_id = promo_codes.id and u.order_id = ${orderId})`,
    sql`delete from promo_uses where order_id = ${orderId} and tenant_id = ${tenantId}
      and promo_id in (select id from promo_codes where tenant_id = ${tenantId} and code = ${code} union all select ${presetPromoId ?? ""})`,
  ];
}

/** Orders taken with each code: how many and for how much (A-04). */
export async function promoSums(db: Db, tenantId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: promoUses.promoId, sum: sql<number>`sum(${orders.total})` })
    .from(promoUses)
    .innerJoin(orders, eq(orders.id, promoUses.orderId))
    .where(and(eq(orders.tenantId, tenantId), eq(promoUses.tenantId, tenantId), notInArray(orders.status, ["pending_payment", "cancelled", "expired"])))
    .groupBy(promoUses.promoId);
  return new Map(rows.map((r) => [r.id, r.sum]));
}

type PromoRow = Omit<typeof promoCodes.$inferSelect, "tenantId" | "usedCount" | "createdAt">;

export const insertPromoSql = (tenantId: string, p: PromoRow, now: number): SQL[] => insertRows(promoCodes, [{ ...p, tenantId, usedCount: 0, createdAt: now }]);

export const updatePromoSql = (tenantId: string, p: PromoRow): SQL =>
  sql`update promo_codes set code = ${p.code}, type = ${p.type}, value = ${p.value}, min_total = ${p.minTotal}, category_id = ${p.categoryId}, valid_until = ${p.validUntil}, max_uses = ${p.maxUses},
    once_per_customer = ${p.oncePerCustomer ? 1 : 0}, active = ${p.active ? 1 : 0} where tenant_id = ${tenantId} and id = ${p.id}`;

/** One that was used stays: orders and the statistics know it. */
export const deletePromoSql = (tenantId: string, promoId: string): SQL =>
  sql`delete from promo_codes where tenant_id = ${tenantId} and id = ${promoId} and used_count = 0 and not exists (select 1 from orders where tenant_id = ${tenantId} and promo_code = promo_codes.code)`;

/** Another code with the same letters. */
export const codeTaken = (e: unknown): boolean => /UNIQUE constraint failed: promo_codes/.test(e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : "");

export const insertBannerSql = (tenantId: string, b: Banner): SQL[] => insertRows(banners, [{ ...b, tenantId }]);
export const updateBannerSql = (tenantId: string, b: Omit<Banner, "sort">): SQL =>
  sql`update banners set image = ${b.image}, title_uk = ${b.titleUk}, title_en = ${b.titleEn}, link = ${b.link} where tenant_id = ${tenantId} and id = ${b.id}`;
export const deleteBannerSql = (tenantId: string, bannerId: string): SQL => sql`delete from banners where tenant_id = ${tenantId} and id = ${bannerId}`;
export const orderBannersSql = (tenantId: string, ids: readonly string[]): SQL => {
  const place = sql`(select key + 1 from json_each(${JSON.stringify(ids)}) where value = banners.id)`;
  return sql`update banners set sort = ${place} where tenant_id = ${tenantId} and ${place} is not null and sort <> ${place}`;
};

export const insertKbSql = (tenantId: string, a: KbArticle): SQL[] => insertRows(kbArticles, [{ ...a, tenantId }]);
/** Changes nothing when somebody else has saved the article since it was opened. */
export const updateKbSql = (tenantId: string, a: KbArticle): SQL =>
  sql`update kb_articles set section = ${a.section}, title_uk = ${a.titleUk}, title_en = ${a.titleEn}, body_uk = ${a.bodyUk}, body_en = ${a.bodyEn}, visible = ${a.visible ? 1 : 0}, updated_at = ${a.updatedAt}, version = version + 1
    where tenant_id = ${tenantId} and id = ${a.id} and version = ${a.version}`;
export const deleteKbSql = (tenantId: string, articleId: string): SQL => sql`delete from kb_articles where tenant_id = ${tenantId} and id = ${articleId}`;

/** Demo: uses of the preset's codes, which have no row with a counter. Through the shop's orders: ids repeat in every sandbox. */
export async function promoUseCounts(db: Db, tenantId: string, promoIds: readonly string[]): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: promoUses.promoId, n: sql<number>`count(*)` })
    .from(orders)
    .innerJoin(promoUses, and(eq(promoUses.orderId, orders.id), inIds(promoUses.promoId, promoIds)))
    .where(eq(orders.tenantId, tenantId))
    .groupBy(promoUses.promoId);
  return new Map(rows.map((r) => [r.id, r.n]));
}
