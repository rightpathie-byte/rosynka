// What was said before, as the model gets it. Pure.
import { t, type Lang, type TextKey } from "../core/i18n";

export interface Said {
  role: "user" | "assistant";
  text: string;
}

/** The server's own words around a talk. A model that sees «I don't know» twice says it a third time. */
const SERVICE: readonly TextKey[] = ["mia.unknown", "mia.found", "msg.handover.text", "msg.handover.closed", "msg.back_to_ai.text"];
const LANGS: readonly Lang[] = ["uk", "en"];
/** Up to the first {variable}: the rest differs every time. */
const starts = SERVICE.flatMap((key) => LANGS.map((lang) => t(lang, key).split("{")[0]!));

/** The oldest first. The buyer speaks first, then each side in turn: models are taught on such talks. */
export function forModel(history: readonly Said[]): Said[] {
  const out: Said[] = [];
  for (const { role, text } of history) {
    if (role === "assistant" && (out.length === 0 || starts.some((s) => text.startsWith(s)))) continue;
    const last = out.at(-1);
    if (last?.role === role) last.text += `\n${text}`;
    else out.push({ role, text });
  }
  return out;
}
