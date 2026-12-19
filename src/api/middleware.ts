// initData → person → shop → role → DataSource (06-architecture §7.1), and the demo's allowance of changes.
import type { MiddlewareHandler } from "hono";
import { verifyInitData, type TelegramWebAppUser } from "../core/auth/initData";
import { clock } from "../core/clock";
import { CHANGE_COST, MAX_DEMO_CHANGES } from "../core/demo/budget";
import { ApiError, fail } from "../core/http/errors";
import { langFromTelegram } from "../core/i18n";
import { dataSourceFor } from "../data/source";
import { enterShop, type Visit } from "../data/tenant";
import { getDb } from "../db/client";
import { countDemoChanges } from "../db/repos/demo";
import type { AppEnv } from "./context";

async function personOf(header: string | undefined, botToken: string, now: number): Promise<TelegramWebAppUser> {
  const initData = /^tma (.+)$/.exec(header ?? "")?.[1];
  if (!initData) fail("UNAUTHORIZED");
  // Signed but broken JSON in `user` is not a person either.
  const r = await verifyInitData(initData, botToken, Math.floor(now / 1000)).catch(() => fail("UNAUTHORIZED"));
  if (!r.ok) fail(r.reason === "expired" ? "INIT_DATA_EXPIRED" : "UNAUTHORIZED");
  if (!Number.isSafeInteger(r.user.id) || typeof r.user.first_name !== "string") fail("UNAUTHORIZED");
  return r.user;
}

/** The developer's username without «@»; anything else than a username is as good as nothing. */
export const developerOf = (env: { MODE: string; CONTACT_TELEGRAM?: string }): string | null =>
  (env.MODE === "demo" && /^@?(\w{4,32})$/.exec(env.CONTACT_TELEGRAM?.trim() ?? "")?.[1]) || null;

export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const now = clock.now();
  const tz = c.env.DEFAULT_TIMEZONE;
  const person = await personOf(c.req.header("Authorization"), c.env.BOT_TOKEN, now);
  const db = getDb(c.env.DB);
  const profile = { tgId: person.id, firstName: person.first_name.slice(0, 64), username: person.username?.slice(0, 64) ?? null, lang: langFromTelegram(person.language_code) };
  let visit: Visit;
  try {
    visit = await enterShop(db, c.env, profile, now);
  } catch (e) {
    // No sandbox, no /me: the screen gets the developer's contact with the refusal.
    if (e instanceof ApiError && e.code === "DEMO_FULL") fail("DEMO_FULL", { developer: developerOf(c.env) });
    throw e;
  }
  c.set("ctx", { ...visit, db, source: dataSourceFor(db, visit.tenant, now, tz), now, tz });
  await next();
};

/** DM-08: nobody spends the demo's 100 000 written rows a day alone. */
export const demoBudget: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { db, tenant } = c.var.ctx;
  // A quote is a question that came as POST: it changes nothing.
  if (tenant.mode === "demo" && c.req.method !== "GET" && !c.req.path.endsWith("/quote")) {
    if (!(await countDemoChanges(db, tenant.id, CHANGE_COST.ordinary, MAX_DEMO_CHANGES))) fail("DEMO_LIMIT");
  }
  await next();
};
