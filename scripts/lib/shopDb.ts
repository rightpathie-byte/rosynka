// The shop's D1 for scripts, on Cloudflare or on this computer. Nothing else of the Worker is started.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import type { AnyD1Database } from "drizzle-orm/d1";
import { getPlatformProxy, unstable_readConfig } from "wrangler";
import { getDb, type Db } from "../../src/db/client";

/** A mistake of the person, not of the program: only its text is shown. */
export class Stop extends Error {}

export const readConfig = (path: string) => unstable_readConfig({ config: path });
export type Config = ReturnType<typeof readConfig>;

/** The database of a real shop; stops for the demo, where every visitor has a shop of their own. */
export function shopDatabase(config: Config, path: string) {
  const d1 = config.d1_databases.find((d) => d.binding === "DB");
  if (!d1?.database_id) throw new Stop(`У ${path} немає бази D1 з binding "DB" і database_id.`);
  if (config.vars.MODE !== "production") throw new Stop(`У ${path} стоїть MODE="${String(config.vars.MODE)}". Це лише для MODE="production": у демо кожен відвідувач отримує свій магазин.`);
  return d1;
}

export const checkAccount = (): void => void execFileSync(process.execPath, ["--import", "tsx", "scripts/check-account.ts"], { stdio: "inherit" });

export const withDb = <T>(config: Config, path: string, local: boolean, run: (db: Db) => Promise<T>): Promise<T> => openD1(config, shopDatabase(config, path), local, run);

/** Any D1 of the config, the demo's too. */
export async function openD1<T>(config: Config, { binding, database_id, database_name }: Config["d1_databases"][number], local: boolean, run: (db: Db) => Promise<T>): Promise<T> {
  mkdirSync(".wrangler", { recursive: true });
  const configPath = `.wrangler/shop-db-${process.pid}.json`;
  writeFileSync(
    configPath,
    JSON.stringify({ name: config.name, account_id: config.account_id, compatibility_date: config.compatibility_date, d1_databases: [{ binding, database_id, database_name, remote: !local }] }),
  );
  try {
    const proxy = await getPlatformProxy<{ DB: AnyD1Database }>({ configPath, remoteBindings: !local, persist: { path: ".wrangler/state/v3" } });
    try {
      return await run(getDb(proxy.env.DB));
    } finally {
      await proxy.dispose();
    }
  } finally {
    rmSync(configPath, { force: true });
  }
}

/** A readable end of a script. */
export function report(e: unknown, what: string, local: boolean): void {
  const chain = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  if (e instanceof Stop) console.error(`❌ ${e.message}`);
  else if (chain.includes("no such table")) console.error(`❌ У базі немає таблиць. Спершу: npm run db:migrate:${local ? "local" : "remote"}`);
  else console.error(`❌ ${what}:`, e);
  process.exitCode = 1;
}
