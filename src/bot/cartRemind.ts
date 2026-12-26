// MSG-CART-REMIND (F-B8): once, two hours after the last change of a cart. And at once from the demo's settings.
import { InlineKeyboard } from "grammy";
import type { CartDto, Lang } from "../../shared/types";
import { formatPrice } from "../core/format";
import { t } from "../core/i18n";
import { fits, type Counter } from "../core/jobs/budget";
import { sendMessage, type SendResult } from "../core/telegram/send";
import { loadCart } from "../data/cart";
import { dataSourceFor } from "../data/source";
import type { Db } from "../db/client";
import { claimReminder, forgottenCarts } from "../db/repos/carts";
import { getCustomer } from "../db/repos/customers";
import { getTenant } from "../db/repos/tenants";
import type { Customer, Tenant } from "../db/schema";
import { webAppUrl, type Env } from "../env";
import { depsOf } from "./notify";

const PER_RUN = 3;
/** Claim, shop, buyer, the cart with its goods, the message. */
const REMIND_COST = 12;
/** «Бракує лише …»: up to this part of the sum free delivery starts from. */
const CLOSE = 0.4;

/** null = everything in the cart is gone: nothing to remind of. */
export function remindText(cart: CartDto, lang: Lang): string | null {
  const items = cart.items.filter((i) => i.available > 0);
  if (items.length === 0) return null;
  const total = items.reduce((sum, i) => sum + i.price * Math.min(i.qty, i.available), 0);
  const names = items.slice(0, 2).map((i) => (lang === "en" ? i.nameEn || i.nameUk : i.nameUk));
  const more = items.length > 2 ? t(lang, "cart.remind.more", { n: items.length - 2 }) : "";
  const text = t(lang, "cart.remind.text", { items: names.join(", "), more, total: formatPrice(total, lang) });
  const left = cart.totals.toFreeDelivery;
  const near = left !== null && left > 0 && left <= (left + total) * CLOSE;
  return near ? `${text}\n${t(lang, "msg.cart_remind.free", { amount: formatPrice(left, lang) })}` : text;
}

/** null = the cart is empty. */
export async function remindOf(env: Env, db: Db, tenant: Tenant, customer: Customer, lang: Lang, now: number): Promise<SendResult | null> {
  const { cart } = await loadCart(db, dataSourceFor(db, tenant, now, env.DEFAULT_TIMEZONE), tenant, customer, now);
  const text = remindText(cart, lang);
  if (text === null) return null;
  const reply_markup = new InlineKeyboard().webApp(t(lang, "btn.checkout"), webAppUrl(env, "/cart")).row().text(t(lang, "btn.remind_off"), "cart:remind:off");
  return sendMessage(depsOf(env, db), customer.tgId, text, { reply_markup });
}

/** Cron. A reminder is worth less than an order twice reminded of: the mark comes first, a failed message is not repeated. */
export async function remindCarts(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  if (!fits(counter, REMIND_COST)) return;
  for (const c of await forgottenCarts(db, now, PER_RUN)) {
    if (!fits(counter, REMIND_COST)) return;
    if (!(await claimReminder(db, c.tenantId, c.id, now))) continue;
    const [tenant, customer] = await Promise.all([getTenant(db, c.tenantId), getCustomer(db, c.tenantId, c.customerId)]);
    if (!tenant || !customer) continue;
    counter.n++;
    await remindOf(env, db, tenant, customer, c.lang, now);
  }
}
