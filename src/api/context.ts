// What every /api handler gets from the auth middleware (06-architecture §7.1).
import type { Context } from "hono";
import type { z } from "zod";
import { fail, validationDetails } from "../core/http/errors";
import type { DataSource } from "../data/source";
import type { Visit } from "../data/tenant";
import type { Db } from "../db/client";
import { ensureCustomer } from "../db/repos/customers";
import type { Customer } from "../db/schema";
import type { Env } from "../env";

/** The person is from the VERIFIED initData only — never from the request body (AC-02). */
export interface ApiCtx extends Visit {
  db: Db;
  source: DataSource;
  /** One moment for the whole request, UTC ms. */
  now: number;
  tz: string;
}

export type AppEnv = { Bindings: Env; Variables: { ctx: ApiCtx } };
export type Ctx = Context<AppEnv>;

/** For actions: the buyer's row is made if there is none. */
export const makeCustomer = async ({ db, tenant, user, customer, now }: ApiCtx): Promise<Customer> => customer ?? ensureCustomer(db, tenant.id, user, now);

/** The request body by its schema, or 422 VALIDATION with the names of the fields. */
export async function body<S extends z.ZodType>(c: Ctx, schema: S): Promise<z.output<S>> {
  const raw: unknown = await c.req.json().catch(() => null);
  const r = schema.safeParse(raw);
  return r.success ? r.data : fail("VALIDATION", validationDetails(r.error));
}

/** After the answer: the buyer does not wait for Telegram. In tests there is no execution context. */
export async function afterwards(c: Pick<Context, "executionCtx">, work: Promise<unknown>): Promise<void> {
  let wait: ((p: Promise<unknown>) => void) | null = null;
  try {
    const { executionCtx } = c;
    wait = (p) => executionCtx.waitUntil(p);
  } catch {
    /* app.request() in tests */
  }
  if (wait) wait(work);
  else await work;
}
