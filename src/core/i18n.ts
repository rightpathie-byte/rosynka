import type { Lang } from "../../shared/types";
import { pluralForm } from "./plural";
import { en } from "../texts/en";
import { uk, type TextKey } from "../texts/uk";

export type { Lang, TextKey };

const dict: Record<Lang, Record<TextKey, string>> = { uk, en };

type PluralBase<K> = K extends `${infer B}.one` ? B : never;

/** «1 товар», «2 товари», «5 товарів»: keys `<base>.one/.few/.many`. */
export function plural(lang: Lang, base: PluralBase<TextKey>, n: number): string {
  return t(lang, `${base}.${pluralForm(lang, n)}` as TextKey, { n });
}

/** docs/02-prd.md: language from Telegram settings — uk → Ukrainian, anything else → English. */
export function langFromTelegram(languageCode: string | undefined): Lang {
  return languageCode?.toLowerCase().startsWith("uk") ? "uk" : "en";
}

/** Escapes a value for Telegram HTML parse mode. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Text by key with {vars}. Values are HTML-escaped (texts themselves may contain HTML tags). */
export function t(lang: Lang, key: TextKey, vars: Record<string, string | number> = {}): string {
  return dict[lang][key].replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = vars[name];
    return v === undefined ? m : escapeHtml(String(v));
  });
}

