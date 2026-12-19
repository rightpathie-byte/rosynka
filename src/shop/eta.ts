// «Отримаєте орієнтовно…» (08-payments §11.2). Pure: sent today before 16:00 Mon–Fri, otherwise the next working day,
// then 1–3 days on the way.
import { addDays, utcToLocal, weekday } from "../core/time";

const LAST_PICKUP_MINUTE = 16 * 60;

export function deliveryEta(now: number, tz: string): { from: string; to: string } {
  const { date, minute } = utcToLocal(now, tz);
  const working = (d: string) => weekday(d) < 5;
  let sent = date;
  if (!working(date) || minute >= LAST_PICKUP_MINUTE) {
    do sent = addDays(sent, 1);
    while (!working(sent));
  }
  return { from: addDays(sent, 1), to: addDays(sent, 3) };
}
