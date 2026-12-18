// A complete Worker environment for tests. No test value is a real secret.
import type { Env } from "../../src/env";

export const BOT_TOKEN = "1000:test-token";
export const WEBHOOK_SECRET = "test-webhook-secret";

export function testEnv(over: Partial<Env> = {}): Env {
  const allow = { limit: async () => ({ success: true }) } as unknown as RateLimit;
  return {
    RL_READ: allow,
    RL_WRITE: allow,
    RL_ADMIN: allow,
    RL_AI: allow,
    MODE: "demo",
    PUBLIC_URL: "https://shop.test",
    BOT_USERNAME: "rosynka_bot",
    DEFAULT_TIMEZONE: "Europe/Kyiv",
    CURRENCY: "UAH",
    INITIAL_OWNER_IDS: "",
    PAYMENT_PROVIDER: "mono",
    // Never the real Telegram: a test that sends messages passes its own fake server.
    TELEGRAM_API_ROOT: "http://127.0.0.1:9",
    BOT_TOKEN,
    WEBHOOK_SECRET,
    ...over,
  } as Env;
}
