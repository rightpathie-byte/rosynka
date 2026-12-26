// Calls the real Worker app (src/index.ts) as a Telegram user: signed initData, a test D1, a fixed clock.
import { clock } from "../../src/core/clock";
import { hmacSha256, toHex } from "../../src/core/crypto";
import type { Env } from "../../src/env";
import { app } from "../../src/index";
import { createTestDb, type TestDb } from "./d1";
import { BOT_TOKEN, testEnv } from "./env";
import { NOW } from "./shop";

export interface TgUser {
  id: number;
  first_name: string;
  language_code?: string;
}

export async function signInitData(user: TgUser, authDateSec: number, botToken = BOT_TOKEN): Promise<string> {
  const params = new URLSearchParams({ auth_date: String(authDateSec), query_id: "q", user: JSON.stringify(user) });
  const check = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  params.set("hash", toHex(await hmacSha256(await hmacSha256("WebAppData", botToken), check)));
  return params.toString();
}

export interface Reply {
  status: number;
  headers: Headers;
  /** Tests read answers of many shapes. */
  body: any;
}

export type Call = (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<Reply>;

export interface TestApi {
  t: TestDb;
  env: Env;
  as(user: TgUser): Call;
}

export function testApi(over: Partial<Env> = {}): TestApi {
  clock.now = () => NOW;
  const t = createTestDb();
  const env = testEnv({ DB: t.d1 as unknown as D1Database, ...over });
  return {
    t,
    env,
    as: (user) => async (method, path, body, headers = {}) => {
      const auth = `tma ${await signInitData(user, Math.floor(clock.now() / 1000))}`;
      const res = await app.request(`/api${path}`, { method, headers: { Authorization: auth, "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
      const text = await res.text();
      return { status: res.status, headers: res.headers, body: !text ? null : /event-stream/.test(res.headers.get("Content-Type") ?? "") ? text : JSON.parse(text) };
    },
  };
}

export const OLENA: TgUser = { id: 101, first_name: "Олена", language_code: "uk" };
export const IHOR: TgUser = { id: 102, first_name: "Ihor", language_code: "en" };
