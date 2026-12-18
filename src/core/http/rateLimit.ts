// Per-user request limits on top of the Workers Rate Limiting binding (09-quality §3.4). The binding is approximate
// and per Cloudflare location — a soft guard against floods, not an exact quota.
import type { Context, MiddlewareHandler } from "hono";
import type { Env } from "../../env";
import { fail } from "./errors";

export type LimitKind = "read" | "write" | "admin" | "ai";

const BINDING = { read: "RL_READ", write: "RL_WRITE", admin: "RL_ADMIN", ai: "RL_AI" } as const satisfies Record<LimitKind, keyof Env>;

/**
 * 429 RATE_LIMITED once the user goes over the limit of `kind`. `userId` reads the Telegram id put into the context
 * by authentication, so this runs after it.
 */
export function rateLimit<E extends { Bindings: Env }>(kind: LimitKind, userId: (c: Context<E>) => number): MiddlewareHandler<E> {
  return async (c, next) => {
    const { success } = await c.env[BINDING[kind]].limit({ key: `${kind}:${userId(c)}` });
    if (!success) fail("RATE_LIMITED");
    await next();
  };
}
