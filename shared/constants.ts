// Lists and limits shared by the Worker and the Mini App. No zod here: the Mini App imports values from this file.

export const LANGS = ["uk", "en"] as const;
export type Lang = (typeof LANGS)[number];

export type Mode = "demo" | "production";

/** Status of one payment attempt (docs/08-payments.md). */
export type PaymentStatus = "created" | "processing" | "success" | "failure" | "expired" | "reversed";

/** API error codes (docs/06-architecture.md §7.1). */
export const ERROR_CODES = [
  "UNAUTHORIZED",
  "INIT_DATA_EXPIRED",
  "FORBIDDEN",
  "OWNER_ONLY",
  "NOT_FOUND",
  "VALIDATION",
  "OUT_OF_STOCK",
  "PRICE_CHANGED",
  "PROMO_INVALID",
  "ORDER_NOT_CANCELLABLE",
  "PAYMENT_FAILED",
  "VERSION_CONFLICT",
  "AI_LIMIT_USER",
  "AI_LIMIT_SHOP",
  "AI_UNAVAILABLE",
  "NP_UNAVAILABLE",
  "BROADCAST_TOO_SOON",
  "RATE_LIMITED",
  "DEMO_LIMIT",
  "DEMO_FULL",
  "INTERNAL",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
