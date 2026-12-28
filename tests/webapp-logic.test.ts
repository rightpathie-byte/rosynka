// Pure logic of the Mini App: filters, phone numbers, the cart on the phone, links, countdown, steps of an order.
import { describe, expect, it, vi } from "vitest";
import { CONCERNS, ERROR_CODES, SKIN_TYPES, toMask } from "../shared/constants";
import type { CardDto, CartDto, CartLineDto, ReorderDto } from "../shared/types";
import { overlay, type Wanted } from "../webapp/src/lib/cartOverlay";
import { applyFilters, cardVariant, countFilters, NO_FILTERS } from "../webapp/src/lib/filters";
import { clock } from "../webapp/src/lib/format";
import { callTarget, routeFromStart } from "../webapp/src/lib/launch";
import { normalizePhone, showPhone } from "../webapp/src/lib/phone";
import { arrived, rise } from "../webapp/src/lib/rise";

vi.stubGlobal("window", globalThis);

const card = (id: string, over: Partial<CardDto> & { price?: number; stock?: number } = {}): CardDto => {
  const { price = 100, stock = 5, ...rest } = over;
  return { id, categoryId: "c1", nameUk: id, nameEn: id, skinTypes: 0, concerns: 0, badges: 0, popularity: 0, sort: 0, image: null, variants: [{ id: `v_${id}`, price, oldPrice: null, stock, reserved: 0 }], ...rest } as unknown as CardDto;
};

describe("filters (B-03)", () => {
  const list = [
    card("a", { skinTypes: toMask(SKIN_TYPES, ["dry"]), concerns: toMask(CONCERNS, ["redness"]), price: 300, popularity: 1 }),
    card("b", { skinTypes: toMask(SKIN_TYPES, ["dry", "oily"]), price: 100, popularity: 3 }),
    card("c", { categoryId: "c2", skinTypes: toMask(SKIN_TYPES, ["oily"]), concerns: toMask(CONCERNS, ["redness"]), price: 200, stock: 0, popularity: 2, badges: 2 }),
  ];
  const ids = (f: Partial<typeof NO_FILTERS>) => applyFilters(list, { ...NO_FILTERS, ...f }).map((p) => p.id);

  it("any in a group, all between groups; sorting", () => {
    expect(ids({})).toEqual(["b", "c", "a"]);
    expect(ids({ skin: ["dry", "oily"] })).toHaveLength(3);
    expect(ids({ skin: ["dry"], concerns: ["redness"] })).toEqual(["a"]);
    expect(ids({ category: "c2" })).toEqual(["c"]);
    expect(ids({ priceFrom: 200, priceTo: 300, inStock: true })).toEqual(["a"]);
    expect([ids({ sort: "cheap" }), ids({ sort: "dear" }), ids({ sort: "new" })]).toEqual([["b", "c", "a"], ["a", "c", "b"], ["c", "b", "a"]]);
  });

  it("the number on the button counts groups; a card shows the first variant that can be bought", () => {
    expect(countFilters({ ...NO_FILTERS, skin: ["dry", "oily"], priceFrom: 1, priceTo: 2, category: "c1" })).toBe(2);
    expect(cardVariant({ variants: [{ ...list[2]!.variants[0]! }, { ...list[0]!.variants[0]! }] }).id).toBe("v_a");
  });
});

describe("phone", () => {
  it("every usual spelling → one form; nonsense → null", () => {
    for (const s of ["+380671234567", "380 67 123 45 67", "067 123-45-67", "80671234567", "67 1234567"]) expect(normalizePhone(s), s).toBe("+380671234567");
    for (const s of ["", "123", "+48123456789", "0671234", "+3800671234567"]) expect(normalizePhone(s), s).toBeNull();
    expect([showPhone("0671234567"), showPhone("067")]).toEqual(["+380 67 123 45 67", "067"]);
  });
});

describe("cart on the phone", () => {
  const line = (id: string, qty: number, available = 5): CartLineDto => ({ variantId: id, qty, available, state: "ok", price: 100 }) as unknown as CartLineDto;
  const cart = { items: [line("a", 1), line("b", 2)], count: 3, totals: { total: 300 } } as unknown as CartDto;
  const want = (id: string, qty: number, available = 5): [string, Wanted] => [id, { line: line(id, 0, available), qty }];

  it("taps the server has not heard of: changed, removed, added; sums stay the server's", () => {
    const now = overlay(cart, new Map([want("a", 3), want("b", 0), want("c", 1)]));
    expect(now.items.map((i) => [i.variantId, i.qty])).toEqual([["a", 3], ["c", 1]]);
    expect([now.count, now.totals.total]).toEqual([4, 300]);
    expect(overlay(cart, new Map([want("a", 9)])).items[0]!.state).toBe("short");
    expect(overlay(cart, new Map())).toBe(cart);
  });
});

