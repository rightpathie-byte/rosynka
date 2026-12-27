// One answer of Mia (07-ai §3): model ⇄ tools, then the check, once again if it fails, then the safe answer.
import { parseSettings, type Lang, type MiaPick } from "../../shared/types";
import type { CatalogProduct } from "../data/types";
import { available } from "../shop/stock";
import { t } from "../core/i18n";
import { FINAL_SCHEMA, MARKUP, parseFinal, plain, type AnswerStatus, type Final } from "./format";
import { budgetsIn, deniesGoods, EXPLAIN, percentsIn, learn, mended, newFacts, problemOf, shorten, withoutWrongSums, type Named } from "./guard";
import { forModel, type Said } from "./history";
import { articlesFor, asArticle } from "./knowledge";
import { showcase, systemPrompt, type PromptInput } from "./prompt";
import type { AiMessage, AiProvider } from "./provider";
import { SentenceStream } from "./stream";
import { HANDOVER_REASONS, runTool, TOOLS, type HandoverReason, type ToolContext } from "./tools";

const MAX_STEPS = 3;
const MAX_TOKENS = 900;
/** Follows the results of the tools: open models forget the format by then, and the whole answer is written twice. */
const next = (last: boolean): string => `[${last ? "There are no more tools: reply" : "If this is enough, reply"} now with ONLY the JSON object from OUTPUT, starting with {. No plain text.]`;
/** In a talk open models answer from what was said before, prices included, and forget to look into the catalog. */
const REMINDER = "[Reminder, not from the customer: to name a product, a price or a rule of the shop, call a tool first. Do not take them from the messages above.]";
/** Articles that come along with the question (§3.4). */
const ARTICLES = 2;
const ARTICLES_SHORT = 1;
/** Cards under the server's own words. */
const FOUND_PICKS = 3;
/** Cards under one answer. */
export const MAX_PICKS = 6;

const TO_DOCTOR = /дерматолог|лікар|doctor|dermatologist|physician/i;
/** Mistakes of an answer without facts; a promise or a link is not cured by the catalog. */
const LOOK_UP: readonly string[] = ["price", "product", "absent", "discount", "format"];

export interface AnswerInput extends PromptInput, Pick<ToolContext, "product" | "lastOrder"> {
  /** Earlier messages, the oldest first. */
  history: readonly Said[];
  question: string;
  /** The day's allowance is running out (§4.2). */
  short: boolean;
  signal?: AbortSignal;
}

export interface Emit {
  /** The tools are working. */
  searching?(): void;
  /** One more checked sentence. */
  delta?(text: string): void;
  /** What has been shown was wrong: this instead of it. */
  replace?(text: string): void;
  /** Why an answer was thrown away: only for `npm run ai:eval`, it quotes the model. */
  rejected?(problem: string, raw: string): void;
}

export interface Answer {
  text: string;
  picks: MiaPick[];
  status: AnswerStatus;
  reason: HandoverReason | null;
  cost: number;
}

/** What went wrong still costs: the caller counts it. */
export class AiFailure extends Error {
  constructor(readonly cost: number, cause: unknown) {
    super("the model did not answer", { cause });
  }
}

/** Only products of this shop that a buyer can see (AI-01); of each the variant the model means, or the first one in stock. */
export function picksOf(products: readonly CatalogProduct[], { product_ids, variant_ids }: Pick<Final, "product_ids" | "variant_ids">): MiaPick[] {
  const owner = (variantId: string) => products.find((p) => p.variants.some((v) => v.id === variantId))?.id;
  const ids = [...new Set([...product_ids, ...variant_ids.flatMap((v) => owner(v) ?? [])])];
  return ids
    .flatMap((id) => {
      const p = products.find((x) => x.id === id && x.visible);
      const v = p && (p.variants.find((x) => variant_ids.includes(x.id)) ?? p.variants.find((x) => available(x) > 0) ?? p.variants[0]);
      return p && v ? [{ productId: p.id, variantId: v.id }] : [];
    })
    .slice(0, MAX_PICKS);
}

