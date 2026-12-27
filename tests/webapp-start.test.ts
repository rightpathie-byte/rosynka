// How the page starts: in Telegram, in Telegram after a day (the session is over), in a plain browser.
import page from "../webapp/index.html?raw";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isOutside } from "../webapp/src/lib/launch";

const drawn = vi.hoisted(() => ({ page: null as unknown }));
vi.mock("react-dom/client", () => ({ createRoot: () => ({ render: (page: unknown) => void (drawn.page = page) }) }));

vi.mock("react-dom", async (original) => ({ ...(await original<typeof import("react-dom")>()), createPortal: () => null }));
// The page is drawn to a string here, and React wants a second reader of a store for that.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));

/** Runs main.tsx as the browser would; what the server is asked, and the words of the page. */
async function open({ initData = "", hash = "", language = "uk-UA", mode = "demo", status = 200 }) {
  vi.resetModules();
  vi.stubEnv("VITE_BOT_USERNAME", "some_shop_bot");
  vi.stubEnv("VITE_SHOP_MODE", mode);
  vi.stubEnv("VITE_SHOP_NAME", mode === "demo" ? "Rosynka" : "Аврора");
  const node = () => ({ style: {}, dataset: {}, appendChild: () => undefined, remove: () => undefined });
  const asked: string[] = [];
  const fetched = vi.fn(async (url: string) => {
    asked.push(url);
    return new Response(JSON.stringify(status === 200 ? {} : { error: { code: "INIT_DATA_EXPIRED" } }), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("fetch", fetched);
  vi.stubGlobal("navigator", { language, userAgent: "test", onLine: true });
  vi.stubGlobal("location", { hash, search: "", pathname: "/" });
  vi.stubGlobal("history", { replaceState: () => undefined });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  for (const name of ["addEventListener", "removeEventListener", "dispatchEvent"]) vi.stubGlobal(name, () => undefined);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("getComputedStyle", () => ({ color: "rgb(0, 0, 0)" }));
  vi.stubGlobal("document", { ...node(), documentElement: node(), body: node(), createElement: node, getElementById: node, addEventListener: () => undefined, removeEventListener: () => undefined });
  if (initData) vi.stubGlobal("Telegram", { WebApp: { initData, initDataUnsafe: { user: { language_code: "uk" } }, colorScheme: "light", platform: "ios", isVersionAtLeast: () => false, onEvent: () => undefined, expand: () => undefined, ready: () => undefined, MainButton: { setParams: () => undefined } } });
  await import("../webapp/src/main");
  await new Promise((done) => setTimeout(done, 10));
  const { blocked } = await import("../webapp/src/api/client");
  return { asked, html: renderToStaticMarkup(drawn.page as ReactElement), blocked };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("E-16a: the page opened in a plain browser", () => {
  it("says where the shop works, leads to its bot and asks the server nothing", async () => {
    const { asked, html } = await open({});
    expect(asked).toEqual([]);
    expect(html).toContain("Rosynka");
    expect(html).toContain("Магазин працює всередині Telegram");
    expect(html).toMatch(/<a href="https:\/\/t\.me\/some_shop_bot"[^>]*>.*Відкрити @some_shop_bot<\/a>/);
    expect(html).toContain("Демо: можна купити тестовою карткою");
    expect(html).not.toContain("Сесія застаріла");
  });

  it("speaks the browser's language; a real shop says nothing about a demo", async () => {
    const { html } = await open({ language: "de-DE", mode: "production" });
    expect(html).toContain("The shop works inside Telegram");
    expect(html).toContain("Open @some_shop_bot");
    expect(html).not.toContain("Demo");
    expect(html).toContain("Аврора");
    expect(html).not.toMatch(/rosynka/i);
  });
});

describe("the first screen's data is asked by the page itself, before the app's code", () => {
  const inline = /<script>([\s\S]*?)<\/script>/.exec(page)![1]!;
  const LOGIN = "user=%7B%22id%22%3A1%7D&hash=ab+c";
  /** The inline script alone, as the browser runs it first. */
  const start = (hash: string, fetched: (url: string, init?: RequestInit) => Promise<Response>) => {
    const window: Pick<Window, "__early"> = {};
    new Function("window", "location", "navigator", "fetch", "addEventListener", inline)(window, { hash }, { onLine: true }, fetched, () => undefined);
    return window.__early;
  };

  it("the same login as Telegram's script gives; without a login nothing is asked", async () => {
    const asked: [string, unknown][] = [];
    const fetched = async (url: string, init?: RequestInit) => (asked.push([url, init?.headers]), new Response("{}"));
    const early = start(`#/cart?tgWebAppData=${encodeURIComponent(LOGIN)}&tgWebAppVersion=8.0`, fetched)!;
    expect(early.initData).toBe(LOGIN);
    expect(asked).toEqual(["/api/shop", "/api/me"].map((url) => [url, { Authorization: `tma ${LOGIN}` }]));
    expect(await early.answers["/me"]).toEqual({ status: 200, text: "{}" });
    for (const hash of ["", "#/", "#/cart"]) expect(start(hash, fetched)).toBeUndefined();
    expect(asked).toHaveLength(2);
  });

  it("the app takes each answer once; a failed one and somebody else's are asked again", async () => {
    const raw = (text: string) => Promise.resolve({ status: 200, text });
    const run = async (early: Window["__early"]) => {
      vi.stubGlobal("__early", early);
      const { asked } = await open({ initData: "auth_date=1" });
      const { request } = await import("../webapp/src/api/client");
      return { asked, request };
    };
    const { asked, request } = await run({ initData: "auth_date=1", answers: { "/shop": raw('{"a":1}'), "/me": raw('{"me":2}'), "/x": Promise.resolve(null) } });
    expect(asked).not.toContain("/api/shop");
    expect(await request("GET", "/me")).toEqual({ me: 2 });
    expect(asked).toEqual([]);
    await request("GET", "/me");
    await request("GET", "/x");
    expect(asked).toEqual(["/api/me", "/api/x"]);
    expect((await run({ initData: "other", answers: { "/shop": raw("{}") } })).asked).toContain("/api/shop");
  });

  it("an early answer that never comes ends as «no connection»", async () => {
    vi.stubGlobal("__early", { initData: "auth_date=1", answers: { "/me": new Promise(() => undefined) } });
    await open({ initData: "auth_date=1" });
    const { request } = await import("../webapp/src/api/client");
    await expect(request("GET", "/me", undefined, 20)).rejects.toMatchObject({ code: "NETWORK" });
  });
});

describe("E-16: the page opened in Telegram", () => {
  it("a session that is over stays «Сесія застаріла», without the page for browsers", async () => {
    const { asked, html, blocked } = await open({ initData: "auth_date=1", status: 401 });
    expect(asked).toContain("/api/shop");
    expect(blocked.get()).toEqual({ code: "session" });
    expect(html).toContain("Сесія застаріла. Відкрийте магазин ще раз із чату.");
    expect(html).not.toContain("t.me/some_shop_bot");
  });

  it("Telegram's script has not loaded: still Telegram, not a browser", () => {
    expect(isOutside(undefined, "#tgWebAppData=query_id%3DAA&tgWebAppVersion=8.0")).toBe(false);
    expect(isOutside("query_id=AA", "")).toBe(false);
    for (const hash of ["", "#/", "#/cart"]) expect(isOutside(undefined, hash)).toBe(true);
  });
});
