// Everything that is not a command (AI-02, F-AI2, F-AI3): a manager's reply → the buyer; a chat the team has → the
// team; the rest → Mia. Mia answers after the webhook has: Telegram would send a slow update again.
import { InlineKeyboard, type Composer, type Context } from "grammy";
import { staticImage } from "../../../shared/constants";
import type { MiaPick } from "../../../shared/types";
import { CHIPS, talk, type TalkCtx } from "../../ai/talk";
import { formatPrice } from "../../core/format";
import { escapeHtml, t, type TextKey } from "../../core/i18n";
import { logError } from "../../core/log";
import { sendMessage, sendPhoto } from "../../core/telegram/send";
import { dataSourceFor } from "../../data/source";
import type { CatalogProduct } from "../../data/types";
import { setCartItem, getCart } from "../../db/repos/carts";
import { ensureCustomer } from "../../db/repos/customers";
import { dialogOfMessage, getDialog, openDialog } from "../../db/repos/mia";
import { memberRole } from "../../db/repos/tenants";
import { webAppUrl, type Env } from "../../env";
import { available } from "../../shop/stock";
import { handOver, managerReply, relay, release, tellHandover, type TeamCtx } from "../handover";
import { depsOf } from "../notify";
import { personOf, type Person } from "../person";

export type Later = (work: Promise<unknown>) => Promise<void>;

/** «друкує…» goes out by itself after 5 s. */
const TYPING_MS = 4000;
/** MSG-AI-SLOW. */
const SLOW_MS = 10_000;
/** The webhook's extra time is 30 s. */
const PATIENCE_MS = 26_000;
const MAX_CARDS = 3;

const talkCtx = async (env: Env, p: Person): Promise<TalkCtx> => {
  const tz = env.DEFAULT_TIMEZONE;
  return { env, db: p.db, source: dataSourceFor(p.db, p.tenant, p.now, tz), tenant: p.tenant, user: p.user, customer: await ensureCustomer(p.db, p.tenant.id, p.user, p.now), now: p.now, tz };
};
const teamCtx = (env: Env, p: Person): TeamCtx => ({ env, db: p.db, tenant: p.tenant, now: p.now, tz: env.DEFAULT_TIMEZONE });
const deps = (env: Env, p: Person) => depsOf(env, p.db);

/** One recommended product: photo, price, «+ У кошик» (F-AI2). */
async function sendCard(env: Env, p: Person, product: CatalogProduct, variantId: string): Promise<void> {
  const { lang, tgId } = p.user;
  const v = product.variants.find((x) => x.id === variantId) ?? product.variants[0]!;
  const left = available(v);
  const [name, label, about] = lang === "uk" ? [product.nameUk, v.labelUk, product.shortUk] : [product.nameEn, v.labelEn, product.shortEn];
  const stock = left === 0 ? ` · ${t(lang, "chat.sold_out")}` : left <= 3 ? ` · ${t(lang, "chat.left", { n: left })}` : "";
  const text = `<b>${escapeHtml(name)}</b> · ${escapeHtml(label)}\n${escapeHtml(about)}\n${formatPrice(v.price, lang)}${stock}`;
  const kb = new InlineKeyboard();
  if (left > 0) kb.text(t(lang, "btn.add"), `cart:add:${v.id}`);
  kb.webApp(t(lang, "btn.more"), webAppUrl(env, `/product/${product.id}`));
  const src = product.images[0]?.src;
  if (src) await sendPhoto(deps(env, p), tgId, `${env.PUBLIC_URL.replace(/\/+$/, "")}${staticImage(src, 800)}`, text, { reply_markup: kb });
  else await sendMessage(deps(env, p), tgId, text, { reply_markup: kb });
}

async function answerInBot(env: Env, p: Person, text: string, tgMessageId: number | undefined): Promise<void> {
  const { lang, tgId } = p.user;
  const d = deps(env, p);
  const say = (key: TextKey, keyboard?: InlineKeyboard) => sendMessage(d, tgId, t(lang, key), { reply_markup: keyboard });
  const human = () => new InlineKeyboard().text(t(lang, "btn.human"), "ai:human");
  const typing = () => d.api.sendChatAction(tgId, "typing").then(() => undefined, () => undefined);
  await typing();
  const timers = [setInterval(typing, TYPING_MS), setTimeout(() => void say("msg.ai_slow.text"), SLOW_MS)];
  try {
    const ctx = await talkCtx(env, p);
    const r = await talk(ctx, { text, channel: "bot", tgMessageId, signal: AbortSignal.timeout(PATIENCE_MS) });
    const team = teamCtx(env, p);
    if (r.kind === "human") return await relay(team, r.dialog, p.user.firstName, r.text);
    if (r.kind === "limit") return void (await say("msg.ai_limit_user.text", human()));
    if (r.kind === "failed") return void (await say("msg.ai_fail.text", human()));
    if (r.kind === "handover") {
      const said = await handOver(team, r.dialog, { lang, channel: "bot", limit: r.reason === "limit" });
      if (said === null) return;
      await sendMessage(d, tgId, said);
      return await tellHandover(team, r.dialog.id);
    }
    await sendMessage(d, tgId, escapeHtml(r.text), { reply_markup: r.status === "unknown" ? human() : undefined });
    await sendCards(env, p, ctx, r.picks);
  } catch (e) {
    logError("ai", e, { userId: tgId, kind: "bot" });
    await say("msg.ai_fail.text", human());
  } finally {
    clearInterval(timers[0]);
    clearTimeout(timers[1]);
  }
}

