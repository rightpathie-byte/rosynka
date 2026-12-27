// A buyer writes to Mia, in the app or in the bot (07-ai §3): limits, a person in the chat, ready answers, the model,
// what is remembered. The caller shows the result in its own way.
import { parseSettings, type Lang, type MiaContext, type MiaPick } from "../../shared/types";
import { MAX_QUESTION } from "../../shared/constants";
import { toHex } from "../core/crypto";
import { t } from "../core/i18n";
import { logError } from "../core/log";
import { localDate } from "../core/time";
import { orderNo } from "../bot/cards";
import type { DataSource } from "../data/source";
import { inPreset } from "../data/source";
import type { Catalog, KbArticle, PromoCode } from "../data/types";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { addMessagesSql, keepAnswer, openDialog, questionsToday, readAnswer, readMessages, returnQuestion, spendSql, spentIn, takeQuestion, unknownSql } from "../db/repos/mia";
import { customerOrders, getOrder } from "../db/repos/orders";
import type { AiDialog, Customer, Tenant, User } from "../db/schema";
import type { Env } from "../env";
import { normalize } from "../shop/search";
import { available } from "../shop/stock";
import { answer, AiFailure, langOf, wantsHuman, wantsRules, type Answer, type Emit } from "./answer";
import { PROMPT_VERSION, type PromptInput } from "./prompt";
import { aiProvider, outOfQuota, type AiProvider } from "./provider";
import type { HandoverReason } from "./tools";

export interface TalkCtx {
  env: Env;
  db: Db;
  source: DataSource;
  tenant: Tenant;
  user: User;
  customer: Customer;
  now: number;
  tz: string;
}

export interface Question {
  text: string;
  channel: "app" | "bot";
  context?: MiaContext;
  tgMessageId?: number;
  signal?: AbortSignal;
}

export type Talk =
  /** Somebody of the team is in the chat: they get the words, Mia is silent (AI-06). */
  | { kind: "human"; dialog: AiDialog; text: string }
  | { kind: "handover"; dialog: AiDialog; reason: HandoverReason | "limit"; left: number }
  | { kind: "limit" }
  | { kind: "failed" }
  | { kind: "answer"; id: string; text: string; picks: MiaPick[]; status: Answer["status"]; left: number };

const HISTORY = 8;
const HISTORY_SHORT = 4;
const HISTORY_CHARS = 800;
const SHORT_FROM = 0.7;

const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

/** The hints over an empty chat. */
export const CHIPS = ["mia.chip.dry", "mia.chip.pores", "mia.chip.delivery", "mia.chip.return"] as const;
/** Also ready: what the portfolio tells every visitor to ask. */
const READY = [...CHIPS, "mia.ready.dry"] as const;
const readyOf = (text: string, lang: Lang) => READY.find((key) => normalize(t(lang, key)) === normalize(text));

export const questionsLeft = async ({ db, tenant, now, tz }: Pick<TalkCtx, "db" | "tenant" | "now" | "tz">, customer: Customer | null): Promise<number> => {
  const { aiDailyLimit } = parseSettings(tenant.settings);
  return Math.max(0, aiDailyLimit - (customer ? await questionsToday(db, tenant.id, customer.id, localDate(now, tz)) : 0));
};

/** «Мія не знала»: the same question with other punctuation is one row (AI-12). */
export const questionKey = (text: string): string => normalize(text).split(" ").slice(0, 12).join(" ");

/** What an answer depends on: another catalog, rule, code or model → another version (AI-11). */
export async function shopVersion({ tenant, catalog, kb, promos }: Pick<PromptInput, "tenant" | "catalog" | "kb" | "promos">, model: string): Promise<string> {
  const products = catalog.products.map((p) => [p.id, p.nameUk, p.nameEn, p.shortUk, p.visible, p.categoryId, p.skinTypes, p.concerns, p.variants.map((v) => [v.id, v.price, v.oldPrice, available(v) > 0])]);
  const all = JSON.stringify([PROMPT_VERSION, model, tenant.name, tenant.settings, catalog.categories, products, kb.map((a) => [a.section, a.titleUk, a.titleEn, a.bodyUk, a.bodyEn]), promos.map((p) => [p.code, p.type, p.value, p.categoryId, p.minTotal, p.validUntil])]);
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(all))).slice(0, 32);
}

