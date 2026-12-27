// One order → one row of the owner's spreadsheet (A-09, 04-flows F-A10). Pure.
import type { Delivery, OrderStatus, PaymentMethod } from "../../shared/types";
import type { SheetCell, SheetSpec } from "../core/sheets/client";
import { t, type TextKey } from "../core/i18n";
import { formatDateTime } from "../core/format";

/** Column A is the order's id (hidden): rows are found by it. */
const COLUMNS = [
  ["id", 60],
  ["no", 70],
  ["date", 130],
  ["status", 120],
  ["name", 150],
  ["phone", 130],
  ["items", 280],
  ["total", 90],
  ["discount", 80],
  ["promo", 110],
  ["delivery", 120],
  ["city", 140],
  ["warehouse", 200],
  ["ttn", 140],
  ["payment", 140],
  ["comment", 200],
] as const;

/** The spreadsheet is the owner's own document, so it speaks one language. */
const LANG = "uk";

/** A customer's spreadsheet is theirs: the demo's brand is not written there. */
export const sheetOf = (demo: boolean): SheetSpec => ({ ...SHEET, tab: demo ? "Rosynka" : t(LANG, "sheet.tab") });
export const SHEET: Pick<SheetSpec, "columns"> = { columns: COLUMNS.map(([key, widthPx]) => ({ title: t(LANG, `sheet.${key}` as TextKey), widthPx })) };

export interface SheetOrder {
  id: string;
  no: number;
  createdAt: number;
  status: OrderStatus;
  customerId: string;
  contactName: string;
  phone: string;
  items: { nameUk: string; labelUk: string; qty: number }[];
  total: number;
  discount: number;
  promoCode: string | null;
  delivery: string;
  ttn: string | null;
  paymentMethod: PaymentMethod;
  /** What has happened to the card payment. */
  paid: "none" | "paid" | "refunded";
  comment: string | null;
}

/** A stable four-digit number: says nothing about the person. */
export function buyerNumber(customerId: string): number {
  let h = 2166136261;
  for (let i = 0; i < customerId.length; i++) h = Math.imul(h ^ customerId.charCodeAt(i), 16777619) >>> 0;
  return 1000 + (h % 9000);
}

const HIDDEN = "•••";

/**
 * `open`: the demo's spreadsheet, which anybody can look at. There nothing stays that a visitor has typed (SH-03):
 * a name, a phone, an address, a comment.
 */
export function sheetRow(o: SheetOrder, tz: string, open: boolean): SheetCell[] {
  const d = JSON.parse(o.delivery) as Delivery;
  const np = d.type === "nova_poshta" ? d : null;
  const typed = (v: string) => (open && v ? HIDDEN : v);
  const payment = o.paid === "refunded" ? "sheet.pay.refunded" : o.paymentMethod === "cod" ? "sheet.pay.cod" : o.paid === "paid" ? "sheet.pay.paid" : "sheet.pay.none";
  return [
    o.id,
    o.no,
    formatDateTime(o.createdAt, tz, LANG),
    t(LANG, `sheet.status.${o.status}`),
    open ? `${t(LANG, "sheet.buyer")} #${buyerNumber(o.customerId)}` : o.contactName,
    open ? "+380 ** *** ** **" : o.phone,
    o.items.map((i) => `${i.labelUk ? `${i.nameUk}, ${i.labelUk}` : i.nameUk} × ${i.qty}`).join("\n"),
    o.total / 100,
    o.discount / 100,
    typed(o.promoCode ?? ""),
    t(LANG, np ? "sheet.delivery.np" : "sheet.delivery.pickup"),
    typed(np?.city.name ?? ""),
    typed(np?.warehouse.name ?? ""),
    typed(o.ttn ?? ""),
    t(LANG, payment),
    typed(o.comment ?? ""),
  ];
}

/** The id out of a spreadsheet's link (or the bare id); null = not a Google spreadsheet. */
export function spreadsheetId(link: string): string | null {
  const v = link.trim();
  const m = /^(?:https?:\/\/)?docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:[/?#]|$)/i.exec(v) ?? /^([\w-]{30,100})$/.exec(v);
  return m?.[1] ?? null;
}

export const spreadsheetUrl = (id: string): string => `https://docs.google.com/spreadsheets/d/${id}/edit`;
