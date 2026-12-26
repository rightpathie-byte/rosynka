// Files kept in a private Telegram channel (06-architecture §9): free and without a payment card.
// Only the file's id is ours to remember. A file is sent as a document: Telegram recompresses photos.

export interface TelegramStore {
  token: string;
  chatId: string;
  /** Empty = https://api.telegram.org. */
  apiRoot?: string;
}

const root = (s: Pick<TelegramStore, "apiRoot">) => (s.apiRoot || "https://api.telegram.org").replace(/\/+$/, "");

interface Answer {
  ok?: boolean;
  error_code?: number;
  result?: { document?: { file_id?: string }; sticker?: { file_id?: string }; file_path?: string };
}

/** Errors never carry the address: the bot's token is in it. */
async function ask(s: Pick<TelegramStore, "token" | "apiRoot">, method: string, body: FormData | URLSearchParams): Promise<Answer> {
  let res: Response;
  try {
    res = await fetch(`${root(s)}/bot${s.token}/${method}`, { method: "POST", body });
  } catch {
    throw new Error(`Telegram ${method}: no connection`);
  }
  const answer = (await res.json().catch(() => ({}))) as Answer;
  if (!answer.ok) throw new Error(`Telegram ${method}: ${answer.error_code ?? res.status}`);
  return answer;
}

/** → file_id. */
export async function storeFile(s: TelegramStore, file: Blob, name: string): Promise<string> {
  const form = new FormData();
  form.set("chat_id", s.chatId);
  // Without it a .webp becomes a sticker.
  form.set("disable_content_type_detection", "true");
  form.set("disable_notification", "true");
  form.set("document", file, name);
  const { result } = await ask(s, "sendDocument", form);
  const id = result?.document?.file_id ?? result?.sticker?.file_id;
  if (!id) throw new Error("Telegram sendDocument: no file_id");
  return id;
}

/** The file's body, streamed: it does not pass through our code. null = Telegram has no such file. */
export async function loadFile(s: Pick<TelegramStore, "token" | "apiRoot">, fileId: string): Promise<ReadableStream | null> {
  const { result } = await ask(s, "getFile", new URLSearchParams({ file_id: fileId }));
  if (!result?.file_path) return null;
  let res: Response;
  try {
    res = await fetch(`${root(s)}/file/bot${s.token}/${result.file_path}`);
  } catch {
    throw new Error("Telegram file: no connection");
  }
  return res.ok ? res.body : null;
}

/** By the first bytes: the type the browser names is only a word. */
export function imageType(head: Uint8Array): "image/webp" | "image/jpeg" | null {
  const text = String.fromCharCode(...head.subarray(0, 12));
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "image/webp";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  return null;
}
