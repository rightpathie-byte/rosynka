// The demo day starts at 04:00 shop time: nobody's sandbox resets in the middle of an evening (06-architecture §5).
import { HOUR_MS, localDate, localToUtc } from "../time";

const STARTS_AT_HOUR = 4;

/** Local date of the demo day that `now` belongs to. */
export function demoDayOf(now: number, tz: string): string {
  return localDate(now - STARTS_AT_HOUR * HOUR_MS, tz);
}

/** The moment that demo day began. */
export const demoDayStart = (now: number, tz: string): number => localToUtc(demoDayOf(now, tz), STARTS_AT_HOUR * 60, tz);
