// /shop, /orders, /mia, /help, /lang and the language buttons (docs/04-flows.md §1).
import { InlineKeyboard, type Composer, type Context } from "grammy";
import { LANGS, type Lang } from "../../../shared/constants";
import { t } from "../../core/i18n";
import { setUser } from "../../db/repos/users";
import { webAppUrl, type Env } from "../../env";
import { chipButtons } from "./text";
import { personOf, type Person } from "../person";

const NAMES = ["shop", "orders", "mia", "help", "lang", "admin"] as const;
type CommandName = (typeof NAMES)[number];

export const isCommandName = (s: unknown): s is CommandName => (NAMES as readonly unknown[]).includes(s);

export async function answerCommand(ctx: Context, env: Env, { user, tenant, role }: Person, name: CommandName): Promise<void> {
  const { lang } = user;
  const open = (label: string, path = "/") => new InlineKeyboard().webApp(label, webAppUrl(env, path));
  const reply = (text: string, reply_markup: InlineKeyboard) => ctx.reply(text, { parse_mode: "HTML", reply_markup });
  switch (name) {
    case "shop":
      await reply(t(lang, "msg.shop.text"), open(t(lang, "btn.shop")));
      return;
    case "orders":
      await reply(t(lang, "msg.orders.text"), open(t(lang, "btn.orders"), "/orders"));
      return;
    case "mia":
      await reply(t(lang, "bot.mia.hello", { shop_name: tenant.name }), chipButtons(env, lang));
      return;
    case "help":
      await reply(t(lang, "msg.help.text", { shop_name: tenant.name }), open(t(lang, "btn.help")).row().text(t(lang, "btn.human"), "ai:human"));
      return;
    case "admin":
      // Every visitor of the demo owns their sandbox, whoever's eyes they look through now.
      if (tenant.mode !== "demo" && role === null) return void (await ctx.reply(t(lang, "err.no_access")));
      await reply(t(lang, tenant.mode === "demo" ? "msg.admin.text" : "adm.enter.text"), open(t(lang, tenant.mode === "demo" ? "btn.admin.demo" : "btn.admin"), "/admin"));
      return;
    case "lang":
      await reply(t(lang, "msg.lang.text"), new InlineKeyboard().text(t(lang, "lang.uk"), "lang:uk").text(t(lang, "lang.en"), "lang:en"));
  }
}

export function registerCommands(bot: Composer<Context>, env: Env): void {
  for (const name of NAMES) {
    bot.command(name, async (ctx) => {
      const person = await personOf(ctx, env);
      if (person) await answerCommand(ctx, env, person, name);
    });
  }
  bot.callbackQuery(new RegExp(`^lang:(${LANGS.join("|")})$`), async (ctx) => {
    const lang = ctx.match[1] as Lang;
    const person = await personOf(ctx, env);
    await ctx.answerCallbackQuery();
    if (!person) return;
    await setUser(person.db, person.user.tgId, { lang });
    await ctx.editMessageText(t(lang, "msg.lang_ok.text"));
  });
}
