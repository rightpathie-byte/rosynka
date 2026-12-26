// A condition inside a batch: D1 has no «if», but a statement that breaks NOT NULL rolls the whole batch back.
import { sql, type SQL } from "drizzle-orm";

/** Nothing of the batch is written if `condition` is true. */
export const stopIf = (tenantId: string, condition: SQL): SQL => sql`update tenants set settings = null where id = ${tenantId} and (${condition})`;

/** Was the batch stopped by stopIf? */
export function wasStopped(e: unknown): boolean {
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  return text.includes("NOT NULL constraint failed: tenants.settings");
}
