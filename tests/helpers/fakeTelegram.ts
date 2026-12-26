// A fake Telegram Bot API server for tests: point TELEGRAM_API_ROOT at it, read the recorded calls.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface ApiCall {
  method: string;
  body: Record<string, unknown>;
}

export interface FakeFailure {
  code: number;
  description: string;
  retryAfter?: number;
  times?: number;
}

export interface FakeTelegram {
  apiRoot: string;
  calls: ApiCall[];
  /** When set, every call except getMe answers with this Bot API error (code 400). */
  failWith: string | null;
  /** A specific error for the next `times` calls (default: until cleared), e.g. 403 or 429 with retry_after. */
  fail: FakeFailure | null;
  /** Files sent with sendDocument, by file_id. */
  files: Map<string, Buffer>;
  close(): Promise<void>;
}

const BOT_INFO = {
  id: 1000,
  is_bot: true,
  first_name: "Rosynka",
  username: "rosynka_bot",
  can_join_groups: false,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
};

export async function startFakeTelegram(): Promise<FakeTelegram> {
  const calls: ApiCall[] = [];
  const files = new Map<string, Buffer>();
  const state = { failWith: null as string | null, fail: null as FakeFailure | null };
  const server: Server = createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on("data", (c: Buffer) => parts.push(c));
    req.on("end", () => {
      const data = Buffer.concat(parts);
      const url = req.url ?? "";
      if (url.startsWith("/file/")) {
        const file = files.get(url.split("/").pop()!);
        res.statusCode = file ? 200 : 404;
        res.end(file ?? "");
        return;
      }
      const method = url.split("/").pop() ?? "";
      const form = /^multipart/.test(req.headers["content-type"] ?? "");
      const raw = data.toString(form ? "latin1" : "utf8");
      const body: Record<string, unknown> = form
        ? Object.fromEntries([...raw.matchAll(/name="(\w+)"(?:; filename="([^"]*)")?[^]*?\r\n\r\n([^]*?)\r\n--/g)].map((m) => [m[1], m[2] ?? m[3]]))
        : !raw ? {} : raw.startsWith("{") ? (JSON.parse(raw) as Record<string, unknown>) : Object.fromEntries(new URLSearchParams(raw));
      calls.push({ method, body });
      res.setHeader("Content-Type", "application/json");
      const f = state.fail;
      if (f && method !== "getMe") {
        if (f.times !== undefined && --f.times <= 0) state.fail = null;
        const parameters = f.retryAfter !== undefined ? { retry_after: f.retryAfter } : undefined;
        res.end(JSON.stringify({ ok: false, error_code: f.code, description: f.description, parameters }));
        return;
      }
      if (state.failWith && method !== "getMe") {
        res.end(JSON.stringify({ ok: false, error_code: 400, description: state.failWith }));
        return;
      }
      if (method === "sendDocument") {
        const id = `file_${files.size + 1}`;
        files.set(id, Buffer.from(/filename="[^"]*"[^]*?\r\n\r\n([^]*?)\r\n--/.exec(raw)![1]!, "latin1"));
        res.end(JSON.stringify({ ok: true, result: { message_id: calls.length, date: 0, chat: { id: 1, type: "channel" }, document: { file_id: id } } }));
        return;
      }
      if (method === "getFile") {
        const id = String(body.file_id);
        res.end(JSON.stringify(files.has(id) ? { ok: true, result: { file_id: id, file_path: `documents/${id}` } } : { ok: false, error_code: 400, description: "Bad Request" }));
        return;
      }
      const result = method === "getMe" ? BOT_INFO : { message_id: calls.length, date: 0, chat: { id: 1, type: "private" } };
      res.end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    apiRoot: `http://127.0.0.1:${port}`,
    calls,
    files,
    get failWith() {
      return state.failWith;
    },
    set failWith(v) {
      state.failWith = v;
    },
    get fail() {
      return state.fail;
    },
    set fail(v) {
      state.fail = v ? { ...v } : null;
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}
