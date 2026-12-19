// Who writes to the bot and which shop they are in: the same entry as the Mini App's API.
import type { Context } from "grammy";
import { clock } from "../core/clock";
import { ApiError } from "../core/http/errors";
import { langFromTelegram, t } from "../core/i18n";
import { enterShop, type Visit } from "../data/tenant";
import { getDb, type Db } from "../db/client";
import { getUser, setUser } from "../db/repos/users";
import type { Env } from "../env";

export interface Person extends Visit {
  db: Db;
  now: number;
  /** The person has been here before this message. */
  known: boolean;
}

/** null = no free sandbox today; the person has already been told (E-DEMO-FULL). */
export async function personOf(ctx: Context, env: Env): Promise<Person | null> {
  const from = ctx.from!;
  const db = getDb(env.DB);
  const now = clock.now();
  const lang = langFromTelegram(from.language_code);
  const known = (await getUser(db, from.id)) !== null;
  try {
    const visit = await enterShop(db, env, { tgId: from.id, firstName: from.first_name.slice(0, 64), username: from.username ?? null, lang }, now);
    // They write to the bot again, so it is not blocked any more.
    if (visit.user.botBlocked) await setUser(db, from.id, { botBlocked: false });
    return { ...visit, db, now, known };
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== "DEMO_FULL") throw e;
    await ctx.reply(t(lang, "demo.full"));
    return null;
  }
}
