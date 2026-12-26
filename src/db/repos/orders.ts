// Orders in D1.
import { and, desc, eq, getTableColumns, gte, inArray, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { newId } from "../../core/ids";
import type { OrderStatus, PaymentMethod } from "../../../shared/types";
import type { AdminOrder, OrderFilter, OrderPage, StatsInputs, TimeRange } from "../../data/types";
import { inIds, insertRows } from "../batch";
import type { Db } from "../client";
import { aiDialogs, customers, orderEvents, orderItems, orders, users, type Order, type OrderEvent, type OrderItem } from "../schema";

/** The first order of a shop is № 1001. */
const FIRST_NO = 1001;

export type NewOrder = Omit<Order, "tenantId" | "no">;
export type NewOrderItem = Omit<OrderItem, "tenantId" | "orderId">;

/** The order, its lines and its first event, for one batch with moveStockSql. The number is taken inside the batch. */
export function insertOrderSql(tenantId: string, order: NewOrder, items: readonly NewOrderItem[], byTgId: number | null): SQL[] {
  return [
    ...insertRows(orders, [{ ...order, tenantId, no: 0 }], { computed: { no: sql`(select coalesce(max(no), ${FIRST_NO - 1}) + 1 from orders where tenant_id = ${tenantId})` } }),
    ...insertRows(orderItems, items.map((i) => ({ ...i, tenantId, orderId: order.id }))),
    ...insertRows(orderEvents, [{ id: newId(), tenantId, orderId: order.id, status: order.status, byTgId, note: null, at: order.createdAt }]),
  ];
}

async function withItems(db: Db, tenantId: string, rows: Order[]): Promise<AdminOrder[]> {
  if (rows.length === 0) return [];
  const items = await db.select().from(orderItems).where(and(eq(orderItems.tenantId, tenantId), inIds(orderItems.orderId, rows.map((o) => o.id))));
  return rows.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.id) }));
}

export async function getOrder(db: Db, tenantId: string, orderId: string): Promise<AdminOrder | null> {
  const rows = await db.select().from(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));
  return (await withItems(db, tenantId, rows))[0] ?? null;
}

/** The buyer's own orders, the latest first. */
export async function customerOrders(db: Db, tenantId: string, customerId: string, limit = 50): Promise<AdminOrder[]> {
  const rows = await db.select().from(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.customerId, customerId))).orderBy(desc(orders.createdAt), desc(orders.no)).limit(limit);
  return withItems(db, tenantId, rows);
}

/**
 * A new status with its event, for one batch with the stock move. An order that is not in `from` any more (or was
 * changed since `version`) stops the batch on NULL in a NOT NULL column.
 */
export function moveOrderSql(tenantId: string, order: Pick<Order, "id" | "status" | "version">, to: OrderStatus, o: { byTgId: number | null; now: number; cancelReason?: string | null; method?: PaymentMethod; ttn?: string }): SQL[] {
  return [
    sql`update orders set status = null where id = ${order.id} and tenant_id = ${tenantId} and (status <> ${order.status} or version <> ${order.version})`,
    sql`update orders set status = ${to}, version = version + 1, updated_at = ${o.now}, hold_until = null, cancel_reason = ${o.cancelReason ?? null}, payment_method = ${o.method ?? sql`payment_method`}, ttn = ${o.ttn ?? sql`ttn`} where id = ${order.id} and tenant_id = ${tenantId}`,
    ...insertRows(orderEvents, [{ id: newId(), tenantId, orderId: order.id, status: to, byTgId: o.byTgId, note: null, at: o.now }]),
  ];
}

/** Cron: orders whose time to pay is over. */
export async function unpaidOrders(db: Db, now: number, limit: number): Promise<{ id: string; tenantId: string }[]> {
  return db
    .select({ id: orders.id, tenantId: orders.tenantId })
    .from(orders)
    .where(and(eq(orders.status, "pending_payment"), lte(orders.holdUntil, now)))
    .orderBy(orders.holdUntil)
    .limit(limit);
}

export function orderMoved(e: unknown): boolean {
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  return text.includes("NOT NULL constraint failed: orders.status");
}

export async function orderHistory(db: Db, tenantId: string, orderId: string): Promise<OrderEvent[]> {
  return db.select().from(orderEvents).where(and(eq(orderEvents.tenantId, tenantId), eq(orderEvents.orderId, orderId))).orderBy(orderEvents.at);
}

