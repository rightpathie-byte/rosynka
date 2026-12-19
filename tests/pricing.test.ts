import { describe, expect, it } from "vitest";
import { uah } from "../src/core/money";
import { discountOf, itemsTotal, pricePer100, quote, quoteHash, salePercent, type PriceLine, type QuoteInput } from "../src/shop/pricing";

const line = (price: number, qty = 1, categoryId = "c_cleansing", variantId = "v"): PriceLine => ({ variantId, categoryId, price: uah(price), qty });
const calm2barrier = [line(340, 2, "c_cleansing", "v_calm_150"), line(580, 1, "c_creams", "v_barrier_50")];
const np = (lines: PriceLine[], over: Partial<QuoteInput> = {}) => quote({ lines, promo: null, delivery: "nova_poshta", freeDeliveryFrom: uah(1500), ...over });

describe("pricing", () => {
  it("PR-01: 2 × 340 + 1 × 580 = 1 260 ₴ in kopiyky", () => {
    expect(itemsTotal(calm2barrier)).toBe(126_000);
  });

  it("PR-02: percent discount, rounded down to a kopiyka", () => {
    expect(discountOf(calm2barrier, { type: "percent", value: 10, categoryId: null })).toBe(uah(126));
    expect(discountOf([{ ...line(1), price: 999 }], { type: "percent", value: 15, categoryId: null })).toBe(149); // 149.85
  });

  it("PR-03: amount discount never exceeds what it applies to", () => {
    expect(np(calm2barrier, { promo: { type: "amount", value: uah(200), categoryId: null } })).toMatchObject({ discount: uah(200), total: uah(1060) });
    expect(np([line(150)], { promo: { type: "amount", value: uah(200), categoryId: null } })).toMatchObject({ discount: uah(150), total: 0 });
  });

  it("PR-04: category discount leaves other products at full price", () => {
    expect(discountOf(calm2barrier, { type: "percent", value: 15, categoryId: "c_creams" })).toBe(uah(87));
    expect(discountOf(calm2barrier, { type: "amount", value: uah(900), categoryId: "c_creams" })).toBe(uah(580));
  });

  it("PR-05: free delivery from 1 500 ₴ after the discount", () => {
    expect(np([line(1500)])).toMatchObject({ deliveryCost: 0, total: uah(1500) });
    expect(np([line(1499)])).toMatchObject({ deliveryCost: null, total: uah(1499) });
    expect(np([line(1600)], { promo: { type: "amount", value: uah(200), categoryId: null } }).deliveryCost).toBeNull();
    expect(np([line(9000)], { freeDeliveryFrom: null })).toMatchObject({ deliveryCost: null, toFreeDelivery: null });
  });

  it("PR-06: pickup is free for any sum", () => {
    expect(np([line(190)], { delivery: "pickup" })).toMatchObject({ deliveryCost: 0, total: uah(190), toFreeDelivery: null });
  });

  it("PR-07: price per 100 ml / g, none for pieces", () => {
    expect(pricePer100(uah(580), 50, "ml")).toBe(uah(1160));
    expect(pricePer100(uah(390), 15, "g")).toBe(uah(2600));
    expect(pricePer100(uah(1590), 1, "pcs")).toBeNull();
  });

  it("PR-08: «до безкоштовної доставки ще N», nothing after the threshold", () => {
    expect(np([line(1380)]).toFreeDelivery).toBe(uah(120));
    expect(np([line(1500)]).toFreeDelivery).toBeNull();
  });

  it("PR-09: quoteHash changes with price, quantity, promo code and delivery only", async () => {
    const hash = (lines: PriceLine[], promoCode: string | null = null, delivery: "nova_poshta" | "pickup" = "nova_poshta") =>
      quoteHash({ lines, promoCode, delivery }, np(lines, { delivery }));
    const base = await hash(calm2barrier);
    expect(await hash([...calm2barrier].reverse())).toBe(base);
    const [calm, barrier] = calm2barrier as [PriceLine, PriceLine];
    const others = await Promise.all([hash([{ ...calm, price: calm.price + 1 }, barrier]), hash([{ ...calm, qty: 3 }, barrier]), hash(calm2barrier, "WELCOME10"), hash(calm2barrier, null, "pickup")]);
    expect(new Set([base, ...others]).size).toBe(5);
  });

  it("PR-10: 99 pieces of expensive goods stay whole kopiyky", () => {
    const lines = Array.from({ length: 50 }, (_, i) => ({ ...line(1, 99), price: 9_999_999, variantId: `v${i}` }));
    const q = np(lines, { promo: { type: "percent", value: 33, categoryId: null } });
    expect(q.itemsTotal).toBe(9_999_999 * 99 * 50);
    for (const n of [q.itemsTotal, q.discount, q.total]) expect(Number.isSafeInteger(n)).toBe(true);
    expect(q.discount + q.total).toBe(q.itemsTotal);
  });

  it("sale percent comes from the old price", () => {
    expect(salePercent(uah(520), uah(620))).toBe(16);
    expect(salePercent(uah(520), null)).toBeNull();
    expect(salePercent(uah(520), uah(520))).toBeNull();
  });
});
