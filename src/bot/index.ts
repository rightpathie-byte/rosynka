// The Telegram bot (grammY, webhook mode) — 06-architecture §8.2.
import { Bot } from "grammy";
import type { Env } from "../env";
import { registerCommands } from "./handlers/commands";
import { registerAdmin } from "./handlers/admin";
import { registerNews } from "./handlers/news";
import { registerText, type Later } from "./handlers/text";
import { registerStart } from "./handlers/start";

type BotInfo = NonNullable<ConstructorParameters<typeof Bot>[1]>["botInfo"];

/**
 * getMe answer built from config: saves one Telegram round trip on every webhook call.
 * The bot id is the part of the token before ":".
 */
function botInfoFromEnv(env: Pick<Env, "BOT_TOKEN" | "BOT_USERNAME">): BotInfo {
  return {
    id: Number(env.BOT_TOKEN.split(":")[0]) || 0,
    is_bot: true,
    first_name: "Rosynka",
    username: env.BOT_USERNAME,
    can_join_groups: false,
    can_read_all_group_messages: false,
    supports_inline_queries: false,
    can_connect_to_business: false,
    has_main_web_app: true,
  } as BotInfo;
}

/** `later` — for work the webhook does not wait for. */
export function createBot(env: Env, later: Later = async (work) => void (await work)): Bot {
  const bot = new Bot(env.BOT_TOKEN, {
    botInfo: botInfoFromEnv(env),
    client: env.TELEGRAM_API_ROOT ? { apiRoot: env.TELEGRAM_API_ROOT } : undefined,
  });
  // Only private chats with people: groups and channels get no answers.
  const people = bot.filter((ctx) => ctx.chat?.type === "private" && ctx.from !== undefined);
  registerStart(people, env);
  registerCommands(people, env);
  registerAdmin(people, env);
  registerNews(people, env);
  // The last one: whatever nobody above has taken.
  registerText(people, env, later);
  return bot;
}
