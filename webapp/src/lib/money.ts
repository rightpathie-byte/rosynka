// Hryvnias in a field ↔ kopiyky in the shop.

/** «490», «490,5», «1 200.00» → kopiyky; null = not a sum. */
export function parseMoney(typed: string): number | null {
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(typed.replace(/\s/g, ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}

/** 49050 → «490,50»; whole hryvnias have no kopiyky. */
export const showMoney = (minor: number): string => (minor % 100 === 0 ? String(minor / 100) : `${Math.floor(minor / 100)},${String(minor % 100).padStart(2, "0")}`);

/** What may be typed into such a field. */
export const moneyChars = (typed: string): string => typed.replace(/[^\d.,]/g, "").slice(0, 10);
