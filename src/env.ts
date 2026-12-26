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
  /** Mia's model (07-ai §2): workers-ai (default) · anthropic · openai (any compatible API). */
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  /** Another address of a paid API. */
  AI_API_URL?: string;
  /** Paid APIs: $ a month, 10 by default. */
  AI_MONTHLY_BUDGET_USD?: string;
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
  /** The private channel where uploaded photos are kept; the bot is its admin. Empty = no uploads. */
  MEDIA_CHAT_ID?: string;
  /** Key of the paid AI API; Workers AI needs none. */
  AI_API_KEY?: string;
  /** HMAC key of team invites. */
  LINK_SECRET?: string;
  /** plata by mono X-Token (a test one in the demo). */
  MONO_TOKEN?: string;
  /** Tests only: fake mono. */
  MONO_API_URL?: string;
  /** Google service account: the whole JSON key file, or only its private_key (then the e-mail goes separately). */
  GOOGLE_SA_KEY?: string;
  GOOGLE_SA_EMAIL?: string;
  /** Who gets the daily report (a Telegram id). Empty = nobody. */
  DEV_TELEGRAM_ID?: string;
  /** Cloudflare API token «Account Analytics: Read». Without it the report has no D1 usage. */
  CF_ANALYTICS_TOKEN?: string;
}

/** Mini App address; `path` is a hash route such as "/cart". */
export function webAppUrl(env: Pick<Env, "PUBLIC_URL">, path = "/"): string {
  const base = env.PUBLIC_URL.replace(/\/+$/, "");
  return path === "/" ? `${base}/` : `${base}/#${path}`;
}

/** The same with the broadcast it was opened from: the app reports the visit (F-A8). */
export const broadcastUrl = (env: Pick<Env, "PUBLIC_URL">, id: string, path: string): string => `${env.PUBLIC_URL.replace(/\/+$/, "")}/?b=${id}${path === "/" ? "" : `#${path}`}`;

/** t.me link that opens the Mini App, optionally on a screen (04-flows §1 «Deep links»). */
export function miniAppLink(env: Pick<Env, "BOT_USERNAME">, param?: string): string {
  const base = `https://t.me/${env.BOT_USERNAME}`;
  return param ? `${base}?startapp=${encodeURIComponent(param)}` : base;
}

/** The developer's username without «@»; anything else than a username is as good as nothing. */
export const developerOf = (env: { MODE: string; CONTACT_TELEGRAM?: string }): string | null =>
  (env.MODE === "demo" && /^@?(\w{4,32})$/.exec(env.CONTACT_TELEGRAM?.trim() ?? "")?.[1]) || null;
