import { describe, expect, it } from "vitest";
import { uah } from "../src/core/money";
import { localDate } from "../src/core/time";
import type { PromoCode } from "../src/data/types";
import { getCart, setCartItem, setCartPromo } from "../src/db/repos/carts";
import { ensureCustomer } from "../src/db/repos/customers";
import { getPreset } from "../src/presets";
import type { PriceLine } from "../src/shop/pricing";
import { checkPromo, normalizeCode } from "../src/shop/promo";
import { createTestDb } from "./helpers/d1";
import { NOW, preset, TZ, visit } from "./helpers/shop";

const codes = preset().promos;
const find = (raw: string) => codes.find((p) => p.code === normalizeCode(raw));
const cart = (price: number, categoryId = "c_cleansing"): PriceLine[] => [{ variantId: "v", categoryId, price: uah(price), qty: 1 }];
const check = (promo: PromoCode | undefined, lines = cart(2000), customerUses = 0) => checkPromo(promo, { lines, now: NOW, customerUses });

describe("promo codes", () => {
  it("PM-01: unknown → not_found; case and spaces do not matter", () => {
    expect(check(find("NOPE"))).toEqual({ ok: false, reason: "not_found" });
    expect(check(find(" welcome10 "))).toMatchObject({ ok: true, code: "WELCOME10", discount: { type: "percent", value: 10 } });
  });

  it("PM-02: SUMMER25 is over, with its date", () => {
    const r = check(find("SUMMER25"));
    if (r.ok || r.reason !== "expired") throw new Error("not expired");
    expect(localDate(r.validUntil, TZ)).toBe("2026-08-31");
  });

  it("PM-03: GLOW200 works from 1 200 ₴ and says how much to add", () => {
    expect(check(find("GLOW200"), cart(1000))).toEqual({ ok: false, reason: "min_total", minTotal: uah(1200), amount: uah(200) });
    expect(check(find("GLOW200"), cart(1200)).ok).toBe(true);
  });

  it("PM-04: WINTER15 needs a cream in the cart", () => {
    expect(check(find("WINTER15"))).toEqual({ ok: false, reason: "category", categoryId: "c_creams" });
    expect(check(find("WINTER15"), cart(580, "c_creams")).ok).toBe(true);
  });

  it("PM-05: WELCOME10 works once per buyer", () => {
    expect(check(find("WELCOME10"), cart(500), 1)).toEqual({ ok: false, reason: "already_used" });
    expect(check(find("WINTER15"), cart(580, "c_creams"), 1).ok).toBe(true);
  });

  it("PM-06: used up → exhausted, switched off → inactive", () => {
    const p = find("WELCOME10")!;
    expect(check({ ...p, maxUses: 5, usedCount: 5 })).toEqual({ ok: false, reason: "exhausted" });
    expect(check({ ...p, maxUses: 5, usedCount: 4 }).ok).toBe(true);
    expect(check({ ...p, active: false })).toEqual({ ok: false, reason: "inactive" });
  });

  it("PM-09: a new code replaces the previous one in the cart", async () => {
    const { db } = createTestDb();
    const { tenant, user } = await visit(db, 1);
    const c = await ensureCustomer(db, tenant.id, user, NOW);
    await setCartItem(db, tenant.id, c.id, "v_calm_150", 1, NOW);
    expect(await setCartPromo(db, tenant.id, c.id, "WELCOME10", NOW)).toBeNull();
    expect(await setCartPromo(db, tenant.id, c.id, "GLOW200", NOW + 1)).toBe("WELCOME10");
    expect(await getCart(db, tenant.id, c.id)).toMatchObject({ promoCode: "GLOW200", items: [{ variantId: "v_calm_150", qty: 1 }] });
    expect(await setCartPromo(db, tenant.id, c.id, null, NOW + 2)).toBe("GLOW200");
  });

  it("WINTER15 lasts to the end of the current month, SUMMER25 is over on any day", () => {
    for (const [now, end, summer] of [
      [Date.UTC(2026, 11, 31, 21, 59), "2026-12-31", "2026-08-31"],
      [Date.UTC(2026, 11, 31, 22, 1), "2027-01-31", "2026-08-31"],
      [Date.UTC(2028, 1, 10), "2028-02-29", "2027-08-31"],
      [Date.UTC(2027, 7, 31, 20), "2027-08-31", "2026-08-31"],
    ] as const) {
      const promos = getPreset("cosmetics", now, TZ).promos;
      const until = (code: string) => promos.find((p) => p.code === code)!.validUntil!;
      expect(localDate(until("WINTER15"), TZ)).toBe(end);
      expect(localDate(until("WINTER15") + 1, TZ)).not.toBe(end);
      expect(localDate(until("SUMMER25"), TZ)).toBe(summer);
    }
  });
});
