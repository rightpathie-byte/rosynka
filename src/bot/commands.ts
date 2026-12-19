import type { Lang, Mode } from "../../shared/types";
import { t } from "../core/i18n";

/**
 * Commands shown in the bot's menu (setMyCommands, docs/04-flows.md §1). A command gets here together with its
 * handler, so the menu never offers something that does not answer.
 */
const READY = ["start", "shop", "orders", "mia", "help", "lang"] as const;

/** /admin is for the demo's visitors; the team of a real shop knows it without the menu. */
export function botCommands(lang: Lang, mode: Mode): { command: string; description: string }[] {
  return [...READY, ...(mode === "demo" ? (["admin"] as const) : [])].map((c) => ({ command: c, description: t(lang, `cmd.${c}`) }));
}
