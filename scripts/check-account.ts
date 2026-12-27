// Is Wrangler logged in to Rosynka's own Cloudflare account? Runs before every command that changes something on
// Cloudflare (npm run deploy, db:migrate:remote), and by itself as `npm run cf:check`. Changes nothing.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const expected = /"account_id"\s*:\s*"([0-9a-f]{32})"/.exec(readFileSync("wrangler.jsonc", "utf8"))?.[1];

function loggedInAccounts(): string[] {
  const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url).href);
  try {
    const out = execFileSync(process.execPath, [wrangler, "whoami", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const { accounts } = JSON.parse(out) as { accounts?: { id: string }[] };
    return (accounts ?? []).map((a) => a.id);
  } catch {
    return []; // logged out, or no connection
  }
}

const accounts = loggedInAccounts();
// The account's name contains the owner's e-mail, so only the id is printed.
if (!expected || !accounts.includes(expected)) {
  console.error(`❌ Cloudflare: ${accounts.length ? `вхід в інший акаунт (${accounts.join(", ")})` : "вхід не виконано або немає зв'язку"}.`);
  console.error(`   Потрібен акаунт з wrangler.jsonc: ${expected ?? "account_id не вказано у wrangler.jsonc"}. Нічого не змінено.`);
  console.error("   Увійти: npx wrangler logout, потім npx wrangler login --browser=false");
  process.exit(1);
}
console.log(`✅ Cloudflare: правильний акаунт (${expected})`);
