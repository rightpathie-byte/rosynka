// Prices and dates on the screen: the bot's own formats (src/core/format.ts) in the shop's time zone.
import type { Lang, Unit } from "../../../shared/types";
import { formatDate, formatDateTime, formatPrice } from "../../../src/core/format";
import { localToUtc, utcToLocal } from "../../../src/core/time";
import { pricePer100 } from "../../../src/shop/pricing";
import type { T } from "../texts";

const TZ = "Europe/Kyiv";

export const price = (minor: number, lang: Lang): string => formatPrice(minor, lang);
export const date = (ms: number, lang: Lang): string => formatDate(ms, TZ, lang);
export const dateTime = (ms: number, lang: Lang): string => formatDateTime(ms, TZ, lang);
/** 0–23, in the shop. */
export const hour = (ms: number): number => Math.floor(utcToLocal(ms, TZ).minute / 60);
/** Calendar day "YYYY-MM-DD". */
export const day = (d: string, lang: Lang): string => formatDate(localToUtc(d, 12 * 60, TZ), TZ, lang);

/** «1 160 ₴ / 100 мл»; null for a set. */
export function perHundred(v: { price: number; amount: number; unit: Unit }, t: T): string | null {
  const p = pricePer100(v.price, v.amount, v.unit);
  return p === null ? null : t(v.unit === "g" ? "product.per_g" : "product.per_ml", { price: price(p, t.lang) });
}

/** The field of this language: local(product, "name", lang) → nameUk / nameEn. No English text yet → the Ukrainian one. */
export function local<K extends string>(o: Record<`${K}Uk` | `${K}En`, string>, key: K, lang: Lang): string;
export function local<K extends string>(o: Record<`${K}Uk` | `${K}En`, string | null>, key: K, lang: Lang): string | null;
export function local(o: Record<string, string | null>, key: string, lang: Lang): string | null {
  return (lang === "en" && o[`${key}En`]) || (o[`${key}Uk`] ?? null);
}

/** «14:59» of a countdown. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
