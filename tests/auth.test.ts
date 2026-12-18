import { createHmac } from "node:crypto";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../shared/constants";
import { verifyInitData } from "../src/core/auth/initData";
import { ApiError, errorResponse, STATUS_OF } from "../src/core/http/errors";
import { rateLimit } from "../src/core/http/rateLimit";
import type { Env } from "../src/env";
import { BOT_TOKEN, testEnv } from "./helpers/env";

const NOW_SEC = 1_797_552_000;
const OLGA = { id: 5, first_name: "Ольга" };

/** Signed with node:crypto, not with our own code. */
function signed(user: object | null, authDate: number, token = BOT_TOKEN): string {
  const fields: Record<string, string> = { auth_date: String(authDate), query_id: "q", ...(user ? { user: JSON.stringify(user) } : {}) };
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join("\n");
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  return new URLSearchParams({ ...fields, hash: createHmac("sha256", key).update(check).digest("hex") }).toString();
}
const verify = (initData: string) => verifyInitData(initData, BOT_TOKEN, NOW_SEC);

describe("AC-01: initData", () => {
  it("valid → the user", async () => {
    expect(await verify(signed(OLGA, NOW_SEC - 60))).toEqual({ ok: true, user: OLGA, authDate: NOW_SEC - 60 });
  });

  it("signed with another token, changed after signing, without a hash → refused", async () => {
    expect(await verify(signed(OLGA, NOW_SEC, "999:other"))).toEqual({ ok: false, reason: "bad_hash" });
    const changed = new URLSearchParams(signed(OLGA, NOW_SEC));
    changed.set("user", JSON.stringify({ ...OLGA, id: 777 }));
    expect(await verify(changed.toString())).toEqual({ ok: false, reason: "bad_hash" });
    expect(await verify("")).toEqual({ ok: false, reason: "missing_hash" });
  });

  it("older than 24 h, or without a user → refused", async () => {
    expect(await verify(signed(OLGA, NOW_SEC - 24 * 3600 - 1))).toEqual({ ok: false, reason: "expired" });
    expect(await verify(signed(null, NOW_SEC))).toEqual({ ok: false, reason: "no_user" });
  });
});

describe("API errors and limits", () => {
  it("every code has an HTTP status; the body is { error: { code, details? } }", async () => {
    expect(Object.keys(STATUS_OF).sort()).toEqual([...ERROR_CODES].sort());
    const res = errorResponse("VALIDATION", { fields: ["name"] });
    expect([res.status, await res.json()]).toEqual([422, { error: { code: "VALIDATION", details: { fields: ["name"] } } }]);
  });

  it("over the limit → 429 RATE_LIMITED, counted per kind and user", async () => {
    const keys: string[] = [];
    const limiter = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: keys.length < 2 };
      },
    } as unknown as RateLimit;
    const app = new Hono<{ Bindings: Env }>();
    app.get("/x", rateLimit<{ Bindings: Env }>("write", () => 42), (c) => c.text("ok"));
    app.onError((e) => (e instanceof ApiError ? errorResponse(e.code) : new Response(null, { status: 500 })));
    const env = testEnv({ RL_WRITE: limiter });
    expect((await app.request("/x", {}, env)).status).toBe(200);
    expect((await app.request("/x", {}, env)).status).toBe(429);
    expect(keys).toEqual(["write:42", "write:42"]);
  });
});
