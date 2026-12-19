// Which shop a Telegram user is in — for the Mini App's API and the bot (stage 3).
// Demo: the visitor's own sandbox, made at the first contact (F-D1). Production: the one shop.
import type { Role } from "../../shared/types";
import { effectiveRole } from "../core/auth/roles";
import { MAX_SANDBOXES_PER_DAY } from "../core/demo/budget";
import { demoDayOf } from "../core/demo/day";
import { fail } from "../core/http/errors";
import { newId } from "../core/ids";
import { DAY_MINUTES, MINUTE_MS } from "../core/time";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { insertSandbox } from "../db/repos/demo";
import { findDemoTenant, findProductionTenant, memberRole, TOUCH_INTERVAL_MS, touchTenant } from "../db/repos/tenants";
import { getUser, insertUser, refreshUser, type TgProfile } from "../db/repos/users";
import type { Tenant, User } from "../db/schema";
import type { Env } from "../env";
import { DEFAULT_PRESET, getPreset } from "../presets";

const DAY_MS = DAY_MINUTES * MINUTE_MS;

export interface Visit {
  user: User;
  tenant: Tenant;
  /** null = a buyer. */
  role: Role | null;
}

type EntryEnv = Pick<Env, "MODE" | "DEFAULT_TIMEZONE" | "INITIAL_OWNER_IDS">;

async function createSandbox(db: Db, env: EntryEnv, profile: TgProfile, now: number, limit: number): Promise<Tenant> {
  const tz = env.DEFAULT_TIMEZONE;
  const preset = getPreset(DEFAULT_PRESET, now, tz);
  await insertSandbox(
    db,
    newId(),
    {
      mode: "demo",
      ownerTgId: profile.tgId,
      preset: preset.id,
      name: preset.name,
      settings: JSON.stringify(preset.settings),
      materialized: 0,
      seed: 1 + Math.floor(Math.random() * 2_147_483_646),
      demoDay: demoDayOf(now, tz),
      demoView: "buyer",
      demoChanges: 0,
      sheetsId: null,
      lastActiveAt: now,
      createdAt: now,
    },
    // The day of D1's limits starts at 00:00 UTC.
    { dayStart: now - (now % DAY_MS), limit, userSql: insertUser(profile, now) },
  );
  return (await findDemoTenant(db, profile.tgId)) ?? fail("DEMO_FULL");
}

/** The person, their shop and their role. The first demo visit writes 7 rows (DM-01), an ordinary one none. */
export async function enterShop(db: Db, env: EntryEnv, profile: TgProfile, now: number, sandboxLimit = MAX_SANDBOXES_PER_DAY): Promise<Visit> {
  const demo = env.MODE === "demo";
  const [known, found] = await Promise.all([getUser(db, profile.tgId), demo ? findDemoTenant(db, profile.tgId) : findProductionTenant(db)]);
  if (!found && !demo) throw new Error("No shop in the database: run init-shop");

  const tenant = found ?? (await createSandbox(db, env, profile, now, sandboxLimit));
  if (!known && found) await rawBatch(db, insertUser(profile, now));
  const user = known ? await refreshUser(db, known, profile, now) : await getUser(db, profile.tgId);
  if (!user) throw new Error("enterShop: user missing after insert");
  if (tenant.lastActiveAt < now - TOUCH_INTERVAL_MS) await touchTenant(db, tenant.id, now);

  const role = effectiveRole(tenant, await memberRole(db, tenant.id, user.tgId), user.tgId, env.INITIAL_OWNER_IDS);
  return { user, tenant, role };
}
