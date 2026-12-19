// «✅ Підтвердити» under MSG-ADM-NEW-ORDER (F-A2): the same move as in the admin part.
import type { Composer, Context } from "grammy";
import { formatTime } from "../../core/format";
import { ApiError } from "../../core/http/errors";
import { t } from "../../core/i18n";
import { moveOrder } from "../../data/moveOrder";
import { getOrder } from "../../db/repos/orders";
import type { Env } from "../../env";
import { orderNo, teamCard } from "../cards";
import { teamButtons, tellAbout } from "../notify";
import { personOf } from "../person";

export function registerAdmin(bot: Composer<Context>, env: Env): void {
  bot.callbackQuery(/^adm:confirm:([\w-]{1,48})$/, async (ctx) => {
    const person = await personOf(ctx, env);
    if (!person) return void (await ctx.answerCallbackQuery());
    const { db, tenant, user, role, now } = person;
    const { lang } = user;
    const say = (text: string) => ctx.answerCallbackQuery({ text, show_alert: true });
    // The demo's visitor gets the team's messages also while they look as a buyer.
    if (role === null && tenant.mode !== "demo") return void (await say(t(lang, "err.no_access")));
    let order = await getOrder(db, tenant.id, ctx.match[1]!);
    if (!order) return void (await say(t(lang, "err.no_access")));

    const tz = env.DEFAULT_TIMEZONE;
    let mine = false;
    if (order.status === "new") {
      try {
        order = await moveOrder(db, tenant, order, "confirmed", { actor: "staff", byTgId: user.tgId, now, tz });
        mine = true;
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "VERSION_CONFLICT") throw e;
        order = (await getOrder(db, tenant.id, order.id)) ?? order;
      }
    }
    // An old tap can't be answered any more; the order is confirmed and the buyer must be told anyway.
    if (mine) await ctx.answerCallbackQuery().catch(() => undefined);
    else await say(t(lang, "adm.already", { order_no: orderNo(order.no, lang), status: t(lang, `order.status.${order.status}`) }));
    const reply_markup = teamButtons(env, lang, order.id, false);
    // Telegram refuses to edit what is too old or already looks so.
    const edit = mine
      ? ctx.editMessageText(teamCard(order, tenant, lang, "new", { name: user.firstName, time: formatTime(now, tz, lang) }), { parse_mode: "HTML", reply_markup })
      : ctx.editMessageReplyMarkup({ reply_markup });
    await edit.catch(() => undefined);
    if (mine) await tellAbout(env, db, order, now);
  });
}
