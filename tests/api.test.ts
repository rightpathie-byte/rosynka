import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/core/clock";
import { copySections } from "../src/db/repos/sections";
import { app } from "../src/index";
import { IHOR, OLENA, signInitData, testApi, type Call, type TestApi } from "./helpers/api";
import { NOW, preset } from "./helpers/shop";

let api: TestApi;
let olena: Call;
const realNow = clock.now;
beforeEach(() => {
  api = testApi();
  olena = api.as(OLENA);
});
afterEach(() => {
  clock.now = realNow;
});
const sandbox = () => (api.t.sqlite.prepare("select id from tenants").get() as { id: string }).id;

describe("entry", () => {
  it("AC-01: no initData, a forged one, an old one → 401", async () => {
    const call = async (auth?: string) => {
      const r = await app.request("/api/me", { headers: auth ? { Authorization: auth } : {} }, api.env);
      return [r.status, ((await r.json()) as { error: { code: string } }).error.code];
    };
    expect(await call()).toEqual([401, "UNAUTHORIZED"]);
    expect(await call("tma hash=1&user=%7B")).toEqual([401, "UNAUTHORIZED"]);
    expect(await call(`tma ${await signInitData(OLENA, NOW / 1000, "1:other")}`)).toEqual([401, "UNAUTHORIZED"]);
    expect(await call(`tma ${await signInitData(OLENA, NOW / 1000 - 86_401)}`)).toEqual([401, "INIT_DATA_EXPIRED"]);
    expect(api.t.written.total).toBe(0);
  });

  it("AC-02: who you are comes only from initData", async () => {
    await api.as(IHOR)("PATCH", "/me", { lang: "uk" });
    const r = await olena("PATCH", "/me", { lang: "en", tgId: IHOR.id });
    expect([r.status, r.body.error.code]).toEqual([422, "VALIDATION"]);
    expect((await api.as(IHOR)("GET", "/me")).body.me.lang).toBe("uk");
  });

  it("/me: a new visitor of the demo; language, onboarding and news stay", async () => {
    expect((await olena("GET", "/me")).body.me).toEqual({
      firstName: "Олена",
      demoView: "buyer",
      lang: "uk",
      mode: "demo",
      role: null,
      staff: true,
      shopName: "Rosynka",
      onboarded: false,
      newsOptIn: false, cartRemindOptIn: true,
      demoDay: "2026-12-19",
      cartCount: 0,
      developer: null,
    });
    const r = await olena("PATCH", "/me", { lang: "en", onboarded: true, newsOptIn: true });
    expect(r.body.me).toMatchObject({ lang: "en", onboarded: true, newsOptIn: true });
    expect((await olena("GET", "/me")).body.me).toMatchObject({ lang: "en", onboarded: true, newsOptIn: true });
  });

  it("the developer's contact: only a plain username", async () => {
    for (const [value, shown] of [["@some_dev", "some_dev"], ["https://evil.example", null]] as const) {
      api.env.CONTACT_TELEGRAM = value;
      expect((await olena("GET", "/me")).body.me.developer).toBe(shown);
    }
  });

  it("DM-08: the demo's allowance of changes → DEMO_LIMIT; over the rate → RATE_LIMITED", async () => {
    await olena("GET", "/me");
    api.t.sqlite.exec("update tenants set demo_changes = 300");
    expect((await olena("PUT", "/favorites/p_calm")).body.error.code).toBe("DEMO_LIMIT");
    expect((await olena("GET", "/shop")).status).toBe(200);
    api.env.RL_READ = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    expect((await olena("GET", "/shop")).body.error.code).toBe("RATE_LIMITED");
  });
});

describe("storefront", () => {
  it("B-02: /shop has categories, banners, hits by popularity and new products", async () => {
    const { body } = await olena("GET", "/shop");
    expect([body.categories.length, body.banners.length]).toEqual([6, 3]);
    expect(body.hits.length).toBeGreaterThan(3);
    expect(body.fresh.length).toBeGreaterThan(1);
    const popularity = body.hits.map((p: { popularity: number }) => p.popularity);
    expect(popularity).toEqual([...popularity].sort((a, b) => b - a));
    expect(body.settings).toMatchObject({ freeDeliveryFrom: 150_000 });
    expect(body.payments).toEqual({ online: false, cod: true });
  });

  it("/catalog: ETag, and 304 while nothing has changed; a purchase changes it", async () => {
    const first = await olena("GET", "/catalog");
    const etag = first.headers.get("ETag")!;
    expect(first.body.products).toHaveLength(29);
    expect(JSON.stringify(first.body).length).toBeLessThan(60_000);
    const again = await olena("GET", "/catalog", undefined, { "If-None-Match": `W/${etag}` });
    expect([again.status, again.body]).toEqual([304, null]);
    api.t.sqlite.prepare("insert into stock_overrides (tenant_id, variant_id, stock, reserved) values (?, 'v_calm_150', 5, 2)").run(sandbox());
    const changed = await olena("GET", "/catalog", undefined, { "If-None-Match": etag });
    expect(changed.status).toBe(200);
    const variants = changed.body.products.flatMap((p: { variants: { id: string }[] }) => p.variants);
    expect(variants.find((v: { id: string }) => v.id === "v_calm_150")).toMatchObject({ stock: 3, reserved: 0 });
  });

  it("B-05: a product with its texts; a hidden or unknown one → 404 and not in the catalog", async () => {
    const { body } = await olena("GET", "/products/p_barrier");
    expect(body.product).toMatchObject({ id: "p_barrier", variants: [{ id: "v_barrier_50" }, { id: "v_barrier_100" }] });
    expect(body.product.descUk.length).toBeGreaterThan(20);
    expect((await olena("GET", "/products/p_nope")).status).toBe(404);
    await copySections(api.t.db, sandbox(), preset(), ["products"]);
    api.t.sqlite.exec("update products set visible = 0 where id = 'p_barrier'");
    expect((await olena("GET", "/products/p_barrier")).status).toBe(404);
    expect((await olena("GET", "/catalog")).body.products).toHaveLength(28);
  });

  it("B-06: favorites of one buyer, the latest first", async () => {
    await olena("PUT", "/favorites/p_calm");
    clock.now = () => NOW + 1;
    await olena("PUT", "/favorites/p_barrier");
    await olena("PUT", "/favorites/p_barrier");
    expect((await olena("PUT", "/favorites/p_nope")).status).toBe(404);
    expect((await olena("GET", "/favorites")).body.productIds).toEqual(["p_barrier", "p_calm"]);
    expect((await api.as(IHOR)("GET", "/favorites")).body.productIds).toEqual([]);
    await olena("DELETE", "/favorites/p_calm");
    expect((await olena("GET", "/favorites")).body.productIds).toEqual(["p_barrier"]);
  });
});
