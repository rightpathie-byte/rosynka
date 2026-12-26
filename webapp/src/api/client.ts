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

export async function request<T>(method: string, path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
  const headers: Record<string, string> = { Authorization: `tma ${tg?.initData ?? ""}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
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
  return answer<T>(status, text);
}

type StreamEvent<E> = { [K in keyof E & string]: { event: K; data: E[K] } }[keyof E & string];

/** Server-sent events of a POST: EventSource can only GET. A refusal before the stream is an ordinary error. */
export async function openStream<E>(path: string, body: unknown, onEvent: (e: StreamEvent<E>) => void): Promise<void> {
  let res: Response;
  try {
    if (!navigator.onLine) throw new Error("offline");
    res = await fetch(`/api${path}`, { method: "POST", headers: { Authorization: `tma ${tg?.initData ?? ""}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    offline.set(true);
    throw new ApiFailure("NETWORK");
  }
  if (!res.ok || !res.body) {
    answer(res.status, await res.text().catch(() => ""));
    throw new ApiFailure("INTERNAL");
  }
  offline.set(false);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    let piece: ReadableStreamReadResult<Uint8Array>;
    try {
      piece = await reader.read();
    } catch {
      throw new ApiFailure("NETWORK");
    }
    if (piece.done) return;
    const blocks = (rest + decoder.decode(piece.value, { stream: true })).split("\n\n");
    rest = blocks.pop()!;
    for (const b of blocks) {
      const event = /^event: (.*)$/m.exec(b)?.[1];
      const data = /^data: (.*)$/m.exec(b)?.[1];
      if (event && data) onEvent({ event, data: JSON.parse(data) } as StreamEvent<E>);
    }
  }
}

/** Uploading takes longer, and its progress is known only to XMLHttpRequest. */
const UPLOAD_TIMEOUT_MS = 90_000;

export function upload<T>(path: string, form: FormData, onProgress: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const failed = () => {
      offline.set(true);
      reject(new ApiFailure("NETWORK"));
    };
    if (!navigator.onLine) return failed();
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.setRequestHeader("Authorization", `tma ${tg?.initData ?? ""}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = xhr.ontimeout = failed;
    xhr.onload = () => {
      try {
        resolve(answer<T>(xhr.status, xhr.responseText));
      } catch (e) {
        reject(e as Error);
      }
    };
    xhr.send(form);
  });
}

function answer<T>(status: number, text: string): T {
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
