// API types shared by the Worker and the Mini App. zod schemas of request bodies join them from stage 2.
import type { ErrorCode } from "./constants";

export type { ErrorCode, Lang, Mode, PaymentStatus } from "./constants";

export interface ApiErrorBody {
  error: { code: ErrorCode; details?: Record<string, unknown> };
}
