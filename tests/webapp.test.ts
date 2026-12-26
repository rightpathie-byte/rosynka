// The Mini App: tokens, colors, texts in their places, starting inside Telegram.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyMainButton, mainButtonParams, routeFromHash } from "../webapp/src/lib/launch";
import { common, cut, PACE, paceOf } from "../webapp/src/lib/pace";
import { pastField } from "../webapp/src/lib/tap";

const WEBAPP = "webapp/src";
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p.replace(/\\/g, "/")];
  });
const code = files(WEBAPP).filter((f) => /\.(tsx?|css)$/.test(f));
/** Comments may mention texts and colors; only code counts. */
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const read = (f: string) => stripComments(readFileSync(f, "utf8"));

function tokens(mode: "light" | "dark"): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of read(`${WEBAPP}/theme/tokens.css`).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const own = /data-mode="(\w+)"/.exec(block[1]!)?.[1];
    if (own && own !== mode) continue;
    for (const d of block[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(d[1]!, d[2]!.trim());
  }
  return out;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Text on background people must read. */
const PAIRS: [string, string][] = [
  ...["--text", "--text-2", "--accent", "--sale", "--success", "--warning", "--danger"].flatMap((fg): [string, string][] => [
    [fg, "--bg"],
    [fg, "--surface"],
  ]),
  ["--text", "--surface-2"],
  ["--text-2", "--surface-2"],
  ["--on-accent", "--accent"],
  ["--on-accent", "--accent-hover"],
  ["--on-accent-soft", "--accent-soft"],
];

describe("design tokens", () => {
  const light = tokens("light");
  const dark = tokens("dark");
  const rows = readFileSync("docs/05-design.md", "utf8")
    .split("\n")
    .map((l) => l.split("|").map((c) => c.trim()));
  /** "rgba(0,0,0,.55)" and "rgba(0, 0, 0, 0.55)" are one color. */
  const same = (v: string) =>
    v
      .replace(/[`\s]/g, "")
      .toLowerCase()
      .replace(/,0?(\.\d+?)0*\)/, ",$1)");

  for (const [mode, map, column] of [
    ["light", light, 2],
    ["dark", dark, 3],
  ] as const) {
    it(`DS-01: ${mode}: text pairs have contrast ≥ 4.5:1`, () => {
      const low = PAIRS.map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(map.get(fg)!, map.get(bg)!) })).filter((p) => !(p.ratio >= 4.5));
      expect(low).toEqual([]);
    });

    it(`DS-02: ${mode}: the colors are those of docs/05-design.md`, () => {
      const doc = rows.filter((r) => /^`[a-z0-9-]+`$/.test(r[1] ?? "") && /^`(#|rgba)/.test(r[2] ?? ""));
      expect(doc.length).toBeGreaterThan(15);
      for (const r of doc) expect(same(map.get(`--${r[1]!.replace(/`/g, "")}`) ?? ""), r[1]).toBe(same(r[column]!));
      for (let c = 1; c <= 6; c++) {
        const row = rows.find((r) => r[1]?.startsWith(`C${c} `) && /^`#/.test(r[2] ?? ""))!;
        expect(map.get(`--pad-c${c}`)).toBe(same(row[column]!));
      }
    });
  }

  it("DS-02: both modes define the same tokens", () => {
    expect([...dark.keys()].sort()).toEqual([...light.keys()].sort());
  });

  it("DS-01: no colors or emoji in code outside theme/", () => {
    for (const f of code.filter((x) => !x.startsWith(`${WEBAPP}/theme/`))) {
      expect(read(f).match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], f).toEqual([]);
      expect(read(f).match(/\p{Extended_Pictographic}/gu) ?? [], f).toEqual([]);
    }
  });

  it("no Cyrillic text in code outside texts/", () => {
    for (const f of code.filter((x) => !x.startsWith(`${WEBAPP}/texts/`))) expect(read(f).match(/[А-Яа-яІіЇїЄєҐґ]+/g) ?? [], f).toEqual([]);
  });

  it("no zod in the Mini App: from shared/types only types", () => {
    for (const f of code.filter((x) => !x.endsWith(".css"))) {
      expect(read(f), f).not.toMatch(/from "zod/);
      for (const m of read(f).matchAll(/import (.*) from "[^"]*shared\/types"/g)) expect(m[1], f).toMatch(/^type /);
    }
  });
});

const COLORS = { ctaBg: "#111111", ctaText: "#ffffff", idleBg: "#eeeeee", idleText: "#777777" };

describe("starting inside Telegram", () => {
  it("Telegram's launch params in the hash are not a route", () => {
    for (const h of ["#tgWebAppData=query_id%3DAA&tgWebAppVersion=8.0", "", "#", "#/"]) expect(routeFromHash(h)).toBe("/");
    expect(routeFromHash("#/cart")).toBe("/cart");
    expect(routeFromHash("#/cart?tgWebAppData=x&tgWebAppVersion=8.0")).toBe("/cart");
    expect(routeFromHash("#/product/abc-1&tgWebAppData=x")).toBe("/product/abc-1");
  });

  it("a tap that began on a field keeps the keyboard, even when the field has moved from under the finger", () => {
    const on = (tag: string) => ({ closest: (s: string) => (s.split(", ").includes(tag) ? tag : null) });
    expect(pastField(on("textarea"), on("div"))).toBe(false);
    expect(pastField(on("div"), on("textarea"))).toBe(false);
    expect(pastField(on("div"), on("button"))).toBe(false);
    expect(pastField(on("div"), on("div"))).toBe(true);
    expect(pastField(null, on("div"))).toBe(true);
  });

  it("MainButton: an empty text is never sent (Telegram throws); inactive looks inactive", () => {
    expect(mainButtonParams({ text: "", visible: false, active: false, progress: false }, null)).toEqual({ is_visible: false, is_active: false });
    expect(mainButtonParams({ text: "A", visible: true, active: true, progress: false }, COLORS)).toEqual({
      text: "A",
      is_visible: true,
      is_active: true,
      color: "#111111",
      text_color: "#ffffff",
    });
    expect(mainButtonParams({ text: "A", visible: true, active: false, progress: false }, COLORS)).toMatchObject({ is_active: false, color: "#eeeeee", text_color: "#777777" });
    expect(mainButtonParams({ text: "A", visible: true, active: true, progress: true }, null).is_active).toBe(false);
  });

  it("MainButton: stays inactive after progress (Telegram's hideProgress turns it back on)", () => {
    const button = {
      isActive: true,
      isProgressVisible: true,
      setParams(p: { is_active?: boolean }) {
        if (p.is_active !== undefined) button.isActive = p.is_active;
      },
      showProgress() {
        button.isProgressVisible = true;
      },
      hideProgress() {
        button.isActive = true;
        button.isProgressVisible = false;
      },
    };
    applyMainButton(button, { text: "A", visible: true, active: false, progress: false }, null);
    expect([button.isActive, button.isProgressVisible]).toEqual([false, false]);
  });
});

it("the send button of a chat never takes the focus from the field: the keyboard stays open", () => {
  const composer = readFileSync("webapp/src/components/Composer.tsx", "utf8");
  expect(composer).toMatch(/onMouseDown=\{\(e\) => e\.preventDefault\(\)\}/);
  expect(composer).not.toMatch(/\sdisabled=/);
});

describe("Mia's answer is written smoothly", () => {
  /** Sentences that come at such moments (ms) → letters on the screen, frame by frame. */
  const run = (come: [number, number][], end: number) => {
    let at = 0;
    let pace = PACE;
    const steps: number[] = [];
    for (let ms = 0; ms < 20_000; ms += 16) {
      const target = come.filter(([t]) => t <= ms).reduce((n, [, letters]) => n + letters, 0);
      if (at >= target && ms >= end) return { steps, ms };
      if (at < target) {
        pace = paceOf(pace, target - at, 16, ms >= end);
        const next = Math.min(target, at + (pace * 16) / 1000);
        steps.push(next - at);
        at = next;
      }
    }
    throw new Error("never finished");
  };

  it("AI-18: sentences that come in lumps are never shown in lumps, and the end is not late", () => {
    const { steps, ms } = run([[0, 90], [250, 140], [500, 30], [900, 200], [1400, 120]], 1500);
    expect(Math.max(...steps)).toBeLessThan(8);
    for (let i = 1; i < steps.length - 1; i++) expect(Math.abs(steps[i]! - steps[i - 1]!)).toBeLessThan(0.8);
    expect(ms - 1500).toBeLessThan(1500);
  });

  it("a corrected answer goes on from the first different letter; an emoji is never cut in half", () => {
    expect(common("Крем лікує", "Крем живить")).toBe(5);
    expect(common("", "Так")).toBe(0);
    expect(cut("Так 💧!", 5)).toBe("Так 💧");
    expect(cut("Так 💧!", 4)).toBe("Так ");
  });
});

it("in a chat only the list of messages scrolls: the page stays still while an answer grows", () => {
  for (const f of ["screens/Mia.tsx", "screens/admin/Dialogs.tsx"]) {
    expect(read(`${WEBAPP}/${f}`)).toMatch(/className="chat flex h-\[/);
    expect(read(`${WEBAPP}/${f}`)).toContain("<ChatLog");
  }
  for (const f of ["components/ChatLog.tsx", "components/Composer.tsx", "lib/typist.ts"]) expect(read(`${WEBAPP}/${f}`)).not.toMatch(/window\.scroll|sticky/);
});

// iPhone gives its own box to date and time fields: wider than the card, whatever width: 100% says.
it("DS-03: date and time fields give up the box of the phone", () => {
  const css = read(`${WEBAPP}/index.css`);
  for (const type of ["date", "time"]) {
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.includes(`input[type="${type}"]`));
    expect(rule?.[2], type).toMatch(/appearance: none/);
    expect(rule?.[2], type).toMatch(/min-width: 0/);
  }
});
