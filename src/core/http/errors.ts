// API errors (06-architecture §7.1): the body is always { error: { code, details? } } with a code from ERROR_CODES.
// No human text here — the Mini App turns the code into words (04-flows).
import type { ZodError } from "zod";
import type { ApiErrorBody, ErrorCode } from "../../../shared/types";

export const STATUS_OF: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  INIT_DATA_EXPIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 422,
  OWNER_ONLY: 403,
  OUT_OF_STOCK: 409,
  PRICE_CHANGED: 409,
  PROMO_INVALID: 422,
  ORDER_NOT_CANCELLABLE: 409,
  PAYMENT_FAILED: 502,
  VERSION_CONFLICT: 409,
  AI_LIMIT_USER: 429,
  AI_LIMIT_SHOP: 429,
  AI_UNAVAILABLE: 503,
  NP_UNAVAILABLE: 503,
  BROADCAST_TOO_SOON: 429,
  SHEETS_NO_ACCESS: 422,
  RATE_LIMITED: 429,
  DEMO_LIMIT: 429,
  DEMO_FULL: 503,
  INTERNAL: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** Throws an ApiError (typed `never`, so it ends a branch). */
export function fail(code: ErrorCode, details?: Record<string, unknown>): never {
  throw new ApiError(code, details);
}

export function errorResponse(code: ErrorCode, details?: Record<string, unknown>): Response {
  const body: ApiErrorBody = { error: details ? { code, details } : { code } };
  return Response.json(body, { status: STATUS_OF[code] });
}

/** zod failure → VALIDATION with field paths only (no messages: they are English text for developers). */
export function validationDetails(err: ZodError): Record<string, unknown> {
  const fields = [...new Set(err.issues.map((i) => i.path.join(".") || "(root)"))];
  return { fields };
}
