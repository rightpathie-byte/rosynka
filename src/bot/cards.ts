// «Картка замовлення» (docs/04-flows.md §0): title, details in a quote, money and the next step below. Pure.
import { parseSettings, type Delivery, type Lang } from "../../shared/types";
import { formatDate, formatPrice } from "../core/format";
import { escapeHtml, plural, t } from "../core/i18n";
import { DAY_MS } from "../core/time";
import type { BuyerNews, TeamNews } from "../db/repos/jobs";
import type { AdminOrder } from "../data/types";
import type { Tenant } from "../db/schema";

/** Lines of goods before «… ще N товари». */
const SHOWN = 3;

export const orderNo = (no: number, lang: Lang): string => t(lang, "order.no", { no });

export function deliveryLine(order: Pick<AdminOrder, "delivery">, tenant: Pick<Tenant, "settings">, lang: Lang): string {
  const d = JSON.parse(order.delivery) as Delivery;
  if (d.type === "nova_poshta") return t(lang, "order.delivery.np", { city: d.city.name, warehouse: d.warehouse.name });
  const { pickup } = parseSettings(tenant.settings);
  return t(lang, "order.delivery.pickup", { pickup_address: (lang === "uk" ? pickup?.addressUk : pickup?.addressEn) ?? "" });
}

function itemLines(order: Pick<AdminOrder, "items">, lang: Lang): string[] {
  const lines = order.items.slice(0, SHOWN).map((i) => {
    const [name, label] = lang === "uk" ? [i.nameUk, i.labelUk] : [i.nameEn, i.labelEn];
    return t(lang, "order.item", { name: label ? `${name}, ${label}` : name, qty: i.qty });
  });
  const more = order.items.length - SHOWN;
  return more > 0 ? [...lines, plural(lang, "order.more", more)] : lines;
}

interface CardParts {
  title: string;
  /** First line of the quote. */
  head: string;
  bottom: string;
}

/** Texts are ready HTML: t() has escaped the values in them. */
function card(order: AdminOrder, tenant: Pick<Tenant, "settings">, lang: Lang, { title, head, bottom }: CardParts): string {
  return `<b>${title}</b>\n<blockquote>${[head, ...itemLines(order, lang), deliveryLine(order, tenant, lang)].join("\n")}</blockquote>\n${bottom}`;
}

/** Days a ready order waits at the pickup point (T-CHECKOUT «Зберігаємо 3 дні»). */
const PICKUP_DAYS = 3;

/** `{reason}`: request · out_of_stock · no_contact · other:<text>. */
function reasonText(reason: string | null, lang: Lang): string {
  if (reason === "out_of_stock" || reason === "no_contact") return t(lang, `order.reason.${reason}`);
  // t() escapes the value itself, and the whole line once more would show «&amp;».
  return reason?.startsWith("other:") ? t(lang, "order.reason.other").replace("{text}", () => reason.slice(6)) : t(lang, "order.reason.request");
}

/** `paid` — money has come by card: a cancelled order says when it returns. */
export function buyerCard(order: AdminOrder, tenant: Pick<Tenant, "settings" | "name">, lang: Lang, tz: string, news: BuyerNews, paid: boolean): string {
  const order_no = orderNo(order.no, lang);
  const total = formatPrice(order.total, lang);
  if (news === "too_late") return t(lang, "msg.order_too_late.text", { order_no, total });
  const { pickup } = parseSettings(tenant.settings);
  const bottom: Record<typeof news, () => string> = {
    new_cod: () => t(lang, "msg.order_new_cod.text", { total }),
    paid: () => t(lang, "order.news.paid", { total }),
    confirmed: () => t(lang, "msg.order_confirmed.text"),
    shipped: () => (order.ttn ? t(lang, "order.news.shipped", { ttn: order.ttn }) : ""),
    pickup_ready: () =>
      t(lang, "order.news.pickup_ready", {
        pickup_address: (lang === "uk" ? pickup?.addressUk : pickup?.addressEn) ?? "",
        pickup_hours: pickup ? `${pickup.hours.from}–${pickup.hours.to}` : "",
        date: formatDate(order.updatedAt + PICKUP_DAYS * DAY_MS, tz, lang),
      }),
    completed: () => t(lang, "msg.order_completed.text", { shop_name: tenant.name }),
    cancelled: () => [t(lang, "order.cancelled.reason", { reason: reasonText(order.cancelReason, lang) }), ...(paid ? [t(lang, "msg.order_cancelled.money")] : [])].join("\n"),
    expired: () => t(lang, "msg.order_expired.text"),
    refunded: () => t(lang, "msg.order_refunded.text", { amount: total }),
  };
  return card(order, tenant, lang, { title: t(lang, `msg.order_${news}.title`, { order_no }), head: `${order_no} · ${formatDate(order.createdAt, tz, lang)}`, bottom: bottom[news]() });
}

/** MSG-ADM-NEW-ORDER (`done`: somebody has confirmed it), or a money problem somebody has to look at (E-21, PAY-06). */
export function teamCard(order: AdminOrder, tenant: Pick<Tenant, "settings" | "mode">, lang: Lang, news: TeamNews, done?: { name: string; time: string }): string {
  const order_no = orderNo(order.no, lang);
  const total = formatPrice(order.total, lang);
  const demo = tenant.mode === "demo" ? `\n${t(lang, "demo.manager")}` : "";
  if (news !== "new") return t(lang, news === "mismatch" ? "adm.mismatch" : "msg.refund_failed.text", { order_no, total }) + demo;
  return card(order, tenant, lang, {
    title: t(lang, "adm.new_order.title", { order_no, total }),
    head: escapeHtml(`${order.contactName} · ${order.phone}`),
    bottom: t(lang, order.paymentMethod === "cod" ? "msg.adm_new_order.cod" : "msg.adm_new_order.paid") + (done ? `\n${t(lang, "adm.confirmed_by", { manager_name: done.name, time: done.time })}` : "") + demo,
  });
}