export interface ShopData {
  catalog: Catalog;
  /** Only what Mia may see. */
  kb: KbArticle[];
  promos: PromoCode[];
}
export async function shopData(source: DataSource, tenant: Tenant, now: number): Promise<ShopData> {
  const [catalog, kb, promos] = await Promise.all([source.catalog(tenant), source.kb(tenant), source.promos(tenant)]);
  return {
    catalog,
    kb: kb.filter((a) => a.visible),
    promos: promos.filter((p) => p.active && (p.validUntil === null || p.validUntil >= now) && (p.maxUses === null || p.usedCount < p.maxUses)),
  };
}

/** The product or the order the chat was opened from, as a line of data; somebody else's order is no context. */
async function contextLine({ db, tenant, customer }: TalkCtx, context: MiaContext | null, { catalog }: ShopData, lang: Lang): Promise<string | null> {
  if (context?.type === "product") {
    const p = catalog.products.find((x) => x.id === context.id && x.visible);
    return p ? `The customer opened the chat from the product "${lang === "en" ? p.nameEn : p.nameUk}" (id ${p.id}).` : null;
  }
  if (context?.type === "order") {
    const o = await getOrder(db, tenant.id, context.id);
    return o?.customerId === customer.id ? `The customer asks about their order ${orderNo(o.no, lang)}; get_order returns their last order.` : null;
  }
  return null;
}

export const parseContext = (json: string | null): MiaContext | null => (json ? (JSON.parse(json) as MiaContext) : null);

export async function talk(ctx: TalkCtx, q: Question, emit: Emit = {}): Promise<Talk> {
  const { env, db, source, tenant, user, customer, now, tz } = ctx;
  const text = q.text.trim().slice(0, MAX_QUESTION);
  const dialog = await openDialog(db, tenant.id, customer.id, now);
  const asked = { role: "user" as const, text, channel: q.channel, tgMessageId: q.tgMessageId };
  const remember = async (list: Parameters<typeof addMessagesSql>[2], set?: Parameters<typeof addMessagesSql>[4], more: Parameters<typeof rawBatch>[1] = []) => {
    const { ids, sql } = addMessagesSql(tenant.id, dialog.id, list, now, set);
    await rawBatch(db, [...sql, ...more]);
    return ids;
  };
  if (dialog.status !== "ai") {
    await remember([asked]);
    return { kind: "human", dialog, text };
  }
  const day = localDate(now, tz);
  const left = async () => questionsLeft(ctx, customer);
  if (wantsHuman(text)) {
    await remember([asked]);
    return { kind: "handover", dialog, reason: "asked", left: await left() };
  }
  const { aiDailyLimit } = parseSettings(tenant.settings);
  // In the bot «Покликати менеджера» comes as a separate tap: the question has to wait for it in the chat.
  const keepForPeople = async () => void (q.channel === "bot" && (await remember([asked])));
  if (!(await takeQuestion(db, tenant.id, customer.id, day, aiDailyLimit))) {
    await keepForPeople();
    return { kind: "limit" };
  }

  const ai = aiProvider(env);
  const lang = langOf(text, user.lang);
  const context = q.context ?? parseContext(dialog.context);
  const [spent, data, history] = await Promise.all([ai ? spentIn(db, utcDay(now).slice(0, ai.period === "day" ? 10 : 7)) : 0, shopData(source, tenant, now), readMessages(db, tenant.id, dialog.id, HISTORY)]);
  const toPeople = async (more?: Parameters<typeof rawBatch>[1]): Promise<Talk> => {
    await remember([asked], undefined, more);
    return { kind: "handover", dialog, reason: "limit", left: await left() };
  };
  if (!ai) return toPeople();

  let ready: Pick<Answer, "text" | "picks" | "status"> | null = null;
  if (wantsRules(text)) {
    ready = { text: t(lang, "mia.refused"), picks: [], status: "refused" };
    emit.delta?.(ready.text);
  }
  // Before the limit: a ready answer is free. Word for word only.
  const chip = !context && readyOf(text, lang);
  const cache = chip && { key: chip, lang, version: await shopVersion({ tenant, ...data }, ai.name) };
  // All visitors of the demo whose shop is still the preset share one answer.
  const scope = (["products", "kb", "promos"] as const).every((s) => inPreset(tenant, s)) ? `preset:${tenant.preset}` : tenant.id;
  let cost = 0;
  if (cache) {
    const found = await readAnswer(db, scope, cache.key, lang, cache.version);
    if (found) {
      ready = JSON.parse(found) as Pick<Answer, "text" | "picks" | "status">;
      emit.delta?.(ready.text);
    }
  }
  if (!ready && spent >= ai.limit) return toPeople();
  if (!ready) {
    const short = spent >= ai.limit * SHORT_FROM;
    try {
      const a = await answer(
        ai,
        {
          tenant,
          ...data,
          lang,
          tz,
          question: text,
          short,
          signal: q.signal,
          context: await contextLine(ctx, context, data, lang),
          // A ready answer is for everybody.
          customerName: chip ? null : user.firstName,
          history: chip ? [] : history.slice(short ? -HISTORY_SHORT : -HISTORY).map((m) => ({ role: m.role === "user" ? ("user" as const) : ("assistant" as const), text: m.text.slice(0, HISTORY_CHARS) })),
          product: (id) => source.product(tenant, id),
          lastOrder: async () => (await customerOrders(db, tenant.id, customer.id, 1))[0] ?? null,
        },
        emit,
      );
      cost = a.cost;
      if (a.status === "handover") {
        await remember([asked], { context: contextJson(q.context) }, [spendSql(tenant.id, utcDay(now), cost)]);
        return { kind: "handover", dialog, reason: a.reason ?? "asked", left: await left() };
      }
      ready = a;
      if (cache && a.status === "answered") await keepAnswer(db, scope, { ...cache, answer: JSON.stringify({ text: a.text, picks: a.picks, status: a.status }), now });
    } catch (e) {
      logError("ai", e instanceof AiFailure ? e.cause : e, { userId: user.tgId });
      // Trying again would not help before the next UTC day: the same words as at our own limit.
      if (outOfQuota(e)) return toPeople(e instanceof AiFailure && e.cost > 0 ? [spendSql(tenant.id, utcDay(now), e.cost)] : []);
      await returnQuestion(db, tenant.id, customer.id, day);
      if (e instanceof AiFailure && e.cost > 0) await rawBatch(db, [spendSql(tenant.id, utcDay(now), e.cost)]);
      await keepForPeople();
      return { kind: "failed" };
    }
  }
  const unknown = ready.status === "unknown";
  const ids = await remember(
    [asked, { role: "assistant", text: ready.text, channel: q.channel, picks: ready.picks }],
    { context: contextJson(q.context), unknown: unknown ? 1 : 0 },
    [...(cost > 0 ? [spendSql(tenant.id, utcDay(now), cost)] : []), ...(unknown ? [unknownSql(tenant.id, questionKey(text), text.slice(0, 200), now)] : [])],
  );
  return { kind: "answer", id: ids[1]!, text: ready.text, picks: ready.picks, status: ready.status, left: await left() };
}

