// «Обране» (B-06).
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../client";
import { favorites } from "../schema";

/** Product ids, the latest first. */
export async function listFavorites(db: Db, tenantId: string, customerId: string): Promise<string[]> {
  const rows = await db
    .select({ id: favorites.productId })
    .from(favorites)
    .where(and(eq(favorites.tenantId, tenantId), eq(favorites.customerId, customerId)))
    .orderBy(desc(favorites.createdAt), favorites.productId);
  return rows.map((r) => r.id);
}

export async function addFavorite(db: Db, tenantId: string, customerId: string, productId: string, now: number): Promise<void> {
  await db.insert(favorites).values({ tenantId, customerId, productId, createdAt: now }).onConflictDoNothing();
}

export async function removeFavorite(db: Db, tenantId: string, customerId: string, productId: string): Promise<void> {
  await db.delete(favorites).where(and(eq(favorites.tenantId, tenantId), eq(favorites.customerId, customerId), eq(favorites.productId, productId)));
}
