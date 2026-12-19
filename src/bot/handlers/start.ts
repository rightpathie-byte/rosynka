// /start → MSG-START for a new person, MSG-START-BACK for one we know (docs/04-flows.md F-B1).
import { InlineKeyboard, type Composer, type Context } from "grammy";
import type { Lang, Mode } from "../../../shared/types";
import { plural, t } from "../../core/i18n";
import { cartCount } from "../../db/repos/carts";
import { findCustomer } from "../../db/repos/customers";
import { customerOrders } from "../../db/repos/orders";
import { webAppUrl, type Env } from "../../env";
import { orderNo } from "../cards";
import { personOf, type Person } from "../person";
import { answerCommand, isCommandName } from "./commands";

/** MSG-START text (pure — tested). */
export function startText(lang: Lang, firstName: string, mode: Mode): string {
  const text = t(lang, "msg.start.text", { first_name: firstName });
  return mode === "demo" ? `${text}\n\n${t(lang, "msg.start.demo")}` : text;
}

/** MSG-START-BACK: the order on its way and the cart, if there are any. */
async function backText({ db, tenant, user }: Person): Promise<string> {
  const lines = [t(user.lang, "msg.start_back.text", { first_name: user.firstName })];
  const customer = await findCustomer(db, tenant.id, user.tgId);
  if (customer) {
    const [orders, n] = await Promise.all([customerOrders(db, tenant.id, customer.id, 5), cartCount(db, tenant.id, customer.id)]);
    const active = orders.find((o) => ["pending_payment", "new", "confirmed", "shipped"].includes(o.status));
    if (active) lines.push(t(user.lang, "msg.start_back.order", { order_no: orderNo(active.no, user.lang), status_short: t(user.lang, `order.status.${active.status}`).toLowerCase() }));
    if (n > 0) lines.push(plural(user.lang, "start.cart", n));
  }
  return lines.join("\n");
}

export function registerStart(bot: Composer<Context>, env: Env): void {
  bot.command("start", async (ctx) => {
    const person = await personOf(ctx, env);
    if (!person) return;
    // ?start=orders / mia: the same answer as the command (04-flows §1).
    if (isCommandName(ctx.match)) return answerCommand(ctx, env, person, ctx.match);
    const { user, known } = person;
    await ctx.reply(known ? await backText(person) : startText(user.lang, user.firstName, env.MODE), {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().webApp(t(user.lang, "msg.start.shop"), webAppUrl(env)),
    });
  });
}