/** SQLite compares only Latin letters without case, so a Ukrainian name is tried the way people write it. */
function nameForms(q: string): string[] {
  const lower = q.toLowerCase();
  return [...new Set([q, lower, lower.replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, c: string) => gap + c.toUpperCase())])];
}

function matches(q: string): SQL | undefined {
  const digits = q.replace(/\D/g, "");
  return or(
    ...nameForms(q).map((form) => sql`instr(${orders.contactName}, ${form}) > 0`),
    /^[\s#№]*\d+$/.test(q) ? eq(orders.no, Number(digits)) : undefined,
    digits.length >= 4 ? sql`instr(${orders.phone}, ${digits}) > 0` : undefined,
  );
}

export const ORDERS_PAGE = 30;

/** «<created_at>_<id>» of the last order shown; an id may have «_» in it too. */
export function cursorOf(cursor: string | undefined): { at: number | null; id: string } {
  const m = /^(\d+)_(.+)$/.exec(cursor ?? "");
  return m ? { at: Number(m[1]), id: m[2]! } : { at: null, id: "" };
}

/** The latest first. */
export async function listOrders(db: Db, tenantId: string, { status, q, cursor, limit = ORDERS_PAGE }: OrderFilter): Promise<OrderPage> {
  const query = q?.trim();
  const { at, id } = cursorOf(cursor);
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.tenantId, tenantId),
        status && inArray(orders.status, typeof status === "string" ? [status] : [...status]),
        query ? matches(query) : undefined,
        at === null ? undefined : or(lt(orders.createdAt, at), and(eq(orders.createdAt, at), lt(orders.id, id))),
      ),
    )
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { orders: await withItems(db, tenantId, page), next: rows.length > limit && last ? `${last.createdAt}_${last.id}` : null };
}

export async function countByStatus(db: Db, tenantId: string): Promise<Partial<Record<OrderStatus, number>>> {
  const rows = await db.select({ status: orders.status, n: sql<number>`count(*)` }).from(orders).where(eq(orders.tenantId, tenantId)).groupBy(orders.status);
  return Object.fromEntries(rows.map(({ status, n }) => [status, n]));
}

/** The history with the names of those who made it, and the buyer's username. */
export async function orderPeople(db: Db, tenantId: string, order: Pick<Order, "id" | "customerId">): Promise<{ history: (OrderEvent & { name: string | null })[]; buyer: { tgId: number; username: string | null } | null }> {
  const [history, buyer] = await Promise.all([
    db
      .select({ ...getTableColumns(orderEvents), name: users.firstName })
      .from(orderEvents)
      .leftJoin(users, eq(users.tgId, orderEvents.byTgId))
      .where(and(eq(orderEvents.tenantId, tenantId), eq(orderEvents.orderId, order.id)))
      .orderBy(orderEvents.at),
    db
      .select({ tgId: customers.tgId, username: users.username })
      .from(customers)
      .leftJoin(users, eq(users.tgId, customers.tgId))
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, order.customerId)))
      .get(),
  ]);
  return { history, buyer: buyer ?? null };
}

/** Everything made in the range; shop/stats.ts decides what counts as revenue. */
export async function statsRows(db: Db, tenantId: string, { from, to }: TimeRange): Promise<StatsInputs> {
  const inRange = and(eq(orders.tenantId, tenantId), gte(orders.createdAt, from), lt(orders.createdAt, to));
  const [orderRows, items, dialogs] = await db.batch([
    db.select({ id: orders.id, status: orders.status, paymentMethod: orders.paymentMethod, total: orders.total, createdAt: orders.createdAt }).from(orders).where(inRange).orderBy(orders.createdAt),
    db
      .select({ orderId: orderItems.orderId, productId: orderItems.productId, nameUk: orderItems.nameUk, nameEn: orderItems.nameEn, qty: orderItems.qty, price: orderItems.price })
      .from(orderItems)
      .where(and(eq(orderItems.tenantId, tenantId), inArray(orderItems.orderId, db.select({ id: orders.id }).from(orders).where(inRange)))),
    db
      .select({ total: sql<number>`count(*)`, handedOver: sql<number>`count(${aiDialogs.handoverAt})` })
      .from(aiDialogs)
      .where(and(eq(aiDialogs.tenantId, tenantId), gte(aiDialogs.lastAt, from), lt(aiDialogs.lastAt, to))),
  ]);
  return { orders: orderRows, items, dialogs: dialogs[0] ?? { total: 0, handedOver: 0 } };
}
