// The admin part is a file of its own (stage 13): nothing a buyer loads may need it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { uk } from "../webapp/src/texts/uk";
import { ukAdmin } from "../webapp/src/texts/uk.admin";

/** Files reached from the entry by static imports: what is in the first download. */
function firstDownload(entry: string): Map<string, string> {
  const files = new Map<string, string>();
  const visit = (path: string): void => {
    const file = ["", ".tsx", ".ts", "/index.ts"].map((e) => path + e).find((p) => existsSync(p) && statSync(p).isFile());
    if (!file || files.has(file)) return;
    const text = readFileSync(file, "utf8");
    files.set(file, text);
    for (const m of text.matchAll(/^(?:import|export)(?! type)[^;=]*?["'](\.[^"']+)["']/gm)) visit(join(dirname(file), m[1]!));
  };
  visit(entry);
  return files;
}

describe("first download", () => {
  const files = firstDownload("webapp/src/main.tsx");

  it("has the buyer's screens and none of the admin part", () => {
    const names = [...files.keys()].map((f) => f.replaceAll("\\", "/"));
    expect(names).toContain("webapp/src/screens/Checkout.tsx");
    expect(names.filter((f) => f.includes("/screens/admin/") || f.endsWith(".admin.ts"))).toEqual([]);
  });

  it("has every text its code names", () => {
    const missing: string[] = [];
    for (const [file, code] of files) for (const m of code.matchAll(/["']((?:adm)\.[\w.]+)["']/g)) if (!(m[1]! in uk)) missing.push(`${file}: ${m[1]}`);
    expect(missing).toEqual([]);
  });

  it("has no animation engine: only <LazyMotion> and the light parts", () => {
    const heavy = [...files].filter(([, code]) => /import \{[^}]*\b(?:motion|dom[A-Z]\w+)\b[^}]*\} from "motion\/react"/.test(code));
    expect(heavy.map(([file]) => file)).toEqual([]);
    expect([...files.keys()].some((file) => file.replaceAll("\\", "/").endsWith("webapp/src/lib/animations.ts"))).toBe(false);
  });

  it("no text is in both files", () => {
    expect(Object.keys(ukAdmin).filter((k) => k in uk)).toEqual([]);
  });
});
