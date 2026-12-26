// The demo's history (D-02, 06-architecture §5): orders of made-up buyers for the last 30 days. Never written to D1:
// the same seed and demo day give the same orders (DM-04). Pure.
import type { Delivery, OrderStatus } from "../../../shared/types";
import { addDays, DAY_MS, HOUR_MS, localToUtc, weekday } from "../../core/time";
import type { AdminOrder, Product } from "../../data/types";
import type { Preset } from "../../presets/types";
import { quote } from "../pricing";

export const SYNTHETIC = "syn_";
export const isSynthetic = (id: string): boolean => id.startsWith(SYNTHETIC);
const DAYS = 30;
/** Real orders of a shop start from the next one. */
const LAST_NO = 1000;

type Rng = () => number;

/** mulberry32: small, fast, good enough for a demo. */
function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]!;

const FIRST = ["Олена", "Ірина", "Наталія", "Тетяна", "Юлія", "Анна", "Марія", "Світлана", "Катерина", "Дарина", "Софія", "Вікторія", "Андрій", "Максим", "Богдан"];
/** The same for a woman and a man. */
const LAST = ["Шевчук", "Бойко", "Ткаченко", "Кравчук", "Олійник", "Поліщук", "Савченко", "Марченко", "Руденко", "Мороз", "Лисенко", "Петренко"];
const CITIES = ["Київ", "Львів", "Одеса", "Дніпро", "Харків", "Вінниця", "Полтава", "Чернівці", "Івано-Франківськ", "Тернопіль"];
/** Regulars come back. */
const BUYERS = 40;

/** Orders of a day: more at weekends; the demo day itself always has two that wait for the team. */
function howMany(age: number, date: string, rng: Rng): number {
  if (age === 0) return 2;
  const weekend = [0, 6].includes(weekday(date));
  const r = rng();
  return weekend ? (r < 0.4 ? 3 : r < 0.85 ? 2 : 1) : r < 0.12 ? 0 : r < 0.55 ? 1 : r < 0.92 ? 2 : 3;
}

/** By age in days. */
function statusOf(age: number, pickup: boolean, rng: Rng): OrderStatus {
  if (age === 0) return "new";
  if (age === 1) return rng() < 0.5 ? "confirmed" : "shipped";
  if (age === 2) return pickup ? "completed" : "shipped";
  const r = rng();
  return r < 0.88 ? "completed" : r < 0.97 ? "cancelled" : "expired";
}

/** Bestsellers more often. */
function goods(products: readonly Product[], rng: Rng): Product[] {
  const n = rng() < 0.5 ? 1 : rng() < 0.7 ? 2 : 3;
  const weight = (p: Product) => p.popularity + 5;
  const sum = products.reduce((s, p) => s + weight(p), 0);
  const found = new Set<Product>();
  for (let i = 0; i < n * 3 && found.size < n; i++) {
    let left = rng() * sum;
    found.add(products.find((p) => (left -= weight(p)) < 0) ?? products[0]!);
  }
  return [...found];
}

/** What has happened to an order by its status: the steps of its history. */
export function steps(o: Pick<AdminOrder, "status" | "createdAt" | "updatedAt">): { status: OrderStatus; at: number }[] {
  const placed = { status: "new" as const, at: o.createdAt };
  const confirmed = { status: "confirmed" as const, at: o.createdAt + HOUR_MS };
  const shipped = { status: "shipped" as const, at: o.createdAt + 5 * HOUR_MS };
  switch (o.status) {
    case "new":
      return [placed];
    case "confirmed":
      return [placed, confirmed];
    case "shipped":
      return [placed, confirmed, shipped];
    case "completed":
      return [placed, confirmed, shipped, { status: "completed", at: o.updatedAt }];
    case "expired":
      return [{ status: "pending_payment", at: o.createdAt }, { status: "expired", at: o.updatedAt }];
    default:
      return [placed, { status: o.status, at: o.updatedAt }];
  }
}

/** The latest first. `day` — the demo day, YYYY-MM-DD. */
export function generateDemoOrders(preset: Preset, tenantId: string, seed: number, day: string, tz: string): AdminOrder[] {
  const products = preset.products.filter((p) => p.visible && p.variants.length > 0);
  const promos = preset.promos.filter((p) => p.active && !p.categoryId);
  const out: AdminOrder[] = [];
  for (let age = 0; age < DAYS; age++) {
    const date = addDays(day, -age);
    // Each day is drawn on its own: it does not depend on the others.
    const rng = mulberry32(seed ^ hash(date));
    const made: AdminOrder[] = [];
    for (let i = howMany(age, date, rng); i > 0; i--) {
      const id = `${SYNTHETIC}${date}_${i}`;
      // Today's are early in the morning: the visitor's own orders come after them.
      const minute = age === 0 ? 4 * 60 + i * 20 + Math.floor(rng() * 15) : 9 * 60 + Math.floor(rng() * 12 * 60);
      const createdAt = localToUtc(date, minute, tz);
      const items = goods(products, rng).map((p) => {
        const v = pick(p.variants, rng);
        return { tenantId, orderId: id, variantId: v.id, productId: p.id, nameUk: p.nameUk, nameEn: p.nameEn, labelUk: v.labelUk, labelEn: v.labelEn, price: v.price, qty: rng() < 0.12 ? 2 : 1, image: p.images[0]?.src ?? null, categoryId: p.categoryId };
      });
      const pickup = rng() < 0.12;
      const status = statusOf(age, pickup, rng);
      const sum = items.reduce((s, x) => s + x.price * x.qty, 0);
      const promo = rng() < 0.2 ? (promos.filter((p) => sum >= (p.minTotal ?? 0))[0] ?? null) : null;
      const totals = quote({ lines: items, promo, delivery: pickup ? "pickup" : "nova_poshta", freeDeliveryFrom: preset.settings.freeDeliveryFrom });
      const n = Math.floor(rng() * BUYERS);
      const online = status === "expired" || rng() < 0.6;
      const delivery: Delivery = pickup ? { type: "pickup" } : { type: "nova_poshta", city: { name: CITIES[n % CITIES.length]! }, warehouse: { name: `Відділення №${1 + (n * 7) % 30}` } };
      const took = status === "completed" ? 3 * DAY_MS : status === "expired" ? HOUR_MS / 4 : status === "shipped" ? 5 * HOUR_MS : status === "new" ? 0 : HOUR_MS;
      made.push({
        id,
        tenantId,
        no: 0,
        customerId: `${SYNTHETIC}c${n}`,
        status,
        paymentMethod: online ? "online" : "cod",
        itemsTotal: totals.itemsTotal,
        discount: totals.discount,
        deliveryCost: totals.deliveryCost,
        total: totals.total,
        promoCode: promo?.code ?? null,
        contactName: `${FIRST[n % FIRST.length]} ${LAST[(n * 5) % LAST.length]}`,
        // Nobody can be called by mistake.
        phone: "",
        delivery: JSON.stringify(delivery),
        comment: null,
        ttn: !pickup && (status === "shipped" || status === "completed") ? `0000000000${1000 + Math.floor(rng() * 9000)}` : null,
        cancelReason: status === "cancelled" ? pick(["request", "no_contact", "out_of_stock"], rng) : null,
        holdUntil: null,
        createdAt,
        updatedAt: createdAt + took,
        version: 1,
        items: items.map(({ categoryId: _, ...x }) => x),
      });
    }
    out.push(...made.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1)));
  }
  return out.map((o, i) => ({ ...o, no: LAST_NO - i }));
}
