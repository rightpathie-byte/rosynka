// Production: the customer's products from a table, after init-shop.
//   npm run import-catalog -- products.csv            → replaces the preset's products (while there are no orders)
//   npm run import-catalog -- products.csv --add      → adds new codes, keeps the rest
//   … --check                                         → only checks the file
//   … --local                                         → the local database of `npm run dev`
// Columns and an example: examples/catalog.csv, README.md.
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { parseArgs } from "node:util";
import { importCatalog, parseCsv, readCatalog } from "../src/data/importCatalog";
import { findProductionTenant } from "../src/db/repos/tenants";
import { checkAccount, readConfig, report, shopDatabase, Stop, withDb } from "./lib/shopDb";

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: { add: { type: "boolean", default: false }, check: { type: "boolean", default: false }, local: { type: "boolean", default: false }, config: { type: "string", default: "wrangler.jsonc" } },
});

function readFile(path: string): Record<string, unknown>[] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new Stop(`Не можу прочитати файл ${path}.`);
  }
  if (text.includes("\uFFFD")) throw new Stop("Файл не в UTF-8. В Excel: «Зберегти як» → «CSV UTF-8».");
  if (extname(path).toLowerCase() !== ".json") return parseCsv(text);
  try {
    const list: unknown = JSON.parse(text);
    if (Array.isArray(list)) return list as Record<string, unknown>[];
  } catch {
    /* the message below */
  }
  throw new Stop("JSON має бути списком: [{ … }, { … }].");
}

try {
  const [path] = positionals;
  if (!path) throw new Stop("Вкажіть файл: npm run import-catalog -- products.csv");
  const parsed = readCatalog(readFile(path));
  if (!parsed.ok) throw new Stop(`У файлі є помилки, нічого не записано:\n${parsed.errors.slice(0, 30).map((e) => `   ${e}`).join("\n")}`);
  console.log(`Файл правильний: товарів ${parsed.products.length}, категорій ${parsed.categories.length}.`);
  if (!flags.check) {
    const config = readConfig(flags.config);
    shopDatabase(config, flags.config);
    if (!flags.local && flags.config === "wrangler.jsonc") checkAccount();
    await withDb(config, flags.config, flags.local, async (db) => {
      const shop = await findProductionTenant(db);
      if (!shop) throw new Stop("Магазину ще немає. Спершу: npm run init-shop");
      const r = await importCatalog(db, shop.id, parsed, { add: flags.add, now: Date.now() });
      if (r === "has_orders") throw new Stop("У магазині вже є замовлення, тож замінити каталог не можна. Щоб додати нові товари: --add");
      console.log(`✅ «${shop.name}»: додано товарів ${r.added.length}, категорій ${r.categories}.${r.skipped.length > 0 ? ` Уже були, не змінено: ${r.skipped.join(", ")}.` : ""}`);
      console.log("Фото додайте в адмінці: Товари → товар → Фото.");
    });
  }
} catch (e) {
  report(e, "Не вдалося імпортувати каталог", flags.local);
}
