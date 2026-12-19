// fetch wrapper for the Worker's /api: `Authorization: tma <initData>` (06-architecture §7.1). Errors come back as
// { error: { code } } and are thrown as ApiFailure; lib/errors.ts turns a code into text.
// A failed connection is ApiFailure with code "NETWORK" (E-15).
import type { ErrorCode } from "../../../shared/constants";
import { createStore } from "../lib/store";
import { tg } from "../lib/telegram";

export type ClientErrorCode = ErrorCode | "NETWORK";

export class ApiFailure extends Error {
  constructor(
    readonly code: ClientErrorCode,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** The whole app stops: the session is over (E-16) or the demo has no free sandbox. */
export const blocked = createStore<{ code: "session" } | { code: "demo_full"; developer: string | null } | null>(null);
/** The last request did not reach the server. */
export const offline = createStore(false);

/** A request with no answer this long counts as «no connection». */
const TIMEOUT_MS = 15_000;

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Authorization: `tma ${tg?.initData ?? ""}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let status: number;
  let text: string;
  try {
    // Telegram's WebView may hold a request in airplane mode and send it later, after the screen was told it failed.
    if (!navigator.onLine) throw new Error("offline");
    const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: abort.signal });
    status = res.status;
    text = await res.text();
  } catch {
    offline.set(true);
    throw new ApiFailure("NETWORK");
  } finally {
    clearTimeout(timer);
  }
  offline.set(false);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* not JSON: a page of some proxy */
  }
  if (status >= 200 && status < 300 && parsed !== null) return parsed as T;
  const error = (parsed as { error?: { code: ErrorCode; details?: Record<string, unknown> } } | null)?.error;
  const code = error?.code ?? "INTERNAL";
  if (code === "INIT_DATA_EXPIRED" || code === "UNAUTHORIZED") blocked.set({ code: "session" });
  if (code === "DEMO_FULL") blocked.set({ code: "demo_full", developer: typeof error?.details?.developer === "string" ? error.details.developer : null });
  throw new ApiFailure(code, error?.details);
}
