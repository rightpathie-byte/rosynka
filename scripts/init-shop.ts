// Production: creates the customer's shop in D1 (docs/06-architecture.md §4). Run once, after the migrations:
//   npm run init-shop              → the database on Cloudflare
//   npm run init-shop -- --local   → the local database of `npm run dev`
// Asks everything in the terminal. Any answer can be a flag instead: --name --owners --lang --preset; --yes skips the
// last question; --config <file> reads another wrangler config.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import type { AnyD1Database } from "drizzle-orm/d1";
import { getPlatformProxy, unstable_readConfig } from "wrangler";
import { createShop, newShopSchema, type NewShop } from "../src/data/newShop";
import { getDb } from "../src/db/client";
import { DEFAULT_PRESET } from "../src/presets";

const text = { type: "string" } as const;
const { values: flags } = parseArgs({
  options: {
    name: text,
    owners: text,
    lang: text,
    preset: { type: "string", default: DEFAULT_PRESET },
    config: { type: "string", default: "wrangler.jsonc" },
    local: { type: "boolean", default: false },
    yes: { type: "boolean", default: false },
  },
});

class Stop extends Error {}

const config = unstable_readConfig({ config: flags.config });
const d1 = config.d1_databases.find((d) => d.binding === "DB");

// Lines are read as a stream, not with rl.question(): several answers pasted at once are not lost.
const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
async function answer(question: string): Promise<string> {
  process.stdout.write(`${question}: `);
  const line = await lines.next();
  if (line.done) throw new Stop("Відповіді закінчилися. Нічого не створено.");
  return line.value.trim();
}

/** The flag, or the answer typed in the terminal; asks again until the schema accepts it. */
async function ask<K extends keyof NewShop>(key: K, question: string, parse: (raw: string) => unknown, hint: string): Promise<NewShop[K]> {
  const flag = flags[key];
  for (;;) {
    const res = newShopSchema.shape[key].safeParse(parse(flag?.trim() ?? (await answer(question))));
    if (res.success) return res.data as NewShop[K];
    console.log(`❌ ${hint}`);
    if (flag !== undefined) throw new Stop(`Виправте --${key} і запустіть ще раз.`);
  }
}

async function main(): Promise<void> {
  if (!d1?.database_id) throw new Stop(`У ${flags.config} немає бази D1 з binding "DB" і database_id.`);
  if (config.vars.MODE !== "production") throw new Stop(`У ${flags.config} стоїть MODE="${String(config.vars.MODE)}". Магазин створюється лише для MODE="production": у демо кожен відвідувач отримує свій.`);
  if (!flags.local && flags.config === "wrangler.jsonc") execFileSync(process.execPath, ["--import", "tsx", "scripts/check-account.ts"], { stdio: "inherit" });

  const where = flags.local ? "на цьому комп'ютері" : "на Cloudflare";
  console.log(`База: ${d1.database_name ?? d1.database_id} (${where})\n`);
  const shop: NewShop = {
    preset: await ask("preset", "Пресет", (s) => s, "Такого пресету немає."),
    name: await ask("name", "Назва магазину", (s) => s, "Від 1 до 60 символів."),
    owners: await ask("owners", "Telegram ID власників через кому (свій ID покаже @userinfobot)", (s) => s.split(",").map((x) => Number(x.trim())), "Лише числа через кому, без @."),
    lang: await ask("lang", "Мова повідомлень власнику, uk або en (Enter — uk)", (s) => s || "uk", "uk або en."),
  };
  console.log(`\nСтворюю: «${shop.name}», власників: ${new Set(shop.owners).size}, база ${where}.`);
  if (!flags.yes && !/^(так|т|yes|y)$/i.test(await answer("Усе правильно? (так/ні)"))) throw new Stop("Скасовано, нічого не створено.");

  // A config with the database only: nothing else of the Worker is started.
  mkdirSync(".wrangler", { recursive: true });
  const configPath = ".wrangler/init-shop.json";
  const { binding, database_id, database_name } = d1;
  writeFileSync(
    configPath,
    JSON.stringify({ name: config.name, account_id: config.account_id, compatibility_date: config.compatibility_date, d1_databases: [{ binding, database_id, database_name, remote: !flags.local }] }),
  );
  const proxy = await getPlatformProxy<{ DB: AnyD1Database }>({ configPath, remoteBindings: !flags.local, persist: { path: ".wrangler/state/v3" } });
  try {
    const { created, tenant } = await createShop(getDb(proxy.env.DB), shop, Date.now(), String(config.vars.DEFAULT_TIMEZONE));
    if (!created) throw new Stop(`У цій базі вже є магазин «${tenant.name}». Нічого не змінено.`);
    console.log(`✅ Магазин «${tenant.name}» створено з товарами пресету.`);
  } finally {
    await proxy.dispose();
    rmSync(configPath, { force: true });
  }
}

try {
  await main();
} catch (e) {
  const chain = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  if (e instanceof Stop) console.error(`❌ ${e.message}`);
  else if (chain.includes("no such table")) console.error(`❌ У базі немає таблиць. Спершу: npm run db:migrate:${flags.local ? "local" : "remote"}`);
  else console.error("❌ Не вдалося створити магазин:", e);
  process.exitCode = 1;
} finally {
  rl.close();
}
