import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearNpCache, searchCities, searchWarehouses } from "../src/integrations/novaposhta";
import { OLENA, testApi } from "./helpers/api";
import { testEnv } from "./helpers/env";

let server: Server;
let url: string;
let answer: unknown;
let hang = false;
const calls: { calledMethod: string; methodProperties: Record<string, string> }[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c: Buffer) => (raw += c.toString()));
    req.on("end", () => {
      calls.push(JSON.parse(raw));
      if (!hang) res.end(JSON.stringify(answer));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  clearNpCache();
  calls.length = 0;
  hang = false;
});

const env = () => testEnv({ NP_API_KEY: "test-key", NP_API_URL: url });
const CITIES = { success: true, data: [{ TotalCount: 2, Addresses: [{ Present: "м. Львів, Львівська обл.", DeliveryCity: "city-ref-1" }, { Present: "с. Без відділень", DeliveryCity: "" }] }] };
const WAREHOUSES = {
  success: true,
  data: [
    { Ref: "w1", Description: "Відділення №12 (до 30 кг на одне місце): вул. Городоцька, 1", ShortAddress: "Львів, Городоцька, 1", Number: "12", CategoryOfWarehouse: "Branch", PlaceMaxWeightAllowed: "30", TotalMaxWeightAllowed: "0" },
    { Ref: "w2", Description: 'Поштомат "Нова Пошта" №5001: вул. Зелена, 2', Number: "5001", CategoryOfWarehouse: "Postomat", PlaceMaxWeightAllowed: "0", TotalMaxWeightAllowed: "20" },
  ],
};

describe("Nova Poshta", () => {
  it("NP-01: cities and branches in one shape; lockers are marked", async () => {
    answer = CITIES;
    expect(await searchCities(env(), " льв ")).toEqual([{ ref: "city-ref-1", name: "м. Львів, Львівська обл." }]);
    answer = WAREHOUSES;
    expect(await searchWarehouses(env(), "city-ref-1", "")).toEqual([
      { ref: "w1", name: "Відділення №12 (до 30 кг на одне місце)", address: "вул. Городоцька, 1", type: "branch", number: "12", maxWeight: 30 },
      { ref: "w2", name: 'Поштомат "Нова Пошта" №5001', address: "вул. Зелена, 2", type: "locker", number: "5001", maxWeight: 20 },
    ]);
  });

  it("NP-02: the same question again does not go to the API", async () => {
    answer = CITIES;
    await searchCities(env(), "Львів");
    await searchCities(env(), "львів ");
    expect(calls).toHaveLength(1);
    answer = WAREHOUSES;
    await searchWarehouses(env(), "city-ref-1", "12");
    await searchWarehouses(env(), "city-ref-2", "12");
    expect(calls.slice(1).map((c) => c.methodProperties.CityRef)).toEqual(["city-ref-1", "city-ref-2"]);
  });

  it("without a key the directory is asked all the same", async () => {
    answer = CITIES;
    expect(await searchCities(testEnv({ NP_API_KEY: undefined, NP_API_URL: url }), "Львів")).toHaveLength(1);
    expect(calls[0]).toMatchObject({ apiKey: "" });
  });

  it("NP-03: a bad key, no answer in 4 s → NP_UNAVAILABLE, and it is not cached", async () => {
    answer = { success: false, data: [], errorCodes: ["20000200068"] };
    await expect(searchCities(env(), "Львів")).rejects.toMatchObject({ code: "NP_UNAVAILABLE" });
    hang = true;
    const start = performance.now();
    await expect(searchCities(env(), "Львів")).rejects.toMatchObject({ code: "NP_UNAVAILABLE" });
    expect(performance.now() - start).toBeGreaterThan(3900);
    hang = false;
    answer = CITIES;
    expect(await searchCities(env(), "Львів")).toHaveLength(1);
  }, 10_000);

  it("NP-04: shorter than 2 letters → nothing, without the API", async () => {
    expect(await searchCities(env(), " л ")).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("the route: a wrong city → VALIDATION", async () => {
    const call = testApi({ NP_API_KEY: "k", NP_API_URL: url }).as(OLENA);
    answer = CITIES;
    expect((await call("GET", `/delivery/cities?q=${encodeURIComponent("Львів")}`)).body.cities).toHaveLength(1);
    expect((await call("GET", "/delivery/warehouses?city=x")).status).toBe(422);
  });
});
