// The answer the model has to return (07-ai §3.2). Pure.
export const STATUSES = ["answered", "unknown", "refused", "handover"] as const;
export type AnswerStatus = (typeof STATUSES)[number];
export const PICK_FIELDS = ["product_ids", "variant_ids"] as const;

export interface Final {
  product_ids: string[];
  variant_ids: string[];
  status: AnswerStatus;
  text: string;
}

const ids = { type: "array", items: { type: "string" } };
/** The text comes last: see stream.ts. */
export const FINAL_SCHEMA = {
  type: "object",
  properties: { product_ids: ids, variant_ids: ids, status: { type: "string", enum: [...STATUSES] }, text: { type: "string" } },
  required: ["product_ids", "variant_ids", "status", "text"],
  additionalProperties: false,
};

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Gemma's own marks of a tool call: they come as text when it wants a tool and may not call one. Never for a buyer. */
export const MARKUP = /<\|?\/?tool_|<\|/;

/** Open models put the JSON into a fence, or think aloud before it, or forget about it. null = there is no answer at all. */
export function parseFinal(raw: string): Final | null {
  const s = raw.replace(/<think>[\s\S]*?(<\/think>|$)|<\|channel>[\s\S]*?(<channel\|>|$)/g, "").trim();
  if (MARKUP.test(s)) return null;
  const from = s.indexOf("{");
  const to = s.lastIndexOf("}");
  if (from >= 0 && to > from) {
    try {
      const o = JSON.parse(s.slice(from, to + 1)) as Record<string, unknown>;
      if (typeof o.text === "string" && o.text.trim()) {
        const status = STATUSES.find((x) => x === String(o.status).toLowerCase()) ?? "answered";
        return { product_ids: strings(o.product_ids), variant_ids: strings(o.variant_ids), status, text: o.text.trim() };
      }
    } catch {
      // A plain " inside the text breaks the JSON. The text is the last field, so its end is known all the same.
      const m = /^([\s\S]*?"text"\s*:\s*")([\s\S]*)"\s*\}$/.exec(s.slice(from, to + 1));
      const mended = m && `${m[1]}${m[2]!.replace(/(?<!\\)"/g, '\\"').replace(/\n/g, "\\n")}"}`;
      if (mended && mended !== s.slice(from, to + 1)) return parseFinal(mended);
    }
  }
  return s && !s.includes('"text"') && from !== 0 ? { product_ids: [], variant_ids: [], status: "answered", text: s } : null;
}

/** No Markdown and no ids of goods in a chat bubble. */
export const plain = (s: string): string => s.replace(/ ?\((?:[pv]_\w+[,;\s]*)+\)| ?\b[pv]_\w+/g, "").replace(/\*\*|__|`+|^#{1,6}\s+/gm, "").replace(/^(\s*)[*•]\s+/gm, "$1— ");
