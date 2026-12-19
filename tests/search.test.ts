import { describe, expect, it } from "vitest";
import { inMask, SKIN_TYPES } from "../shared/constants";
import type { Catalog, CatalogProduct } from "../src/data/types";
import { buildIndex, isOneTypo, normalize, search, searchText } from "../src/shop/search";
import { preset } from "./helpers/shop";

const catalog: Catalog = preset();
const index = buildIndex(catalog);
const ids = (q: string, o?: Parameters<typeof search>[2]) => search(index, q, o).map((p) => p.id);

/** The catalog with some products changed. */
const changed = (change: (p: CatalogProduct) => Partial<CatalogProduct>) => buildIndex({ ...catalog, products: catalog.products.map((p) => ({ ...p, ...change(p) })) });

describe("search", () => {
  it("SR-01: by name, category and component, in Ukrainian and English", () => {
    expect(ids("ніацинамід")[0]).toBe("p_niacinamide");
    expect(new Set(ids("ніацинамід"))).toEqual(new Set(ids("niacinamide")));
    expect(ids("niacinamide")).toEqual(expect.arrayContaining(["p_rice", "p_matte"])); // in the components
    const serums = catalog.products.filter((p) => p.categoryId === "c_serums").map((p) => p.id);
    expect(ids("сироватки")).toEqual(expect.arrayContaining(serums));
    expect(ids("serum")).toEqual(expect.arrayContaining(serums));
    expect(ids("крем з керамідами")[0]).toBe("p_barrier");
  });

  it("SR-02: «суха шкіра» → exactly the products for dry skin", () => {
    const dry = catalog.products.filter((p) => inMask(SKIN_TYPES, p.skinTypes, "dry")).map((p) => p.id);
    expect(new Set(ids("суха шкіра"))).toEqual(new Set(dry));
    expect(ids("dry skin")).toEqual(expect.arrayContaining(dry));
  });

  it("SR-03: one typo still finds", () => {
    expect(ids("сироватко")).toContain("p_niacinamide");
    expect(ids("barier")[0]).toBe("p_barrier");
    expect(ids("niacinamdie")[0]).toBe("p_niacinamide");
    expect(ids("xyzxyz")).toEqual([]);
    expect(ids("spf 30")[0]).toBe("p_mineral");
    expect(ids("spf 40")).toEqual([]); // numbers are not guessed
    expect([isOneTypo("крем", "крем"), isOneTypo("крем", "крм"), isOneTypo("крем", "керм"), isOneTypo("крем", "корма")]).toEqual([true, true, true, false]);
  });

  it("SR-04: name above other text; bestsellers win a draw", () => {
    const found = ids("glow");
    expect(found.indexOf("p_glow")).toBeGreaterThanOrEqual(0);
    expect(found.indexOf("p_glow")).toBeLessThan(found.indexOf("p_rice")); // «glow» only in its description
    const twin = catalog.products[0]!;
    const twins = (badges: number) => buildIndex({ categories: [], products: [{ ...twin, id: "plain", badges: 0, popularity: 99 }, { ...twin, id: "other", badges, popularity: 1 }] });
    expect(search(twins(1), "calm").map((p) => p.id)).toEqual(["other", "plain"]);
    expect(search(twins(0), "calm").map((p) => p.id)).toEqual(["plain", "other"]);
  });

  it("SR-05: hidden products are never found; «лише в наявності» drops sold-out ones", () => {
    expect(ids("mist")).toContain("p_mist");
    expect(ids("mist", { inStockOnly: true })).not.toContain("p_mist");
    const held = changed((p) => ({ variants: p.variants.map((v) => ({ ...v, stock: 1, reserved: 1 })) }));
    expect(search(held, "calm", { inStockOnly: true })).toEqual([]);
    expect(search(changed((p) => ({ visible: p.id !== "p_calm" })), "calm").map((p) => p.id)).not.toContain("p_calm");
  });

  it("SR-06: 2 000 products in under 2 ms per query", () => {
    const big = buildIndex({
      categories: catalog.categories,
      products: Array.from({ length: 2000 }, (_, i) => {
        const p = catalog.products[i % catalog.products.length]!;
        return { ...p, id: `p${i}`, nameEn: `${p.nameEn} item${i}`, searchText: `${p.searchText} товар${i}` };
      }),
    });
    const queries = ["сироватка", "суха шкіра", "barier cream", "niacinamide serum", "spf 50"];
    for (const q of queries) expect(search(big, q).length, q).toBeGreaterThan(0);
    // Each query's best of many runs: other programs on the computer only ever add time.
    for (const q of queries) {
      const runs = Array.from({ length: 40 }, () => {
        const start = performance.now();
        search(big, q);
        return performance.now() - start;
      });
      expect(Math.min(...runs), q).toBeLessThan(2);
    }
  });

  it("normalizes apostrophes, case and punctuation; an empty query finds nothing", () => {
    expect(normalize("  М'ЯКИЙ м’який,  SPF-50! ")).toBe("мякий мякий spf 50");
    expect(searchText({ nameUk: "Крем", nameEn: "Cream", shortUk: "Крем!", shortEn: "cream", ingredients: [], keywords: "SOS" })).toBe("крем cream sos");
    expect(ids(" ! ")).toEqual([]);
  });
});
