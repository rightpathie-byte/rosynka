// Production: creates the customer's shop in D1 (docs/06-architecture.md §4). Run once, after the migrations:
//   npm run init-shop              → the database on Cloudflare
//   npm run init-shop -- --local   → the local database of `npm run dev`
// Asks everything in the terminal. Any answer can be a flag instead: --name --owners --lang --preset; --yes skips the
// last question; --config <file> reads another wrangler config.
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createShop, newShopSchema, type NewShop } from "../src/data/newShop";
import { DEFAULT_PRESET } from "../src/presets";
import { checkAccount, readConfig, report, shopDatabase, Stop, withDb } from "./lib/shopDb";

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

const config = readConfig(flags.config);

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
  const d1 = shopDatabase(config, flags.config);
  if (!flags.local && flags.config === "wrangler.jsonc") checkAccount();

  const named = String(config.vars.SHOP_NAME ?? "");
  const where = flags.local ? "на цьому комп'ютері" : "на Cloudflare";
  console.log(`База: ${d1.database_name ?? d1.database_id} (${where})\n`);
  const shop: NewShop = {
    preset: await ask("preset", "Пресет", (s) => s, "Такого пресету немає."),
    name: await ask("name", `Назва магазину (Enter — ${named})`, (s) => s || named, "Від 1 до 60 символів."),
    owners: await ask("owners", "Telegram ID власників через кому (свій ID покаже @userinfobot)", (s) => s.split(",").map((x) => Number(x.trim())), "Лише числа через кому, без @."),
    lang: await ask("lang", "Мова повідомлень власнику, uk або en (Enter — uk)", (s) => s || "uk", "uk або en."),
  };
  console.log(`\nСтворюю: «${shop.name}», власників: ${new Set(shop.owners).size}, база ${where}.`);
  if (!flags.yes && !/^(так|т|yes|y)$/i.test(await answer("Усе правильно? (так/ні)"))) throw new Stop("Скасовано, нічого не створено.");

  await withDb(config, flags.config, flags.local, async (db) => {
    const { created, tenant } = await createShop(db, shop, Date.now(), String(config.vars.DEFAULT_TIMEZONE));
    if (!created) throw new Stop(`У цій базі вже є магазин «${tenant.name}». Нічого не змінено.`);
    console.log(`✅ Магазин «${tenant.name}» створено з товарами пресету.`);
  });
}

try {
  await main();
} catch (e) {
  report(e, "Не вдалося створити магазин", flags.local);
} finally {
  rl.close();
}
