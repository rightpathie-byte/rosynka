// Invitation links (AC-08): t.me/<bot>?start=inv_<token>_<signature>. Telegram allows 64 characters after «start=».
import { hmacSha256, randomToken, safeEqual, toHex } from "../core/crypto";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { addInvite, takeInviteSql } from "../db/repos/team";

export const INVITE_MS = 24 * 60 * 60 * 1000;

/** The shop is a part of what is signed: a token of one shop is nothing in another. */
const sign = async (secret: string, tenantId: string, token: string): Promise<string> => toHex(await hmacSha256(secret, `invite:${tenantId}:${token}`)).slice(0, 32);

export async function createInvite(db: Db, tenantId: string, createdBy: number, secret: string, now: number): Promise<string> {
  const token = randomToken(12);
  await addInvite(db, tenantId, { token, createdBy, expiresAt: now + INVITE_MS });
  return `inv_${token}_${await sign(secret, tenantId, token)}`;
}

/** false = forged, used, or older than a day. */
export async function acceptInvite(db: Db, tenantId: string, tgId: number, param: string, secret: string | undefined, now: number): Promise<boolean> {
  const m = /^inv_([0-9a-f]{24})_([0-9a-f]{32})$/.exec(param);
  if (!m || !secret || !safeEqual(m[2]!, await sign(secret, tenantId, m[1]!))) return false;
  const [taken] = await rawBatch(db, takeInviteSql(tenantId, m[1]!, tgId, now));
  return taken?.meta.changes === 1;
}