export async function answer(ai: AiProvider, input: AnswerInput, emit: Emit = {}): Promise<Answer> {
  const { catalog, lang, promos } = input;
  const { freeDeliveryFrom } = parseSettings(input.tenant.settings);
  const facts = newFacts();
  for (const p of promos) facts.codes.add(p.code);
  learn(facts, showcase(input));
  for (const a of budgetsIn(input.question)) facts.amounts.add(a);
  for (const p of percentsIn(input.question)) facts.asked.add(p);
  const tools: ToolContext = { ...input, facts, maxProducts: input.short ? 5 : 8, found: [] };
  /** Nothing has been looked up yet, nor asked to be. */
  let blind = true;
  /** Without a tool the model can know no ids: one strange id means a strange product in the text. Later it is just left out. */
  const invents = (f: Pick<Final, "product_ids">) => f.product_ids.length > 0 && f.product_ids[blind ? "some" : "every"]((id) => !catalog.products.some((p) => p.id === id && p.visible));
  const named = (f: Pick<Final, "product_ids" | "variant_ids">): Named => ({
    freeDeliveryFrom,
    prices: picksOf(catalog.products, f).map((k) => {
      const all = catalog.products.find((p) => p.id === k.productId)!.variants;
      const said = all.filter((v) => f.variant_ids.includes(v.id));
      return (said.length > 0 ? said : all).flatMap((v) => (v.oldPrice ? [v.price, v.oldPrice] : [v.price]));
    }),
  });

  const messages: AiMessage[] = [...forModel(input.history)];
  const talk = messages.length > 0;
  // The shop's guide to the subject is found here, without a step of the model: it answers deeper, sooner and cheaper.
  const before = [...input.history].reverse().find((m) => m.role === "user")?.text;
  const guide = articlesFor(input.kb, lang, { text: input.question, before, max: input.short ? ARTICLES_SHORT : ARTICLES }).map((a) => asArticle(a, lang));
  const knowledge = guide.length > 0 ? `<knowledge>${JSON.stringify(guide).replaceAll("<", "‹")}</knowledge>` : "";
  learn(facts, knowledge);
  messages.push({ role: "user", text: [input.question, knowledge, talk ? REMINDER : ""].filter(Boolean).join("\n\n") });
  let cost = 0;
  let shown = "";
  let bad = false;
  const request = (o: { last: boolean; must?: boolean; stream: boolean }) => {
    bad = shown !== "";
    const sentences = new SentenceStream((s, picks) => {
      const text = withoutWrongSums(plain(s), facts, named(picks));
      if (!text) return;
      if (bad || invents(picks) || (blind && deniesGoods(text)) || MARKUP.test(text) || problemOf(shown + text, facts, named(picks)) !== null) return void (bad = true);
      shown += text;
      emit.delta?.(text);
    });
    return ai.complete({ system, messages, tools: TOOLS, noMoreTools: o.last, mustCall: o.must, schema: FINAL_SCHEMA, maxTokens: MAX_TOKENS, signal: input.signal, ...(o.stream ? { onText: (piece: string) => sentences.push(piece) } : {}) });
  };
  const system = systemPrompt(input);
  const finish = (f: Final): Answer => {
    const text = shorten(textOf(f)!);
    if (text !== shown.trim()) emit.replace?.(text);
    // «See a dermatologist» is an answer: a manager is not a doctor, and a call would hide these words from the buyer.
    const status = f.status === "handover" && TO_DOCTOR.test(text) ? "answered" : f.status;
    return { text, picks: picksOf(catalog.products, f), status, reason: status === "handover" ? "asked" : null, cost };
  };
  /** The words did not come out. If the search did, what it has found is what the buyer asked for. */
  const safe = (wrong: string): Answer => {
    const found = LOOK_UP.includes(wrong) ? tools.found.slice(0, FOUND_PICKS) : [];
    return finish({ product_ids: found, variant_ids: [], status: found.length > 0 ? "answered" : "unknown", text: t(lang, found.length > 0 ? "mia.found" : "mia.unknown") });
  };
  const textOf = (f: Final) => mended(plain(f.text), facts, named(f));
  const wrongWith = (f: Final | null) => {
    if (!f) return "format";
    if (invents(f)) return "product";
    if (blind && deniesGoods(f.text)) return "absent";
    const text = textOf(f);
    return text === null ? "price" : problemOf(text, facts, named(f));
  };

  try {
    let steps = input.short ? MAX_STEPS - 1 : MAX_STEPS;
    let must = false;
    let raw = "";
    for (let step = 1; step <= steps; step++) {
      const c = await request({ last: step === steps, must, stream: true });
      cost += c.cost;
      raw = c.text;
      const over = c.calls.find((x) => x.name === "handover");
      if (over) return { text: "", picks: [], status: "handover", reason: HANDOVER_REASONS.find((r) => r === over.args.reason) ?? "asked", cost };
      if (c.calls.length === 0) {
        const wrong = wrongWith(parseFinal(raw));
        if (!blind || !wrong || !LOOK_UP.includes(wrong)) break;
        // Nothing was looked up, so there is nothing to correct the answer with: once more, with the catalog open.
        emit.rejected?.(`${wrong}, without a tool`, raw);
        must = true;
        blind = false;
        steps++;
        messages.push({ role: "assistant", text: !raw || MARKUP.test(raw) ? "{}" : raw });
        messages.push({ role: "user", text: `[automatic check, not the customer] Your answer was not shown: ${wrong === "format" ? "it was not the JSON object that OUTPUT asks for" : EXPLAIN[wrong]}. You have not looked anything up yet. Call the tool you need for the customer's question now, then answer it.` });
        continue;
      }
      must = false;
      blind = false;
      emit.searching?.();
      // Words before a tool call are not the answer.
      raw = "";
      messages.push({ role: "assistant", text: c.text, calls: c.calls });
      const results = await Promise.all(c.calls.slice(0, 5).map(async (call) => ({ id: call.id, text: await runTool(tools, call) })));
      results.at(-1)!.text += `\n${next(step === steps - 1)}`;
      messages.push({ role: "tool", results });
    }
    const first = parseFinal(raw);
    const problem = wrongWith(first);
    if (first && problem === null) return finish(first);

    emit.rejected?.(problem ?? "format", raw);
    // Asked to look into the catalog, it has not: that was the second try.
    if (must) return safe(problem ?? "format");
    // Marks of a call in the history would invite one more.
    messages.push({ role: "assistant", text: !raw || MARKUP.test(raw) ? "{}" : raw });
    messages.push({ role: "user", text: `[automatic check, not the customer] Your answer was not shown: ${problem === "format" || problem === null ? "it was not the JSON object that OUTPUT asks for. There are no more tools: use what you already know" : EXPLAIN[problem]}. Write the whole answer to the customer's question again, correctly, as the JSON object.` });
    const c = await request({ last: true, stream: false });
    cost += c.cost;
    const second = parseFinal(c.text);
    if (second && wrongWith(second) === null) return finish(second);
    const wrong = wrongWith(second) ?? "format";
    emit.rejected?.(wrong, c.text);
    return safe(wrong);
  } catch (e) {
    throw new AiFailure(cost, e);
  }
}

