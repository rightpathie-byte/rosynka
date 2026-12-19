import type { Lang } from "../../shared/types";
import { t } from "../core/i18n";

/**
 * Commands shown in the bot's menu (setMyCommands, docs/04-flows.md §1). A command gets here together with its
 * handler, so the menu never offers something that does not answer.
 */
const READY = ["start", "shop", "orders", "mia", "help", "lang"] as const;

export function botCommands(lang: Lang): { command: string; description: string }[] {
  return READY.map((c) => ({ command: c, description: t(lang, `cmd.${c}`) }));
}
