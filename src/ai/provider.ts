// The model behind Mia (07-ai §2): Workers AI, any OpenAI-compatible API, or Claude — chosen by AI_PROVIDER / AI_MODEL.
// All of them speak one language here: a system text, messages, tools; back come the text and the tool calls.
import type { Env } from "../env";
import { readSse } from "./sse";

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type AiMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; calls?: ToolCall[] }
  | { role: "tool"; results: { id: string; text: string }[] };

export interface AiRequest {
  system: string;
  messages: AiMessage[];
  tools?: readonly ToolSpec[];
  /** The tools stay known, but the model has to answer now. */
  noMoreTools?: boolean;
  /** The model has to call some tool now. */
  mustCall?: boolean;
  /** The answer must be JSON of this schema (where the provider can promise it). */
  schema?: Record<string, unknown>;
  maxTokens: number;
  signal?: AbortSignal;
  onText?: (piece: string) => void;
}

export interface Completion {
  text: string;
  calls: ToolCall[];
  /** Neurons (Workers AI) or micro-dollars (paid APIs): what `limit` is counted in. */
  cost: number;
}

export interface AiProvider {
  complete(req: AiRequest): Promise<Completion>;
  /** Names the answers in the cache: another model → other answers. */
  name: string;
  /** What the shop may spend per `period`. */
  limit: number;
  period: "day" | "month";
}

/** $ per 1M tokens: input, output (07-ai §2.1). A neuron is $0.000011. */
const PRICES: Record<string, readonly [number, number]> = {
  "@cf/google/gemma-4-26b-a4b-it": [0.1, 0.3],
  "@cf/qwen/qwen3-30b-a3b-fp8": [0.051, 0.335],
  "@cf/openai/gpt-oss-120b": [0.35, 0.75],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "gpt-5.4-nano": [0.2, 1.25],
  "gpt-5.4-mini": [0.75, 4.5],
};
/** A model we have no price for counts as a dear one: better to stop early than to overspend. */
const UNKNOWN_PRICE = [2, 10] as const;
const NEURON_USD = 0.000011;

/** 10 000 free neurons a day, 1 500 left for the owner's tests (§4.2). */
export const DAILY_NEURONS = 8500;
/** `npm run ai:eval` does not start on a day that has cost more: the rest is for the visitors. */
export const EVAL_NEURONS = 3000;
export const DEFAULT_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const DEFAULT_MONTHLY_USD = 10;

/** Cloudflare's own 10 000 neurons are over (error 3036), whatever our counter says. Not 3040, «out of capacity»: that passes. */
export function outOfQuota(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  return /\b3036\b|daily free allocation/i.test(e.message) || outOfQuota(e.cause);
}

interface Usage {
  input: number;
  output: number;
}
/** Micro-dollars. */
const usd = (model: string, u: Usage): number => {
  const [input, output] = PRICES[model] ?? UNKNOWN_PRICE;
  return u.input * input + u.output * output;
};

/** The provider said nothing about tokens: Ukrainian takes about 2.5 characters per token. */
const guess = (req: AiRequest, text: string): Usage => ({ input: Math.ceil((req.system.length + JSON.stringify(req.messages).length) / 2.5), output: Math.ceil(text.length / 2.5) });

function parseArgs(json: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(json || "{}");
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// ── OpenAI's chat completions: Workers AI and everything compatible ──

interface Chunk {
  choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: unknown;
}

function openAiBody(req: AiRequest) {
  return {
    messages: [
      { role: "system" as const, content: req.system },
      ...req.messages.flatMap((m): object[] =>
        m.role === "tool"
          ? m.results.map((r) => ({ role: "tool" as const, tool_call_id: r.id, content: r.text }))
          : m.role === "assistant" && m.calls?.length
            ? [{ role: "assistant" as const, content: m.text || null, tool_calls: m.calls.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: JSON.stringify(c.args) } })) }]
            : [{ role: m.role, content: m.text }],
      ),
    ],
    ...(req.tools ? { tools: req.tools.map((t) => ({ type: "function" as const, function: t })), tool_choice: req.noMoreTools ? ("none" as const) : req.mustCall ? ("required" as const) : ("auto" as const) } : {}),
    max_completion_tokens: req.maxTokens,
    stream: true as const,
    stream_options: { include_usage: true },
  };
}

async function readOpenAi(stream: ReadableStream<Uint8Array>, req: AiRequest): Promise<{ text: string; calls: ToolCall[]; usage: Usage }> {
  let text = "";
  let usage: Usage | null = null;
  const calls: { id: string; name: string; args: string }[] = [];
  for await (const data of readSse<Chunk>(stream)) {
    if (data.error) throw new Error("the model stopped in the middle");
    if (data.usage?.prompt_tokens) usage = { input: data.usage.prompt_tokens, output: data.usage.completion_tokens ?? 0 };
    const delta = data.choices?.[0]?.delta;
    if (delta?.content) {
      text += delta.content;
      req.onText?.(delta.content);
    }
    for (const c of delta?.tool_calls ?? []) {
      const call = (calls[c.index ?? 0] ??= { id: "", name: "", args: "" });
      if (c.id) call.id = c.id;
      if (c.function?.name) call.name = c.function.name;
      call.args += c.function?.arguments ?? "";
    }
  }
  return {
    text,
    calls: calls.filter((c) => c?.name).map((c, i) => ({ id: c.id || `call_${i}`, name: c.name, args: parseArgs(c.args) })),
    usage: usage ?? guess(req, text + calls.map((c) => c?.args).join("")),
  };
}