const contextJson = (c: MiaContext | undefined) => (c ? JSON.stringify(c) : undefined);

/** «Перевірити відповідь» of the knowledge base (A-05): the same Mia, but nothing is remembered. */
export async function tryAnswer(ctx: Pick<TalkCtx, "env" | "db" | "source" | "tenant" | "user" | "now" | "tz">, question: string, draft: KbArticle | null): Promise<{ text: string; picks: MiaPick[] } | "limit" | "failed"> {
  const { env, db, source, tenant, user, now, tz } = ctx;
  const ai: AiProvider | null = aiProvider(env);
  if (!ai) return "limit";
  // The owner's tests live on the last 1 500 neurons (§4.2).
  const spent = await spentIn(db, utcDay(now).slice(0, ai.period === "day" ? 10 : 7));
  if (spent >= ai.limit * (ai.period === "day" ? 1.1 : 1)) return "limit";
  const data = await shopData(source, tenant, now);
  const kb = draft ? [...data.kb.filter((a) => a.id !== draft.id), ...(draft.visible ? [draft] : [])] : data.kb;
  try {
    const a = await answer(ai, { tenant, ...data, kb, lang: langOf(question, user.lang), tz, question, short: false, context: null, customerName: null, history: [], product: (id) => source.product(tenant, id), lastOrder: async () => null });
    await rawBatch(db, [spendSql(tenant.id, utcDay(now), a.cost)]);
    return { text: a.status === "handover" ? t(user.lang, "mia.would_handover") : a.text, picks: a.picks };
  } catch (e) {
    logError("ai", e instanceof AiFailure ? e.cause : e, { userId: user.tgId, kind: "test" });
    if (e instanceof AiFailure && e.cost > 0) await rawBatch(db, [spendSql(tenant.id, utcDay(now), e.cost)]);
    return outOfQuota(e) ? "limit" : "failed";
  }
}
