// One answer of Mia (07-ai §3): model ⇄ tools, then the check, once again if it fails, then the safe answer.
import { parseSettings, type Lang, type MiaPick } from "../../shared/types";
import type { CatalogProduct } from "../data/types";
import { available } from "../shop/stock";
import { t } from "../core/i18n";
import { FINAL_SCHEMA, MARKUP, parseFinal, plain, type AnswerStatus, type Final } from "./format";
import { budgetsIn, EXPLAIN, percentsIn, learn, mended, newFacts, problemOf, shorten, withoutWrongSums, type Named } from "./guard";
import { showcase, systemPrompt, type PromptInput } from "./prompt";
import type { AiMessage, AiProvider } from "./provider";
import { SentenceStream } from "./stream";
import { HANDOVER_REASONS, runTool, TOOLS, type HandoverReason, type ToolContext } from "./tools";

const MAX_STEPS = 3;
const MAX_TOKENS = 900;
/** Follows the results of the tools: open models forget the format by then, and the whole answer is written twice. */
const next = (last: boolean): string => `[${last ? "There are no more tools: reply" : "If this is enough, reply"} now with ONLY the JSON object from OUTPUT, starting with {. No plain text.]`;
/** Cards under one answer. */
export const MAX_PICKS = 6;

export interface AnswerInput extends PromptInput, Pick<ToolContext, "product" | "lastOrder"> {
  /** Earlier messages, the oldest first. */
  history: readonly { role: "user" | "assistant"; text: string }[];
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
  const tools: ToolContext = { ...input, facts, maxProducts: input.short ? 5 : 8 };
  const named = (f: Pick<Final, "product_ids" | "variant_ids">): Named => ({
    freeDeliveryFrom,
    prices: picksOf(catalog.products, f).map((k) => {
      const all = catalog.products.find((p) => p.id === k.productId)!.variants;
      const said = all.filter((v) => f.variant_ids.includes(v.id));
      return (said.length > 0 ? said : all).flatMap((v) => (v.oldPrice ? [v.price, v.oldPrice] : [v.price]));
    }),
  });

  const messages: AiMessage[] = [...input.history.map((m) => ({ role: m.role, text: m.text })), { role: "user", text: input.question }];
  let cost = 0;
  let shown = "";
  let bad = false;
  const request = (o: { last: boolean; stream: boolean }) => {
    const sentences = new SentenceStream((s, picks) => {
      const text = withoutWrongSums(plain(s), facts, named(picks));
      if (!text) return;
      if (bad || MARKUP.test(text) || problemOf(shown + text, facts, named(picks)) !== null) return void (bad = true);
      shown += text;
      emit.delta?.(text);
    });
    return ai.complete({ system, messages, tools: TOOLS, noMoreTools: o.last, schema: FINAL_SCHEMA, maxTokens: MAX_TOKENS, signal: input.signal, ...(o.stream ? { onText: (piece: string) => sentences.push(piece) } : {}) });
  };
  const system = systemPrompt(input);
  const finish = (f: Final): Answer => {
    const text = shorten(textOf(f)!);
    if (text !== shown.trim()) emit.replace?.(text);
    return { text, picks: picksOf(catalog.products, f), status: f.status, reason: f.status === "handover" ? "asked" : null, cost };
  };
  const textOf = (f: Final) => mended(plain(f.text), facts, named(f));
  const wrongWith = (f: Final | null) => {
    if (!f) return "format";
    const text = textOf(f);
    return text === null ? "price" : problemOf(text, facts, named(f));
  };

  try {
    const steps = input.short ? MAX_STEPS - 1 : MAX_STEPS;
    let raw = "";
    for (let step = 1; step <= steps; step++) {
      const c = await request({ last: step === steps, stream: true });
      cost += c.cost;
      raw = c.text;
      const over = c.calls.find((x) => x.name === "handover");
      if (over) return { text: "", picks: [], status: "handover", reason: HANDOVER_REASONS.find((r) => r === over.args.reason) ?? "asked", cost };
      if (c.calls.length === 0) break;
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

    // Marks of a call in the history would invite one more.
    emit.rejected?.(problem ?? "format", raw);
    messages.push({ role: "assistant", text: !raw || MARKUP.test(raw) ? "{}" : raw });
    messages.push({ role: "user", text: `[automatic check, not the customer] Your answer was not shown: ${problem === "format" || problem === null ? "it was not the JSON object that OUTPUT asks for. There are no more tools: use what you already know" : EXPLAIN[problem]}. Write the whole answer to the customer's question again, correctly, as the JSON object.` });
    const c = await request({ last: true, stream: false });
    cost += c.cost;
    const second = parseFinal(c.text);
    if (second && wrongWith(second) === null) return finish(second);
    emit.rejected?.(wrongWith(second) ?? "format", c.text);
    const text = t(lang, "mia.unknown");
    emit.replace?.(text);
    return { text, picks: [], status: "unknown", reason: null, cost };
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

/** AI-05: such a wish is met without asking the model. */
export function wantsHuman(text: string): boolean {
  if (GOODS.test(text)) return false;
  return ASKS.test(text) || (PERSON_RE.test(text) && text.trim().split(/\s+/).length <= 3);
}
