// The chat with Mia (F-AI1). The answer comes in pieces; it lives outside the screen, so leaving the chat while Mia
// writes loses nothing.
import { useQuery } from "@tanstack/react-query";
import type { CardDto, MiaContext, MiaDialogDto, MiaEvents, MiaMessageDto, MiaPick } from "../../../shared/types";
import { codeOf } from "../lib/errors";
import { createStore } from "../lib/store";
import { ApiFailure, openStream, type ClientErrorCode, request } from "./client";
import { queryClient } from "./queries";

const KEY = ["mia"];
/** A manager's answer appears by itself while the chat is open. */
const PEOPLE_MS = 8000;

export const useMia = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => request<MiaDialogDto>("GET", "/ai/dialog"),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data && q.state.data.status !== "ai" ? PEOPLE_MS : false),
  });

export interface Asking {
  question: string;
  context?: MiaContext;
  text: string;
  searching: boolean;
  failed: ClientErrorCode | null;
}
/** The question on its way; null = nothing is asked. */
export const asking = createStore<Asking | null>(null);

const patch = (p: Partial<Asking>) => {
  const now = asking.get();
  if (now) asking.set({ ...now, ...p });
};

let made = 0;
const message = (role: MiaMessageDto["role"], text: string, picks: MiaPick[] = [], id = `new-${++made}`): MiaMessageDto => ({ id, role, text, picks, at: Date.now() });
const keep = (list: MiaMessageDto[], more: Partial<Pick<MiaDialogDto, "status" | "left">> = {}, products: CardDto[] = []) =>
  queryClient.setQueryData<MiaDialogDto>(KEY, (d) => d && { ...d, ...more, messages: [...d.messages, ...list], products: [...products, ...d.products.filter((p) => !products.some((x) => x.id === p.id))] });

export async function askQuestion(question: string, context?: MiaContext): Promise<void> {
  const now = asking.get();
  if (now && !now.failed) return;
  asking.set({ question, context, text: "", searching: false, failed: null });
  // An older answer to «what is in the chat» must not wipe out the new words.
  await queryClient.cancelQueries({ queryKey: KEY });
  let shown: MiaEvents["products"] = { products: [], picks: [] };
  let handed: MiaEvents["handover"] | null = null;
  let finished = false;
  try {
    await openStream<MiaEvents>("/ai/chat", { text: question, context }, (e) => {
      if (e.event === "status") patch({ searching: true });
      else if (e.event === "delta") patch({ text: (asking.get()?.text ?? "") + e.data.text });
      else if (e.event === "replace") patch({ text: e.data.text });
      else if (e.event === "products") shown = e.data;
      else if (e.event === "handover") handed = e.data;
      else if (e.event === "error") throw new ApiFailure(e.data.code);
      else {
        finished = true;
        const text = handed ? handed.text : (asking.get()?.text ?? "").trim();
        keep([message("user", question), ...(text ? [message("assistant", text, shown.picks, e.data.messageId)] : [])], { status: e.data.status, ...(e.data.left === undefined ? {} : { left: e.data.left }) }, shown.products);
      }
    });
    if (!finished) throw new ApiFailure("NETWORK");
    asking.set(null);
  } catch (e) {
    patch({ failed: codeOf(e), text: "" });
  }
}

/** Cut off in the middle, the answer may still have been finished on the server: the chat knows. */
export async function askAgain(): Promise<void> {
  const a = asking.get();
  if (!a) return;
  if (a.failed === "NETWORK") {
    const d = await queryClient.fetchQuery({ queryKey: KEY, queryFn: () => request<MiaDialogDto>("GET", "/ai/dialog"), staleTime: 0 }).catch(() => null);
    if (!d) return;
    if (d.messages.slice(-2).some((m) => m.role === "user" && m.text === a.question)) return asking.set(null);
  }
  await askQuestion(a.question, a.context);
}

export async function callManager(): Promise<void> {
  // The question Mia could not answer goes along: nobody types it twice.
  const question = asking.get()?.failed ? asking.get()?.question : undefined;
  const { text } = await request<{ text: string | null }>("POST", "/ai/handover", { question });
  asking.set(null);
  keep([...(question ? [message("user", question)] : []), ...(text ? [message("assistant", text)] : [])], { status: "waiting_human" });
  await queryClient.invalidateQueries({ queryKey: KEY });
}
