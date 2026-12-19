// Worker bindings and settings (docs/06-architecture.md §12) + small helpers built on them.
import type { Mode } from "../shared/types";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Workers AI (Mia, stage 8). Has no local version: calls from `wrangler dev` use the daily allowance too. */
  AI: Ai;
  /** Soft per-user limits (09-quality §3.4, wrangler.jsonc "ratelimits"). */
  RL_READ: RateLimit;
  RL_WRITE: RateLimit;
  RL_ADMIN: RateLimit;
  RL_AI: RateLimit;

  // vars (wrangler.jsonc)
  MODE: Mode;
  PUBLIC_URL: string;
  BOT_USERNAME: string;
  DEFAULT_TIMEZONE: string;
  CURRENCY: string;
  /** Production: Telegram ids of the owners, comma separated. */
  INITIAL_OWNER_IDS: string;
  PAYMENT_PROVIDER: string;
  /** Cloudflare account id, for the D1 usage in the developer's report. */
  CF_ACCOUNT_ID?: string;
  /** Demo: the one spreadsheet all sandboxes export to. Empty = no export. */
  DEMO_SHEET_ID?: string;
  /** Tests only: fake Telegram server. Empty = https://api.telegram.org. */
  TELEGRAM_API_ROOT: string;

  // secrets (.dev.vars / `wrangler secret put`)
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  /** Nova Poshta API key. Optional: the directories answer without it too (decision 81). */
  NP_API_KEY?: string;
  /** Tests only: fake Nova Poshta server. */
  NP_API_URL?: string;
  /** Demo: the developer's Telegram username for «Хочете такий магазин?». */
  CONTACT_TELEGRAM?: string;
  /** HMAC key of team invites. */
  LINK_SECRET?: string;
  /** plata by mono X-Token (a test one in the demo). */
  MONO_TOKEN?: string;
  /** Tests only: fake mono. */
  MONO_API_URL?: string;
  /** Google service account: the whole JSON key file, or only its private_key (then the e-mail goes separately). */
  GOOGLE_SA_KEY?: string;
  GOOGLE_SA_EMAIL?: string;
  /** Cloudflare API token «Account Analytics: Read». Without it the report has no D1 usage. */
  CF_ANALYTICS_TOKEN?: string;
}

/** Mini App address; `path` is a hash route such as "/cart". */
export function webAppUrl(env: Pick<Env, "PUBLIC_URL">, path = "/"): string {
  const base = env.PUBLIC_URL.replace(/\/+$/, "");
  return path === "/" ? `${base}/` : `${base}/#${path}`;
}

/** t.me link that opens the Mini App, optionally on a screen (04-flows §1 «Deep links»). */
export function miniAppLink(env: Pick<Env, "BOT_USERNAME">, param?: string): string {
  const base = `https://t.me/${env.BOT_USERNAME}`;
  return param ? `${base}?startapp=${encodeURIComponent(param)}` : base;
}
