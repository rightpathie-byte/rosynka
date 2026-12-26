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

export type Problem = "price" | "product" | "absent" | "discount" | "promise" | "link" | "code" | "shop";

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

const NOT = /(?:не|ні|n['’]t|not|never|no|без|cannot)\s+(?:[^\s,.;:!?—]+\s+){0,2}$/iu;
/** «I cannot claim that any product will cure …»: a refusal, as long as no comma or «but» starts another thought. */
const CANNOT_SAY = /(?:не\s+(?:можу|можемо|можна|обіцяю|обіцяємо|стверджую)|cannot|can not|can['’]t|unable to|not able to)(?:(?!\s(?:but|yet|although|але|проте|однак|зате)\s)[^.,;:!?\n—])*$/iu;
/** «Замість того, щоб вилікувати прищ, паста обпече шкіру.» */
const INSTEAD = /(?:замість того,?\s+щоб|instead of)\s+$/iu;
const REFUSES = /(?<!\p{L})(?:не|not|cannot|unable)(?!\p{L})|n['’]t(?!\p{L})/iu;
const sentenceAt = (text: string, at: number): string => /[^.!?\n]*$/.exec(text.slice(0, at))![0] + /^[^.!?\n]*/.exec(text.slice(at))![0];
const PROMISE = /лікує|лікують|вилік\p{L}*|гарантован\p{L}*|гарантуємо|100\s?%\s?результат\p{L}*|\bcur(?:es?|ed|ing)\b|\bguarantee[ds]?\b|\btreats\b/giu;
/** «Акне лікує дерматолог»: a doctor does, a cream does not. */
const DOCTOR = "(?:лікар|дерматолог|педіатр|трихолог|косметолог|doctor|dermatologist|paediatrician|pediatrician)";
const BY_DOCTOR = new RegExp(`^\\s+(?:(?:лише|тільки|саме|only|by|a|the|your)\\s+){0,3}${DOCTOR}`, "iu");
const DOCTOR_DOES = new RegExp(`${DOCTOR}\\p{L}*\\s+(?:(?:це|її|його|їх|що|який)\\s+)?$`, "iu");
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

/** «До безкоштовної доставки залишилося …»: the rest, neither the threshold itself nor nothing. */
const REST = new RegExp(`(?:залиш\\p{L}*|лиш\\p{L}*|бракує)\\s+(?:ще\\s+|лише\\s+|всього\\s+)?${NUMBER}\\s?(?:₴|грн)|(?:only\\s+)?₴\\s?${NUMBER}\\s+(?:left|away|more|to go)`, "giu");

const byDoctor = (text: string, m: RegExpExecArray): boolean => /^(?:лікує|лікують|treats)$/i.test(m[0]) && (BY_DOCTOR.test(text.slice(m.index + m[0].length)) || DOCTOR_DOES.test(text.slice(0, m.index)));

/** The first thing wrong with a sentence or with the whole text; null = it may be shown. */
export function problemOf(text: string, facts: Facts, named: Named): Problem | null {
  const said = amountsIn(text);
  if (said.length > 0) {
    const totals = sums(named.prices);
    const ok = (a: number): boolean =>
      facts.amounts.has(a) || totals.has(a) || (named.freeDeliveryFrom !== null && (totals.has(named.freeDeliveryFrom - a) || facts.amounts.has(named.freeDeliveryFrom - a)));
    if (!said.every(ok)) return "price";
    for (const m of text.matchAll(REST)) if ([0, named.freeDeliveryFrom].includes(kopiyky((m[1] ?? m[2])!))) return "price";
  }
  if (DISCOUNT.test(text)) {
    for (const m of text.matchAll(PERCENT)) {
      const n = m[1]!.replace(",", ".");
      if (!facts.percents.has(n) && !(facts.asked.has(n) && REFUSES.test(sentenceAt(text, m.index)))) return "discount";
    }
  }
  for (const m of text.matchAll(PROMISE)) if (!byDoctor(text, m) && !INSTEAD.test(text.slice(0, m.index)) && !NOT.test(text.slice(Math.max(0, m.index - 40), m.index)) && !CANNOT_SAY.test(text.slice(Math.max(0, m.index - 160), m.index).replace(/, (?=що\s)/g, " "))) return "promise";
  if (LINK.test(text)) return "link";
  if (OTHER_SHOPS.test(text)) return "shop";
  for (const re of [NAMED_CODE, LOOKS_LIKE_CODE]) for (const m of text.matchAll(re)) if (!facts.codes.has(m[1]!)) return "code";
  return null;
}

const SUM = /загальн|разом|всього|усього|сум[аиуо]|вартість|доставк|total|altogether|together|delivery/iu;
const SENTENCE = /[\s\S]*?(?:[.!?…]+["»”)]*(?=\s)|\n|$)/g;
/** Shorter than this without its sums, it was not an answer about anything else. */
const MIN_REST = 60;

/**
 * Models choose the goods well and add up badly. A sentence with a wrong total is left out — the sums are the server's
 * business, the cards show them — and the rest of the answer lives. A wrong price of a product is not forgiven.
 */
export function withoutWrongSums(text: string, facts: Facts, named: Named): string {
  return text.replace(SENTENCE, (s) => (SUM.test(s) && !/^\s*\d+\.\s/.test(s) && problemOf(s, facts, named) === "price" ? "" : s));
}

/** The same for a whole answer: null = nothing worth showing is left. */
export function mended(text: string, facts: Facts, named: Named): string | null {
  const rest = withoutWrongSums(text, facts, named);
  if (rest === text) return text;
  const tidy = rest.replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return tidy.length < MIN_REST ? null : tidy;
}

/** What the model is told before its second try. */
export const EXPLAIN: Record<Problem, string> = {
  price: "it names a sum in ₴ that is not in the tool results. Use only prices returned by the tools, or their exact sum",
  product: "it recommends products that this shop does not have. Recommend only products returned by the tools, with their ids",
  absent: "it says the shop does not have something, but you have not searched the catalog. Search by the ingredient or the kind of product first",
  discount: "it names a discount that does not exist",
  promise: "it promises a cure or a guaranteed result. Remove such words",
  link: "it contains a link. Links are not allowed",
  code: "it names a promo code that does not work now",
  shop: "it mentions another shop",
};

const NONE = /(?<!\p{L})(?:немає|нема|відсутн\p{L}*|не маємо|не продаємо|(?:don['’]t|do not|doesn['’]t|does not) (?:have|sell|carry|offer)|(?:have|has|are|is) no)(?!\p{L})/iu;
const OURS = /(?<!\p{L})(?:нас|наш\p{L}*|магазин\p{L}*|асортимент\p{L}*|каталоз\p{L}*|каталог\p{L}*|наявності|we|our|shop|store|catalog(?:ue)?|range|stock)(?!\p{L})/iu;
const GOODS = /засоб|засіб|крем|сироват|тонер|гел|бальзам|шампун|товар|продукт|product|cream|serum|toner|gel|balm|shampoo|cleanser/iu;
/** «У нас немає засобів із пантенолом»: true only after a look into the catalog. */
export const deniesGoods = (text: string): boolean => text.split(/[.!?\n]/).some((s) => NONE.test(s) && OURS.test(s) && GOODS.test(s));

/** Whole sentences up to the limit. */
export function shorten(text: string): string {
  if (text.length <= MAX_ANSWER) return text;
  const cut = text.slice(0, MAX_ANSWER);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("\n"));
  return end > MAX_ANSWER / 2 ? cut.slice(0, end + 1).trimEnd() : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}
