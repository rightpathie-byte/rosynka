// Error code → text for a person (04-flows §7). The type makes every code have one (TX-05).
import { ApiFailure, type ClientErrorCode } from "../api/client";
import { t, type TextKey } from "../texts";
import { haptic } from "./telegram";
import { toast } from "./toast";

export const ERROR_TEXT: Record<ClientErrorCode, TextKey> = {
  NETWORK: "err.offline",
  UNAUTHORIZED: "err.session",
  INIT_DATA_EXPIRED: "err.session",
  FORBIDDEN: "err.no_access",
  OWNER_ONLY: "err.owner_only",
  NOT_FOUND: "err.not_found",
  VALIDATION: "err.validation",
  OUT_OF_STOCK: "err.out_of_stock",
  PRICE_CHANGED: "err.changed",
  PROMO_INVALID: "promo.inactive",
  ORDER_NOT_CANCELLABLE: "order.locked",
  PAYMENT_FAILED: "err.generic",
  VERSION_CONFLICT: "err.changed",
  AI_LIMIT_USER: "mia.limit",
  AI_LIMIT_SHOP: "adm.kb.test.limit",
  AI_UNAVAILABLE: "mia.failed",
  NP_UNAVAILABLE: "co.np_down",
  BROADCAST_TOO_SOON: "err.rate",
  SHEETS_NO_ACCESS: "adm.sheet.no_access",
  RATE_LIMITED: "err.rate",
  DEMO_LIMIT: "err.demo_limit",
  DEMO_FULL: "err.demo_full",
  INTERNAL: "err.generic",
};

export const codeOf = (e: unknown): ClientErrorCode => (e instanceof ApiFailure ? e.code : "INTERNAL");
export const errorText = (e: unknown): string => t(ERROR_TEXT[codeOf(e)]);

/** A failed action. No connection already has its own strip on the screen. */
export function showError(e: unknown): void {
  haptic.error();
  toast(errorText(e), "error");
}
