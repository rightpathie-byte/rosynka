// Nova Poshta: cities and branches for the checkout (08-payments §11). Directories are never copied to D1; answers are
// cached. The directories answer without a key too (seen 2026-12-19, not promised in their docs); a real shop sets its
// own. Anything wrong → NP_UNAVAILABLE, and the buyer types the place by hand (E-14).
import type { CityDto, WarehouseDto } from "../../shared/types";
import { fail } from "../core/http/errors";
import { logError } from "../core/log";
import type { Env } from "../env";

const API_URL = "https://api.novaposhta.ua/v2.0/json/";
export const NP_TIMEOUT_MS = 4000;
export const MIN_QUERY = 2;
const DAY_S = 24 * 60 * 60;

type NpEnv = Pick<Env, "NP_API_KEY" | "NP_API_URL" | "PUBLIC_URL">;

async function call(env: NpEnv, modelName: string, calledMethod: string, methodProperties: Record<string, string>): Promise<Record<string, unknown>[]> {
  try {
    const res = await fetch(env.NP_API_URL || API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: env.NP_API_KEY ?? "", modelName, calledMethod, methodProperties }),
      signal: AbortSignal.timeout(NP_TIMEOUT_MS),
    });
    const body = (await res.json()) as { success?: boolean; data?: Record<string, unknown>[]; errorCodes?: string[] };
    if (!res.ok || !body.success || !Array.isArray(body.data)) throw new Error(`Nova Poshta ${res.status} ${(body.errorCodes ?? []).join(",")}`);
    return body.data;
  } catch (e) {
    logError("api", e, { kind: `novaposhta ${calledMethod}` });
    return fail("NP_UNAVAILABLE");
  }
}

// ── Cache: Cloudflare's Cache API (works only on an own domain, not on workers.dev) + the isolate's memory ───────────

const memory = new Map<string, { until: number; value: unknown }>();
const MEMORY_MAX = 200;

/** Tests start from an empty cache. */
export const clearNpCache = () => memory.clear();

async function cached<T>(env: NpEnv, key: string, ttlS: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const near = memory.get(key);
  if (near && near.until > now) return near.value as T;
  const shared = typeof caches === "undefined" ? null : (caches as unknown as { default: Cache }).default;
  const url = `${env.PUBLIC_URL}/cache/np/${encodeURIComponent(key)}`;
  const hit = await shared?.match(url).catch(() => undefined);
  const value = hit ? ((await hit.json()) as T) : await load();
  if (!hit) await shared?.put(url, Response.json(value, { headers: { "Cache-Control": `public, max-age=${ttlS}` } })).catch(() => {});
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value!);
  memory.set(key, { until: now + ttlS * 1000, value });
  return value;
}

const clean = (q: string) => q.trim().replace(/\s+/g, " ").slice(0, 60);
const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** searchSettlements → cities Nova Poshta delivers to. `ref` is the one getWarehouses takes. */
export function toCities(data: readonly Record<string, unknown>[]): CityDto[] {
  const found = (data[0]?.Addresses as Record<string, unknown>[] | undefined) ?? [];
  return found.flatMap((a) => {
    const ref = text(a.DeliveryCity);
    return ref && text(a.Present) ? [{ ref, name: text(a.Present) }] : [];
  });
}

export function toWarehouses(data: readonly Record<string, unknown>[]): WarehouseDto[] {
  return data.map((w) => {
    const description = text(w.Description);
    const locker = text(w.CategoryOfWarehouse) === "Postomat" || /^поштомат/i.test(description);
    // «Відділення №12 (до 30 кг): вул. Хрещатик, 1»: the name, then the address.
    const colon = description.indexOf(":");
    const limit = Number(text(w.PlaceMaxWeightAllowed)) || Number(text(w.TotalMaxWeightAllowed));
    return {
      ref: text(w.Ref),
      name: colon > 0 ? description.slice(0, colon).trim() : description,
      address: colon > 0 ? description.slice(colon + 1).trim() : text(w.ShortAddress),
      type: locker ? "locker" : "branch",
      number: text(w.Number),
      maxWeight: limit > 0 ? limit : null,
    };
  });
}

export async function searchCities(env: NpEnv, query: string): Promise<CityDto[]> {
  const q = clean(query);
  if (q.length < MIN_QUERY) return [];
  return cached(env, `city:${q.toLowerCase()}`, 7 * DAY_S, async () => toCities(await call(env, "Address", "searchSettlements", { CityName: q, Limit: "10", Page: "1" })));
}

/** An empty query gives the first branches of the city. */
export async function searchWarehouses(env: NpEnv, cityRef: string, query: string): Promise<WarehouseDto[]> {
  const q = clean(query);
  return cached(env, `wh:${cityRef}:${q.toLowerCase()}`, DAY_S, async () =>
    toWarehouses(await call(env, "Address", "getWarehouses", { CityRef: cityRef, ...(q ? { FindByString: q } : {}), Limit: "20", Page: "1", Language: "UA" })),
  );
}
