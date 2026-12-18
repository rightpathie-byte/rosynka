// Date, time and price formats for bot messages (docs/04-flows.md, «Формати»). Pure functions.
// Own month tables instead of Intl: Intl's uk-UA short month is «груд.» (with a dot), the docs want «груд».
import type { Lang } from "../../shared/types";
import { MONTH_FULL, MONTH_SHORT } from "../texts/formats";
import { utcToLocal } from "./time";

const NBSP = "\u00a0";

function dateWith(months: Record<Lang, readonly string[]>, ms: number, tz: string, lang: Lang): string {
  const { date } = utcToLocal(ms, tz);
  const day = Number(date.slice(8, 10));
  const month = months[lang][Number(date.slice(5, 7)) - 1];
  return lang === "uk" ? `${day} ${month}` : `${month} ${day}`;
}

/** `{date}`: «19 груд» / «Dec 19». */
export function formatDate(ms: number, tz: string, lang: Lang): string {
  return dateWith(MONTH_SHORT, ms, tz, lang);
}

/** «19 грудня» / «December 19». */
export function formatDateFull(ms: number, tz: string, lang: Lang): string {
  return dateWith(MONTH_FULL, ms, tz, lang);
}

/** «14:30» / «2:30 PM». */
export function formatTime(ms: number, tz: string, lang: Lang): string {
  const { minute } = utcToLocal(ms, tz);
  const h = Math.floor(minute / 60);
  const mm = String(minute % 60).padStart(2, "0");
  if (lang === "uk") return `${h}:${mm}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}

/** `{datetime}`: «19 груд, 14:30» / «Dec 19, 2:30 PM». */
export function formatDateTime(ms: number, tz: string, lang: Lang): string {
  return `${formatDate(ms, tz, lang)}, ${formatTime(ms, tz, lang)}`;
}

function number(n: number, lang: Lang, fraction: number): string {
  return new Intl.NumberFormat(lang === "uk" ? "uk-UA" : "en-US", { minimumFractionDigits: fraction, maximumFractionDigits: fraction })
    .format(n)
    .replace(/\s/g, NBSP);
}

/** «4 210» / «4,210». */
export function formatCount(n: number, lang: Lang): string {
  return number(n, lang, 0);
}

/** `{price}`: «1 280 ₴» / «₴1,280». Kopiyky only when not whole. */
export function formatPrice(minor: number, lang: Lang): string {
  const n = number(minor / 100, lang, minor % 100 === 0 ? 0 : 2);
  return lang === "uk" ? `${n}${NBSP}₴` : `₴${n}`;
}
