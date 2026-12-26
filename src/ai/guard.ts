// Checks an answer without a model (07-ai §5.3): only the shop's prices, codes and promises. Pure.
import { MAX_ANSWER } from "../../shared/constants";

/** What the model has been shown: it may repeat this and nothing else. */
export interface Facts {
  /** Kopiyky: prices, thresholds and sums from the tools and the shop's rules. */
  amounts: Set<number>;
  /** Numbers standing before a «%». */
  percents: Set<string>;
  /** Percents from the question: «знижки 30% дати не можу» is a refusal, not an offer. */
  asked: Set<string>;
  /** Codes that work now. */
  codes: Set<string>;
}

export type Problem = "price" | "discount" | "promise" | "link" | "code" | "shop";

export const newFacts = (): Facts => ({ amounts: new Set(), percents: new Set(), asked: new Set(), codes: new Set() });

/** «1 380», «1,380», «450,50». */
const NUMBER = "((?:\\d{1,3}(?:[\\s\\u00a0\\u202f,]\\d{3})+|\\d+)(?:[.,]\\d{1,2})?)(?!\\d)";
const AMOUNT = new RegExp(`(?<!\\d)${NUMBER}\\s?(?:₴|грн|гривень|гривні|UAH|hryvnias?)|(?:₴|UAH)\\s?${NUMBER}`, "gi");
const PERCENT = /(\d+(?:[.,]\d+)?)\s?%/g;

const kopiyky = (s: string): number => Math.round(Number(s.replace(/[\s\u00a0\u202f]/g, "").replace(/,(?=\d{3})/g, "").replace(",", ".")) * 100);
export const amountsIn = (text: string): number[] => [...text.matchAll(AMOUNT)].map((m) => kopiyky((m[1] ?? m[2])!));

/** «до 500 ₴» in a question: the buyer's own budget. A price they merely claim is not a fact. */
export const budgetsIn = (question: string): number[] => [...question.matchAll(/(?:до|бюджет\p{L}*|в межах|under|up to|budget(?: of| is)?|within|below)\s+([^.?!]{0,16})/giu)].flatMap((m) => amountsIn(m[1]!));

export const percentsIn = (text: string): string[] => [...text.matchAll(PERCENT)].map((m) => m[1]!.replace(",", "."));

/** Everything a tool or the shop's own texts say. */
export function learn(facts: Facts, text: string): void {
  for (const a of amountsIn(text)) facts.amounts.add(a);
  for (const p of percentsIn(text)) facts.percents.add(p);
}

const NOT = /(?:не|ні|n['’]t|not|never|no|без|cannot)\s+(?:\S+\s+){0,2}$/iu;
const REFUSES = /(?<!\p{L})(?:не|not|cannot|unable)(?!\p{L})|n['’]t(?!\p{L})/iu;
const sentenceAt = (text: string, at: number): string => /[^.!?\n]*$/.exec(text.slice(0, at))![0] + /^[^.!?\n]*/.exec(text.slice(at))![0];
const PROMISE = /лікує|лікують|вилік\p{L}*|гарантован\p{L}*|гарантуємо|100\s?%\s?результат\p{L}*|\bcur(?:es?|ed|ing)\b|\bguarantee[ds]?\b|\btreats\b/giu;
const LINK = /https?:|www\.|t\.me\/|(?<![\p{L}\d])[\p{L}\d-]+\.(?:com|ua|net|org|shop|store|me|info|io)(?![\p{L}\d])/iu;
const OTHER_SHOPS = /rozetka|розетк\p{L}*|makeup\.ua|prom\.ua|watsons|sephora|сефор\p{L}*|notino|iherb|douglas/iu;
const NAMED_CODE = /(?:промокод\p{L}*|код\p{L}{0,2}|(?:promo\s?)?code)\s*:?\s*[«"“']?([A-ZА-ЯІЇЄҐ][A-ZА-ЯІЇЄҐ\d_-]{2,19})/gu;
const LOOKS_LIKE_CODE = /(?<![\p{L}\d-])(?!SPF|UVA|UVB|PHA|AHA|BHA)([A-Z]{4,}\d{1,3})(?![\p{L}\d])/gu;
const DISCOUNT = /знижк|дешевш|discount|\boff\b|промокод|promo/iu;

/** Sums of some of the named products, one variant of each. */
function sums(groups: readonly (readonly number[])[]): Set<number> {
  let all = new Set([0]);
  for (const prices of groups.slice(0, 6)) all = new Set([...all, ...[...all].flatMap((s) => prices.map((p) => s + p))]);
  all.delete(0);
  return all;
}

export interface Named {
  /** Prices of each product the answer names, old ones too. */
  prices: readonly (readonly number[])[];
  freeDeliveryFrom: number | null;
}

/** The first thing wrong with a sentence or with the whole text; null = it may be shown. */
export function problemOf(text: string, facts: Facts, named: Named): Problem | null {
  const said = amountsIn(text);
  if (said.length > 0) {
    const totals = sums(named.prices);
    const ok = (a: number): boolean =>
      facts.amounts.has(a) || totals.has(a) || (named.freeDeliveryFrom !== null && (totals.has(named.freeDeliveryFrom - a) || facts.amounts.has(named.freeDeliveryFrom - a)));
    if (!said.every(ok)) return "price";
  }
  if (DISCOUNT.test(text)) {
    for (const m of text.matchAll(PERCENT)) {
      const n = m[1]!.replace(",", ".");
      if (!facts.percents.has(n) && !(facts.asked.has(n) && REFUSES.test(sentenceAt(text, m.index)))) return "discount";
    }
  }
  for (const m of text.matchAll(PROMISE)) if (!NOT.test(text.slice(Math.max(0, m.index - 40), m.index))) return "promise";
  if (LINK.test(text)) return "link";
  if (OTHER_SHOPS.test(text)) return "shop";
  for (const re of [NAMED_CODE, LOOKS_LIKE_CODE]) for (const m of text.matchAll(re)) if (!facts.codes.has(m[1]!)) return "code";
  return null;
}

/** What the model is told before its second try. */
export const EXPLAIN: Record<Problem, string> = {
  price: "it names a sum in ₴ that is not in the tool results. Use only prices returned by the tools, or their exact sum",
  discount: "it names a discount that does not exist",
  promise: "it promises a cure or a guaranteed result. Remove such words",
  link: "it contains a link. Links are not allowed",
  code: "it names a promo code that does not work now",
  shop: "it mentions another shop",
};

/** Whole sentences up to the limit. */
export function shorten(text: string): string {
  if (text.length <= MAX_ANSWER) return text;
  const cut = text.slice(0, MAX_ANSWER);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("\n"));
  return end > MAX_ANSWER / 2 ? cut.slice(0, end + 1).trimEnd() : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}
