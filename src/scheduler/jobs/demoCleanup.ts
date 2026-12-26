// DM-09: sandboxes nobody has opened for 3 days go with the visitor's name and phone. From 04:00 to 07:00 Kyiv time,
// three a minute: more than a full day of new ones, without a burst of writes.
import { fits, type Counter } from "../../core/jobs/budget";
import { logError } from "../../core/log";
import { DAY_MS, utcToLocal } from "../../core/time";
import type { Db } from "../../db/client";
import { deleteSandbox, idleSandboxes } from "../../db/repos/demo";
import type { Env } from "../../env";
import { DEFAULT_PRESET, getPreset } from "../../presets";

const IDLE_MS = 3 * DAY_MS;
export const PER_RUN = 3;

/** Sandboxes older than this go now; null = not the time. */
export function idleBefore(env: Pick<Env, "MODE" | "DEFAULT_TIMEZONE">, now: number): number | null {
  if (env.MODE !== "demo") return null;
  const { minute } = utcToLocal(now, env.DEFAULT_TIMEZONE);
  return minute >= 4 * 60 && minute < 7 * 60 ? now - IDLE_MS : null;
}

export async function cleanDemo(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  const before = idleBefore(env, now);
  if (before === null || !fits(counter, 1 + PER_RUN)) return;
  const promoIds = getPreset(DEFAULT_PRESET, now, env.DEFAULT_TIMEZONE).promos.map((p) => p.id);
  for (const s of await idleSandboxes(db, before, PER_RUN)) {
    try {
      await deleteSandbox(db, s.id, s.ownerTgId, promoIds, before);
    } catch (e) {
      logError("cron", e, { kind: "demoCleanup" }); // one broken sandbox does not keep the others
    }
  }
}
