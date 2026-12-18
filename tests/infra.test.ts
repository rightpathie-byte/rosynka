// Core pieces that talk to Telegram, Google and D1.
import { sql } from "drizzle-orm";
import { Api } from "grammy";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { countingD1, countingProvider, fits, SUBREQUEST_BUDGET } from "../src/core/jobs/budget";
import { paymentProvider } from "../src/core/pay/provider";
import { forgetToken, prepareSheet, serviceAccount, SheetsError, upsertRows, type SheetSpec } from "../src/core/sheets/client";
import { sendMessage, sendPhoto } from "../src/core/telegram/send";
import { chunk, D1_MAX_PARAMS, rawBatch, rowsPerInsert, valuesList } from "../src/db/batch";
import { createTestDb } from "./helpers/d1";
import { BOT_TOKEN } from "./helpers/env";
import { installFakeMono, MONO_TOKEN } from "./helpers/fakeMono";
import { installFakeSheets, SA_EMAIL, SA_JSON, SA_PEM, SHEET_TAB, type FakeSheets } from "./helpers/fakeSheets";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";

describe("JB-02: sending to Telegram", () => {
  let tg: FakeTelegram;
  beforeAll(async () => {
    tg = await startFakeTelegram();
  });
  afterAll(() => tg.close());
  beforeEach(() => {
    tg.calls.length = 0;
    tg.fail = null;
    tg.failWith = null;
  });
  const deps = (waits: number[] = [], blocked: number[] = []) => ({
    api: new Api(BOT_TOKEN, { apiRoot: tg.apiRoot }),
    sleep: async (ms: number) => void waits.push(ms),
    onBlocked: async (id: number) => void blocked.push(id),
  });

  it("403 → blocked, remembered, one attempt only", async () => {
    const blocked: number[] = [];
    tg.fail = { code: 403, description: "Forbidden: bot was blocked by the user" };
    expect(await sendMessage(deps([], blocked), 42, "hi")).toEqual({ ok: false, reason: "blocked" });
    expect(blocked).toEqual([42]);
    expect(tg.calls).toHaveLength(1);
  });

  it("429 with a short wait → once more; a long one or twice in a row → handed back", async () => {
    const waits: number[] = [];
    tg.fail = { code: 429, description: "Too Many Requests", retryAfter: 3, times: 1 };
    expect((await sendMessage(deps(waits), 42, "hi")).ok).toBe(true);
    expect(waits).toEqual([3000]);
    tg.fail = { code: 429, description: "Too Many Requests", retryAfter: 30 };
    expect(await sendMessage(deps(waits), 42, "hi")).toEqual({ ok: false, reason: "rate_limited", retryAfterS: 30 });
    tg.fail = { code: 429, description: "Too Many Requests", retryAfter: 1 };
    expect(await sendMessage(deps(waits), 42, "hi")).toEqual({ ok: false, reason: "rate_limited", retryAfterS: 1 });
    expect(waits).toEqual([3000, 1000]);
  });

  it("5xx → unavailable, other errors → error, never thrown", async () => {
    tg.fail = { code: 502, description: "Bad Gateway" };
    expect(await sendMessage(deps(), 42, "hi")).toEqual({ ok: false, reason: "unavailable" });
    tg.fail = null;
    tg.failWith = "Bad Request: chat not found";
    expect(await sendMessage(deps(), 42, "hi")).toEqual({ ok: false, reason: "error" });
  });

  it("a refused photo → the same text without it", async () => {
    tg.fail = { code: 400, description: "Bad Request: wrong file", times: 1 };
    expect((await sendPhoto(deps(), 42, "https://shop.test/x.jpg", "text")).ok).toBe(true);
    expect(tg.calls.map((c) => c.method)).toEqual(["sendPhoto", "sendMessage"]);
  });
});

