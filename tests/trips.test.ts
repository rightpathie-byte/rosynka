// How many times one after another a request goes to the database: each trip is a wait for the buyer (06-architecture §5).
import { expect, it } from "vitest";
import { OLENA, testApi } from "./helpers/api";

/** Counts trips; a batch is one. */
function counted(d1: D1Database) {
  const count = { trips: 0 };
  const run = new Set(["all", "first", "run", "raw"]);
  const originals = new WeakMap<object, D1PreparedStatement>();
  const wrap = (s: D1PreparedStatement): D1PreparedStatement => {
    const proxy = new Proxy(s, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === "bind") return (...args: unknown[]) => wrap(target.bind(...args));
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          if (run.has(String(key))) count.trips++;
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    originals.set(proxy, s);
    return proxy;
  };
  const db = {
    prepare: (sql: string) => wrap(d1.prepare(sql)),
    batch: (list: D1PreparedStatement[]) => {
      count.trips++;
      return d1.batch(list.map((s) => originals.get(s) ?? s));
    },
  };
  return { db: db as unknown as D1Database, count };
}

it("PF-01: the requests of the first screen make few trips to the database", async () => {
  const api = testApi();
  const { db, count } = counted(api.env.DB);
  api.env.DB = db;
  const call = api.as(OLENA);
  await call("GET", "/me");
  await call("PUT", "/cart/items/v_calm_150", { qty: 2 });
  const trips: Record<string, number> = {};
  for (const path of ["/me", "/shop", "/catalog", "/cart", "/orders", "/favorites"]) {
    count.trips = 0;
    expect((await call("GET", path)).status).toBe(200);
    trips[path] = count.trips;
  }
  // Two of them, the person and the shop, go at the same time.
  expect(trips).toEqual({ "/me": 3, "/shop": 3, "/catalog": 3, "/cart": 4, "/orders": 3, "/favorites": 3 });
});
