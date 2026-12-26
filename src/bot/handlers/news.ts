// «Відписатися від новин» under every broadcast, and back; «Більше не нагадувати» under a cart reminder (F-B8).
import { InlineKeyboard, type Composer, type Context } from "grammy";
import { t } from "../../core/i18n";
import { ensureCustomer, setCustomer } from "../../db/repos/customers";
import type { Env } from "../../env";
import { personOf } from "../person";

export function registerNews(bot: Composer<Context>, env: Env): void {
  bot.callbackQuery("cart:remind:off", async (ctx) => {
    const person = await personOf(ctx, env);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!person) return;
    const { db, tenant, user, now } = person;
    await setCustomer(db, tenant.id, (await ensureCustomer(db, tenant.id, user, now)).id, { cartRemindOptIn: false });
    await ctx.reply(t(user.lang, "cart.remind.off"));
  });

  bot.callbackQuery(/^news:(on|off)$/, async (ctx) => {
    const person = await personOf(ctx, env);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!person) return;
    const { db, tenant, user, now } = person;
    const on = ctx.match[1] === "on";
    await setCustomer(db, tenant.id, (await ensureCustomer(db, tenant.id, user, now)).id, { newsOptIn: on });
    if (!on) return void (await ctx.reply(t(user.lang, "msg.unsub.text"), { reply_markup: new InlineKeyboard().text(t(user.lang, "btn.news_on"), "news:on") }));
    // Telegram refuses to edit what is too old.
    await ctx.editMessageText(t(user.lang, "news.on.text")).catch(() => undefined);
  });
}
