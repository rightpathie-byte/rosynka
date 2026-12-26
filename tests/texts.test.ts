import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatCount, formatDate, formatDateFull, formatDateTime, formatPrice } from "../src/core/format";
import { hm, localToUtc } from "../src/core/time";
import { en } from "../src/texts/en";
import { uk } from "../src/texts/uk";
import { en as buyerEn } from "../webapp/src/texts/en";
import { enAdmin } from "../webapp/src/texts/en.admin";
import { uk as buyerUk } from "../webapp/src/texts/uk";
import { ukAdmin } from "../webapp/src/texts/uk.admin";

const webUk = { ...buyerUk, ...ukAdmin };
const webEn = { ...buyerEn, ...enAdmin };
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const sets = [
  { name: "bot", uk: uk as Record<string, string>, en: en as Record<string, string> },
  { name: "Mini App", uk: webUk as Record<string, string>, en: webEn as Record<string, string> },
];

describe("texts", () => {
  for (const set of sets) {
    it(`TX-01: every ${set.name} key exists in uk and en, none empty`, () => {
      expect(Object.keys(set.en).sort()).toEqual(Object.keys(set.uk).sort());
      for (const [key, value] of [...Object.entries(set.uk), ...Object.entries(set.en)]) expect(value.trim(), key).not.toBe("");
    });

    it(`TX-02: ${set.name} placeholders are the same in uk and en`, () => {
      for (const key of Object.keys(set.uk)) expect(placeholders(set.en[key] ?? ""), key).toEqual(placeholders(set.uk[key] ?? ""));
    });
  }

  it("bot messages are word for word from docs (msg.* → 04-flows.md, bot.* → 03-brand.md)", () => {
    const flows = readFileSync("docs/04-flows.md", "utf8");
    const brand = readFileSync("docs/03-brand.md", "utf8");
    const toDoc = (line: string) => line.replace(/<\/?b>/g, "**").replace(/<\/?i>/g, "_");
    for (const dict of [uk, en] as Record<string, string>[]) {
      for (const [key, value] of Object.entries(dict)) {
        const doc = key.startsWith("msg.") ? flows : key.startsWith("bot.") ? brand : null;
        if (!doc) continue;
        for (const line of value.split("\n")) expect(doc.includes(toDoc(line)), `${key}: «${line}»`).toBe(true);
      }
    }
  });

  it("Telegram's limits for the bot profile: name 64, about 120, description 512", () => {
    for (const dict of [uk, en]) {
      expect(dict["bot.name"].length).toBeLessThanOrEqual(64);
      expect(dict["bot.about"].length).toBeLessThanOrEqual(120);
      expect(dict["bot.description"].length).toBeLessThanOrEqual(512);
    }
  });
});

describe("TX-03: formats", () => {
  const tz = "Europe/Kyiv";
  const at = localToUtc("2026-12-19", hm("14:30"), tz);
  const plain = (s: string) => s.replace(/\u00a0/g, " ");

  it("price", () => {
    expect(plain(formatPrice(128_000, "uk"))).toBe("1 280 ₴");
    expect(formatPrice(128_000, "en")).toBe("₴1,280");
    expect(plain(formatPrice(45_050, "uk"))).toBe("450,50 ₴");
    expect(formatPrice(45_050, "en")).toBe("₴450.50");
    expect(plain(formatCount(4210, "uk"))).toBe("4 210");
  });

  it("date and time, in the shop's zone", () => {
    expect(formatDate(at, tz, "uk")).toBe("19 груд");
    expect(formatDate(at, tz, "en")).toBe("Dec 19");
    expect(formatDateFull(at, tz, "uk")).toBe("19 грудня");
    expect(formatDateTime(at, tz, "uk")).toBe("19 груд, 14:30");
    expect(formatDateTime(at, tz, "en")).toBe("Dec 19, 2:30 PM");
    expect(formatDateTime(localToUtc("2026-12-19", hm("00:05"), tz), tz, "en")).toBe("Dec 19, 12:05 AM");
  });
});