async function sendCards(env: Env, p: Person, { source, tenant }: TalkCtx, picks: readonly MiaPick[]): Promise<void> {
  if (picks.length === 0) return;
  const { products } = await source.catalog(tenant, picks.map((x) => x.variantId));
  const shown = picks.flatMap((x) => products.filter((q) => q.id === x.productId && q.visible).map((product) => ({ product, variantId: x.variantId })));
  for (const x of shown.slice(0, MAX_CARDS)) await sendCard(env, p, x.product, x.variantId);
  if (shown.length > MAX_CARDS) {
    const { lang, tgId } = p.user;
    await sendMessage(deps(env, p), tgId, t(lang, "chat.more_cards", { n: shown.length - MAX_CARDS }), { reply_markup: new InlineKeyboard().webApp(t(lang, "btn.show_all", { n: shown.length }), webAppUrl(env, "/mia")) });
  }
}

/** The hints as buttons under MSG-AI-HELLO. */
export function chipButtons(env: Env, lang: Person["user"]["lang"]): InlineKeyboard {
  const kb = new InlineKeyboard();
  CHIPS.slice(0, 3).forEach((key, i) => kb.text(t(lang, key), `ai:chip:${i}`).row());
  return kb.webApp(t(lang, "btn.mia"), webAppUrl(env, "/mia"));
}

export function registerText(bot: Composer<Context>, env: Env, later: Later): void {
  bot.callbackQuery(/^ai:chip:([0-3])$/, async (ctx) => {
    const p = await personOf(ctx, env);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (p) await later(answerInBot(env, p, t(p.user.lang, CHIPS[Number(ctx.match[1])]!), undefined));
  });

  bot.callbackQuery("ai:hello", async (ctx) => {
    const p = await personOf(ctx, env);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (p) await ctx.reply(t(p.user.lang, "bot.mia.hello", { shop_name: p.tenant.name }), { parse_mode: "HTML", reply_markup: chipButtons(env, p.user.lang) });
  });

  bot.callbackQuery("ai:human", async (ctx) => {
    const p = await personOf(ctx, env);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!p) return;
    const team = teamCtx(env, p);
    const customer = await ensureCustomer(p.db, p.tenant.id, p.user, p.now);
    const dialog = await openDialog(p.db, p.tenant.id, customer.id, p.now);
    const said = await handOver(team, dialog, { lang: p.user.lang, channel: "bot" });
    if (said === null) return;
    await ctx.reply(said, { parse_mode: "HTML" });
    await later(tellHandover(team, dialog.id));
  });

  bot.callbackQuery(/^ai:release:([\w-]{1,48})$/, async (ctx) => {
    const p = await personOf(ctx, env);
    if (!p) return void (await ctx.answerCallbackQuery());
    const { lang } = p.user;
    if ((await memberRole(p.db, p.tenant.id, p.user.tgId)) === null) return void (await ctx.answerCallbackQuery({ text: t(lang, "err.no_access"), show_alert: true }));
    const done = await release(teamCtx(env, p), ctx.match[1]!);
    await ctx.answerCallbackQuery({ text: t(lang, done ? "adm.released" : "adm.released.before") }).catch(() => undefined);
  });

  bot.callbackQuery(/^cart:add:([\w-]{1,48})$/, async (ctx) => {
    const p = await personOf(ctx, env);
    if (!p) return void (await ctx.answerCallbackQuery());
    const { db, tenant, source, customer, user, now } = await talkCtx(env, p);
    const id = ctx.match[1]!;
    const [{ products }, cart] = await Promise.all([source.catalog(tenant, [id]), getCart(db, tenant.id, customer.id)]);
    const product = products.find((x) => x.visible);
    const v = product?.variants.find((x) => x.id === id);
    const was = cart?.items.find((i) => i.variantId === id)?.qty ?? 0;
    if (!v || available(v) <= was) return void (await ctx.answerCallbackQuery({ text: t(user.lang, "chat.sold_out"), show_alert: true }));
    // A second tap is not a second bottle.
    if (was === 0) await setCartItem(db, tenant.id, customer.id, id, 1, now);
    await ctx.answerCallbackQuery({ text: t(user.lang, "chat.added") }).catch(() => undefined);
    const kb = new InlineKeyboard().webApp(t(user.lang, "btn.in_cart"), webAppUrl(env, "/cart")).webApp(t(user.lang, "btn.more"), webAppUrl(env, `/product/${product!.id}`));
    await ctx.editMessageReplyMarkup({ reply_markup: kb }).catch(() => undefined);
  });

  bot.on("message", async (ctx) => {
    const p = await personOf(ctx, env);
    if (!p) return;
    const { db, tenant, user } = p;
    const text = ctx.message.text?.trim();
    const answered = ctx.message.reply_to_message?.message_id;
    // A manager of the team, or the demo's visitor who plays one.
    const dialogId = answered === undefined ? null : await dialogOfMessage(db, tenant.id, user.tgId, answered);
    if (!text) return void (await ctx.reply(t(user.lang, "chat.text_only")));
    if (dialogId !== null && (await memberRole(db, tenant.id, user.tgId)) !== null && (await getDialog(db, tenant.id, dialogId))) {
      const r = await managerReply(teamCtx(env, p), dialogId, user, text);
      return void (await ctx.reply(t(user.lang, r === "sent" ? "msg.adm_sent.text" : "adm.app_only"), { reply_parameters: { message_id: ctx.message.message_id, allow_sending_without_reply: true } }));
    }
    // An unknown command is a question too, but «/» alone is not one.
    if (text.startsWith("/")) return void (await ctx.reply(t(user.lang, "msg.help.text", { shop_name: tenant.name }), { parse_mode: "HTML" }));
    const { success } = await env.RL_AI.limit({ key: `ai:${user.tgId}` });
    if (!success) return void (await ctx.reply(t(user.lang, "chat.too_fast")));
    await later(answerInBot(env, p, text, ctx.message.message_id));
  });
}

