// Buyers of a shop. The row appears with the first thing a person does as a buyer (cart, favorite, question to Mia),
// not with the first look at the shop: that saves 3 written rows per visitor (decision 59).
import { and, eq, sql, type SQL } from "drizzle-orm";
import { newId } from "../../core/ids";
import { insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { customers, type Customer, type User } from "../schema";

export async function findCustomer(db: Db, tenantId: string, tgId: number): Promise<Customer | null> {
  return (await db.select().from(customers).where(and(eq(customers.tenantId, tenantId), eq(customers.tgId, tgId))).get()) ?? null;
}

/** The buyer's settings. */
export async function setCustomer(db: Db, tenantId: string, customerId: string, set: Partial<Pick<Customer, "newsOptIn" | "cartRemindOptIn">>): Promise<void> {
  await db.update(customers).set(set).where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)));
}

/** Contact and delivery of an order, put into the next one (CK-08). Part of the order's batch. */
export function rememberContactSql(tenantId: string, customerId: string, c: { name: string; phone: string; delivery: string }): SQL[] {
  return [sql`update customers set name = ${c.name}, phone = ${c.phone}, last_delivery = ${c.delivery} where id = ${customerId} and tenant_id = ${tenantId}`];
}

export async function getCustomer(db: Db, tenantId: string, customerId: string): Promise<Customer | null> {
  return (await db.select().from(customers).where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId))).get()) ?? null;
}

/**
 * The buyer's row; made now if this is their first action. Safe to run twice at once.
 * One reminder of a forgotten cart is on until they say no; news of the shop only after they say yes.
 */
export async function ensureCustomer(db: Db, tenantId: string, user: Pick<User, "tgId" | "firstName">, now: number): Promise<Customer> {
  const found = await findCustomer(db, tenantId, user.tgId);
  if (found) return found;
  const row: Customer = { id: newId(), tenantId, tgId: user.tgId, name: user.firstName, phone: null, lastDelivery: null, newsOptIn: false, cartRemindOptIn: true, createdAt: now };
  await rawBatch(db, insertRows(customers, [row], { onConflict: sql`on conflict do nothing` }));
  const made = await findCustomer(db, tenantId, user.tgId);
  if (!made) throw new Error("ensureCustomer: row missing after insert");
  return made;
}
