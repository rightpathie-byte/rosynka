// Uploaded photos (06-architecture §9): what the private channel keeps, and for which shop.
import { and, count, eq, gte } from "drizzle-orm";
import { inIds } from "../batch";
import type { Db } from "../client";
import { media } from "../schema";

export type Media = typeof media.$inferSelect;

export async function addMedia(db: Db, tenantId: string, row: Omit<Media, "tenantId">): Promise<void> {
  await db.insert(media).values({ ...row, tenantId });
}

/** Of this shop only: a photo of another one can't be put on a product. */
export async function mediaOf(db: Db, tenantId: string, ids: readonly string[]): Promise<Media[]> {
  return ids.length === 0 ? [] : db.select().from(media).where(and(eq(media.tenantId, tenantId), inIds(media.id, ids)));
}

export async function uploadsSince(db: Db, tenantId: string, since: number): Promise<number> {
  return (await db.select({ n: count() }).from(media).where(and(eq(media.tenantId, tenantId), gte(media.createdAt, since))).get())?.n ?? 0;
}

/** For the address of a picture: it has no person and no shop in it. */
export async function findMedia(db: Db, id: string): Promise<Media | null> {
  return (await db.select().from(media).where(eq(media.id, id)).get()) ?? null;
}
