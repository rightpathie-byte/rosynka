// Opens the bank's page. In the demo a word about the test card goes first (D-DEMO-PAY).
import type { T } from "../texts";
import { ask } from "./dialog";
import { openLink } from "./telegram";

/** 08-payments §3.1: mono's test mode takes any number that passes the Luhn check. */
const TEST_CARD = "4111 1111 1111 1111 · 12/30 · 123";

export async function payAt(url: string, demo: boolean, t: T): Promise<void> {
  if (demo && (await ask({ title: t("pay.demo.title"), lines: [t("pay.demo.text", { test_card_hint: TEST_CARD })], ok: t("pay.demo.ok"), other: t("pay.demo.cancel") })) !== "ok") return;
  openLink(url);
}