describe("Google Sheets", () => {
  const FILE = "file1";
  const env = { GOOGLE_SA_KEY: SA_JSON };
  const spec: SheetSpec = {
    tab: SHEET_TAB,
    columns: [
      { title: "ID", widthPx: 280 },
      { title: "Покупець", widthPx: 115 },
      { title: "Сума", widthPx: 85 },
    ],
  };
  let google: FakeSheets;
  const tab = () => google.files.get(FILE)?.get(SHEET_TAB) ?? [];
  beforeEach(() => {
    google = installFakeSheets();
    forgetToken();
    google.files.set(FILE, new Map([["Аркуш1", [["моє"]]]]));
  });
  afterEach(() => google.restore());

  it("makes its own tab with a header, hides the id column, leaves other tabs alone", async () => {
    await prepareSheet(env, 0, FILE, spec);
    expect(tab()).toEqual([["ID", "Покупець", "Сума"]]);
    expect(google.layout).toContainEqual({
      updateDimensionProperties: { range: { sheetId: 77, dimension: "COLUMNS", startIndex: 0, endIndex: 1 }, properties: { hiddenByUser: true }, fields: "hiddenByUser" },
    });
    expect(google.files.get(FILE)?.get("Аркуш1")).toEqual([["моє"]]);
  });

  it("a new id is appended, a known one updated; a formula stays text; one token for all", async () => {
    await upsertRows(env, 0, FILE, spec, [["a", "=1+1", 10], ["b", "Ірина", 20]]);
    await upsertRows(env, 0, FILE, spec, [["a", "=1+1", 99], ["c", "Анна", 30]]);
    expect(tab().slice(1)).toEqual([["a", "=1+1", 99], ["b", "Ірина", 20], ["c", "Анна", 30]]);
    expect(google.calls.filter((c) => c === "POST token")).toHaveLength(1);
  });

  it("no access → noAccess; an outage is not", async () => {
    const error = (id: string) => prepareSheet(env, 0, id, spec).then(() => null, (e: unknown) => e as SheetsError);
    expect((await error("foreign"))?.noAccess).toBe(true);
    google.failWith = 503;
    expect((await error(FILE))?.noAccess).toBe(false);
  });

  it("the key is accepted as the JSON file or as the bare private key", () => {
    expect(serviceAccount({ GOOGLE_SA_KEY: `\ufeff${SA_JSON}\r\n` })).toEqual({ email: SA_EMAIL, pem: SA_PEM });
    expect(serviceAccount({ GOOGLE_SA_KEY: SA_PEM, GOOGLE_SA_EMAIL: SA_EMAIL })).toEqual({ email: SA_EMAIL, pem: SA_PEM.trim() });
    for (const bad of [{}, { GOOGLE_SA_KEY: SA_PEM }, { GOOGLE_SA_KEY: "{broken" }]) expect(serviceAccount(bad)).toBeNull();
  });
});

describe("D1 helpers", () => {
  const withTable = () => {
    const t = createTestDb();
    t.sqlite.exec("create table things (id text primary key, n integer check (n >= 0)); create index things_n on things (n)");
    return t;
  };

  it("inserts are split so that no statement has over 100 parameters", () => {
    expect(rowsPerInsert(12)).toBe(8);
    expect(rowsPerInsert(12, 90)).toBe(1);
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("a batch is atomic, and written rows are counted with their indexes", async () => {
    const t = withTable();
    await rawBatch(t.db, [sql`insert into things select * from (values ${valuesList([["a", 1], ["b", 2]])})`]);
    expect(t.written).toEqual({ total: 6, byTable: { things: 6 } }); // 2 rows × (1 + primary key + things_n)
    t.resetWritten();
    await expect(rawBatch(t.db, [sql`update things set n = 5 where id = 'a'`, sql`update things set n = -1 where id = 'b'`])).rejects.toThrow();
    expect(t.sqlite.prepare("select n from things order by id").all().map((r) => r.n)).toEqual([1, 2]);
    expect(t.written.total).toBe(0);
  });

  it("over 100 parameters → refused before D1", async () => {
    const t = withTable();
    const rows = Array.from({ length: D1_MAX_PARAMS / 2 + 1 }, (_, i) => [`x${i}`, i]);
    await expect(rawBatch(t.db, [sql`insert into things select * from (values ${valuesList(rows)})`])).rejects.toThrow(/Too many/);
  });
});

describe("subrequest budget of a cron run", () => {
  it("counts D1 statements, batches and bank calls", async () => {
    const counter = { n: 0 };
    const t = createTestDb();
    t.sqlite.exec("create table things (id text primary key)");
    const d1 = countingD1(t.d1, counter);
    await d1.prepare("insert into things values (?)").bind("a").run();
    await d1.batch([d1.prepare("insert into things values (?)").bind("b"), d1.prepare("select * from things")]);
    expect(counter.n).toBe(2);
    const mono = installFakeMono();
    try {
      await countingProvider(paymentProvider({ PAYMENT_PROVIDER: "mono", MONO_TOKEN })!, counter).cancelInvoice("none").catch(() => {});
    } finally {
      mono.restore();
    }
    expect(counter.n).toBe(3);
    expect([fits(counter, SUBREQUEST_BUDGET - 3), fits(counter, SUBREQUEST_BUDGET - 2)]).toEqual([true, false]);
  });
});
