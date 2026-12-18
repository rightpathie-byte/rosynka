// /start → MSG-START (docs/04-flows.md F-B1).
import { InlineKeyboard, type Composer, type Context } from "grammy";
import type { Lang, Mode } from "../../../shared/types";
import { langFromTelegram, t } from "../../core/i18n";
import { webAppUrl, type Env } from "../../env";

/** MSG-START text (pure — tested). */
export function startText(lang: Lang, firstName: string, mode: Mode): string {
  const text = t(lang, "msg.start.text", { first_name: firstName });
  return mode === "demo" ? `${text}\n\n${t(lang, "msg.start.demo")}` : text;
}

export function registerStart(bot: Composer<Context>, env: Env): void {
  bot.command("start", async (ctx) => {
    const lang = langFromTelegram(ctx.from?.language_code);
    await ctx.reply(startText(lang, ctx.from?.first_name ?? "", env.MODE), {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().webApp(t(lang, "msg.start.shop"), webAppUrl(env)),
    });
  });
}
