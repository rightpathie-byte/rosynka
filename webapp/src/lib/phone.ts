// Ukrainian phone numbers as people type them. Pure.

/** Any usual spelling → «+380XXXXXXXXX», or null. */
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, "");
  const nine = d.length === 12 && d.startsWith("380") ? d.slice(3) : d.length === 11 && d.startsWith("80") ? d.slice(2) : d.length === 10 && d.startsWith("0") ? d.slice(1) : d.length === 9 && !d.startsWith("0") ? d : null;
  return nine && /^[1-9]/.test(nine) ? `+380${nine}` : null;
}

/** «+380 67 123 45 67»; anything unfinished stays as it was typed. */
export function showPhone(input: string): string {
  const p = normalizePhone(input);
  return p ? `+380 ${p.slice(4, 6)} ${p.slice(6, 9)} ${p.slice(9, 11)} ${p.slice(11)}` : input;
}
