// Promo codes, knowledge base and banners in D1.
import { and, asc, eq, getTableColumns, sql, type SQL } from "drizzle-orm";
import type { Banner, KbArticle, PromoCode } from "../../data/types";
import { inIds } from "../batch";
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