describe("links and time", () => {
  it("?startapp= → a screen", () => {
    expect(["cart", "ai", "p_p_calm", "c_c_creams", "o_11-22", "x", null].map(routeFromStart)).toEqual(["/cart", "/mia", "/product/p_calm", "/catalog/c_creams", "/orders/11-22", null, null]);
  });

  it("countdown", () => {
    expect([clock(900_000), clock(59_001), clock(1), clock(-5)]).toEqual(["15:00", "1:00", "0:01", "0:00"]);
  });
});

describe("orders", () => {
  it("B-11: steps of the way; a cancelled order ends with that", async () => {
    const { steps } = await import("../webapp/src/lib/order");
    const o = { paymentMethod: "online" as const, createdAt: 1, status: "confirmed" as const, events: [{ status: "pending_payment" as const, at: 1 }, { status: "new" as const, at: 2 }, { status: "confirmed" as const, at: 3 }] };
    expect(steps(o).map((s) => s.at)).toEqual([1, 2, 3, null, null]);
    expect(steps({ ...o, status: "cancelled", events: [...o.events.slice(0, 2), { status: "cancelled", at: 4 }] }).map((s) => s.key)).toEqual(["step.placed", "step.paid", "status.cancelled"]);
    expect(steps({ ...o, paymentMethod: "cod", status: "new", events: [{ status: "new", at: 1 }] })).toHaveLength(4);
  });

  it("T-REORDER-DIFF: says what has changed, silent when nothing has", async () => {
    const { reorderText } = await import("../webapp/src/lib/order");
    const { t } = await import("../webapp/src/texts");
    const r = { added: 2, of: 2, soldOut: [], prices: [] } as unknown as ReorderDto;
    expect(reorderText(r, Object.assign(t, { lang: "uk" }) as never)).toBeNull();
    expect(reorderText({ ...r, added: 1, soldOut: [{ nameUk: "Calm", nameEn: "Calm" }] }, Object.assign(t, { lang: "uk" }) as never)).toContain("Calm");
  });

  it("A-01: «Call» leaves the Mini App on iPhone, stays a plain link elsewhere", () => {
    expect(callTarget("ios")).toBe("_blank");
    for (const p of ["android", "tdesktop", undefined]) expect(callTarget(p)).toBeUndefined();
  });

  it("TX-05: every error code has a text", async () => {
    const { ERROR_TEXT } = await import("../webapp/src/lib/errors");
    expect(Object.keys(ERROR_TEXT).sort()).toEqual([...ERROR_CODES, "NETWORK"].sort());
  });
});

describe("the words of a chat rise softly", () => {
  /** An answer grows by a line of 24 px every 60 ms, 20 lines, at 60 frames a second. */
  const path = (hitch = 0) => {
    let now = { at: 400, speed: 0 };
    let to = 400;
    const steps: number[] = [];
    for (let i = 0; i < 200; i++) {
      if (i % 4 === 0 && i < 80) to -= 24;
      const next = rise(now, to, i === hitch && hitch ? 800 : 1000 / 60);
      steps.push(now.at - next.at);
      now = next;
      expect(now.at).toBeGreaterThanOrEqual(to - 1e-9);
    }
    return { steps, now, to };
  };

  it("line after line is one movement: no leap by a line, no step back, and the end is reached", () => {
    const { steps, now, to } = path();
    expect(Math.max(...steps)).toBeLessThan(10);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps.slice(1).map((s, i) => Math.abs(s - steps[i]!)))).toBeLessThan(2);
    expect(arrived(now, to)).toBe(true);
  });

  it("a hitch of the phone is not a leap, and a clock that goes back does nothing", () => {
    expect(Math.max(...path(40).steps)).toBeLessThan(24);
    expect(rise({ at: 10, speed: -50 }, 0, -5)).toEqual({ at: 10, speed: -50 });
    expect(arrived({ at: 0.2, speed: -300 }, 0)).toBe(false);
  });
});