function workersAi(ai: Ai, model: string): AiProvider {
  return {
    name: model,
    limit: DAILY_NEURONS,
    period: "day",
    async complete(req) {
      const run = ai.run.bind(ai) as (model: string, input: unknown, options?: AiOptions) => Promise<unknown>;
      // Thinking aloud costs seconds and neurons; Mia's rules are in the prompt.
      const out = await run(model, { ...openAiBody(req), chat_template_kwargs: { enable_thinking: false } }, req.signal ? { signal: req.signal } : undefined);
      const { usage, ...rest } = await readOpenAi(out as ReadableStream<Uint8Array>, req);
      return { ...rest, cost: Math.ceil(usd(model, usage) / 1e6 / NEURON_USD) };
    },
  };
}

async function post(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal | undefined): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    // The answer may quote the buyer's words: only the status is kept.
    await res.body?.cancel();
    throw new Error(`the model answered ${res.status}`);
  }
  return res.body;
}

function openAi(root: string, key: string, model: string, limit: number): AiProvider {
  return {
    name: model,
    limit,
    period: "month",
    async complete(req) {
      const format = req.schema ? { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: req.schema } } } : {};
      const { usage, ...rest } = await readOpenAi(await post(`${root}/chat/completions`, { Authorization: `Bearer ${key}` }, { model, ...openAiBody(req), ...format }, req.signal), req);
      return { ...rest, cost: Math.ceil(usd(model, usage)) };
    },
  };
}

// ── Claude's Messages API ──

type ClaudeEvent =
  | { type: "message_start"; message: { usage?: ClaudeUsage } }
  | { type: "content_block_start"; index: number; content_block: { type: string; id?: string; name?: string } }
  | { type: "content_block_delta"; index: number; delta: { type: string; text?: string; partial_json?: string } }
  | { type: "message_delta"; usage?: { output_tokens?: number } }
  | { type: "error" };
interface ClaudeUsage {
  input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}
const CLAUDE_VERSION = "2026-10-21";

function claude(root: string, key: string, model: string, limit: number): AiProvider {
  return {
    name: model,
    limit,
    period: "month",
    async complete(req) {
      const body = {
        model,
        max_tokens: req.maxTokens,
        stream: true,
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: req.messages.map((m) =>
          m.role === "tool"
            ? { role: "user", content: m.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.text })) }
            : m.role === "assistant" && m.calls?.length
              ? { role: "assistant", content: [...(m.text ? [{ type: "text", text: m.text }] : []), ...m.calls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.args }))] }
              : { role: m.role, content: m.text },
        ),
        ...(req.tools ? { tools: req.tools.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })), tool_choice: { type: req.noMoreTools ? "none" : req.mustCall ? "any" : "auto" } } : {}),
        ...(req.schema ? { output_config: { format: { type: "json_schema", schema: req.schema } } } : {}),
      };
      let text = "";
      const usage: Usage = { input: 0, output: 0 };
      const calls = new Map<number, { id: string; name: string; args: string }>();
      for await (const e of readSse<ClaudeEvent>(await post(`${root}/messages`, { "x-api-key": key, "anthropic-version": CLAUDE_VERSION }, body, req.signal))) {
        if (e.type === "error") throw new Error("the model stopped in the middle");
        else if (e.type === "message_start") {
          const u = e.message.usage;
          // Written to the cache costs a quarter more, read from it a tenth.
          usage.input = (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) * 1.25 + (u?.cache_read_input_tokens ?? 0) * 0.1;
        } else if (e.type === "message_delta") usage.output = e.usage?.output_tokens ?? usage.output;
        else if (e.type === "content_block_start" && e.content_block.type === "tool_use") calls.set(e.index, { id: e.content_block.id ?? "", name: e.content_block.name ?? "", args: "" });
        else if (e.type === "content_block_delta") {
          if (e.delta.type === "text_delta" && e.delta.text) {
            text += e.delta.text;
            req.onText?.(e.delta.text);
          } else if (e.delta.type === "input_json_delta") calls.get(e.index)!.args += e.delta.partial_json ?? "";
        }
      }
      return { text, calls: [...calls.values()].map((c) => ({ ...c, args: parseArgs(c.args) })), cost: Math.ceil(usd(model, usage)) };
    },
  };
}

/** null = no key for the chosen API: Mia hands every question over to a person. */
export function aiProvider(env: Env): AiProvider | null {
  const kind = env.AI_PROVIDER || "workers-ai";
  if (kind === "workers-ai") return env.AI ? workersAi(env.AI, env.AI_MODEL || DEFAULT_MODEL) : null;
  if (!env.AI_API_KEY) return null;
  const limit = (Number(env.AI_MONTHLY_BUDGET_USD) || DEFAULT_MONTHLY_USD) * 1e6;
  if (kind === "anthropic") return claude(env.AI_API_URL || "https://api.anthropic.com/v1", env.AI_API_KEY, env.AI_MODEL || "claude-haiku-5-5", limit);
  return openAi(env.AI_API_URL || "https://api.openai.com/v1", env.AI_API_KEY, env.AI_MODEL || "gpt-5.4-nano", limit);
}
