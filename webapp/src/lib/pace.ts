// How fast an answer is written on the screen (pure: tested in tests/webapp.test.ts).

/** Letters per second when there is nothing to catch up with. */
export const PACE = 55;
/** What has come is written in about this long: Mia never lags behind much. */
const BEHIND_S = 0.8;
/** Everything has come: the end is a little quicker. */
const LAST_S = 0.45;
/** The pace itself changes smoothly, or every new sentence would be a dash. */
const EASE_MS = 180;

/** The pace after `ms` more, when so many letters are left. */
export function paceOf(now: number, left: number, ms: number, last: boolean): number {
  const wanted = Math.max(PACE, left / (last ? LAST_S : BEHIND_S));
  return now + (wanted - now) * (1 - Math.exp(-ms / EASE_MS));
}

/** How much of `shown` a corrected text still has. */
export function common(shown: string, text: string): number {
  let n = 0;
  while (n < shown.length && shown[n] === text[n]) n++;
  return n;
}

/** `n` letters, never half of an emoji. */
export const cut = (text: string, n: number): string => text.slice(0, /[\uD800-\uDBFF]/.test(text[n - 1] ?? "") ? n + 1 : n);
