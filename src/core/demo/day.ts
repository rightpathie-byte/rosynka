// The demo day starts at 04:00 shop time: nobody's sandbox resets in the middle of an evening (06-architecture §5).
import { HOUR_MS, localDate } from "../time";

const STARTS_AT_HOUR = 4;

/** Local date of the demo day that `now` belongs to. */
export function demoDayOf(now: number, tz: string): string {
  return localDate(now - STARTS_AT_HOUR * HOUR_MS, tz);
}
