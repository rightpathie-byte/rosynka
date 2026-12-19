// Telegram users. GLOBAL table: one row per person across all shops, so these functions take tgId, not tenantId.
import { eq, sql, type SQL } from "drizzle-orm";
import type { Lang } from "../../../shared/types";
import { insertRows } from "../batch";
import type { Db } from "../client";
import { users, type User } from "../schema";
import { TOUCH_INTERVAL_MS } from "./tenants";

export interface TgProfile {
  tgId: number;
  firstName: string;
  username: string | null;
  /** Used only for a new person; later their own choice wins. */
  lang: Lang;
}

export async function getUser(db: Db, tgId: number): Promise<User | null> {
  return (await db.select().from(users).where(eq(users.tgId, tgId)).get()) ?? null;
}

/** A person the bot already knows is left as is. */
export function insertUser(p: TgProfile, now: number): SQL[] {
  return insertRows(users, [{ ...p, botBlocked: false, onboarded: false, createdAt: now, lastSeenAt: now }], { onConflict: sql`on conflict do nothing` });
}

/** The person's own settings: language, «onboarding seen», «blocked the bot». */
export async function setUser(db: Db, tgId: number, set: Partial<Pick<User, "lang" | "onboarded" | "botBlocked">>): Promise<void> {
  await db.update(users).set(set).where(eq(users.tgId, tgId));
}

/** Takes over a changed Telegram name; otherwise writes at most once an hour. Returns the row as it is now. */
export async function refreshUser(db: Db, user: User, p: TgProfile, now: number): Promise<User> {
  const renamed = user.firstName !== p.firstName || user.username !== p.username;
  if (!renamed && user.lastSeenAt >= now - TOUCH_INTERVAL_MS) return user;
  const set = { firstName: p.firstName, username: p.username, lastSeenAt: now };
  await db.update(users).set(set).where(eq(users.tgId, user.tgId));
  return { ...user, ...set };
}