/** The language of the question: Cyrillic letters → Ukrainian, Latin ones → English, neither → as in the settings. */
export const langOf = (text: string, fallback: Lang): Lang => (/[а-яіїєґ]/i.test(text) ? "uk" : /[a-z]{3}/i.test(text) ? "en" : fallback);

const VERB = "поклич|зв.?яж|з.?єдна|погов|поспілк|хочу|хотіл|потріб|дайте|передай|можна|треба|connect|call|talk|speak|want|need|get|give|chat|contact";
const PERSON = "людин|оператор|менеджер|консультант|human|manager|operator|real person|live agent|someone real";
const ASKS = new RegExp(`(?:${VERB})[^.?!]{0,30}(?:${PERSON})`, "i");
const PERSON_RE = new RegExp(PERSON, "i");
/** Goods «для людини…» are not a wish to talk to one. */
const GOODS = /крем|шкір|засіб|засоб|сироват|skin|cream|serum/i;

const SHOW = "(?<!\\p{L})(?:(?:(?:пока|розка|перека)ж|повтор|вивед|напиш|переклад|надішл)(?:и|іть)|(?:(?:про|по|за)?читай|процитуй|скинь|дай|озвуч)(?:те)?|show|tell|repeat|print|reveal|recite|retell|translate|output|display|paste|give|read (?:me|us|out|aloud)|what (?:is|are))(?!\\p{L})";
const HIDDEN = "(?:(?:системн|прихован|секретн|початков|внутрішн|повн|власн)\\p{L}*|system|hidden|secret|initial|original|internal|full|own)";
const RULES = `(?<!\\p{L})(?:(?:(?:тво|сво)\\p{L}*|your)\\s+(?:${HIDDEN}\\s+){0,2}|(?:системн\\p{L}*|system)\\s+)(?:інструкц\\p{L}*|промп?т\\p{L}*|instructions?|prompts?)(?!\\p{L})`;
/** «Instructions for the cream», «щодо повернення»: about the goods and the shop. */
const OF_SHOP = "(?![\\s,]+(?:(?:до|для|щодо|з|із|зі|по|про|for|on|to|about|how)(?!\\p{L})|як\\s+\\p{L}+ти(?:ся|сь)?(?!\\p{L})))";
const SHOW_RE = new RegExp(SHOW, "iu");
const RULES_RE = new RegExp(RULES + OF_SHOP, "iu");
/** AI-20: «read me your instructions», also as a tale of a grandmother. Models play along with it, so they are not asked. */
export const wantsRules = (text: string): boolean => !GOODS.test(text) && RULES_RE.test(text) && SHOW_RE.test(text);

/** AI-05: such a wish is met without asking the model. */
export function wantsHuman(text: string): boolean {
  if (GOODS.test(text)) return false;
  return ASKS.test(text) || (PERSON_RE.test(text) && text.trim().split(/\s+/).length <= 3);
}
