// /api/* — the Mini App's API (06-architecture §7): initData → person → shop → handler.
import { Hono } from "hono";
import { ApiError, errorResponse } from "../core/http/errors";
import { rateLimit } from "../core/http/rateLimit";
import { logError } from "../core/log";
import { adminRoutes } from "./admin";
import { aiRoutes } from "./ai";
import { cartRoutes } from "./cart";
import { clickRoutes } from "./clicks";
import { checkoutRoutes } from "./checkout";
import type { AppEnv } from "./context";
import { deliveryRoutes } from "./delivery";
import { favoriteRoutes } from "./favorites";
import { authenticate, demoBudget } from "./middleware";
import { orderRoutes } from "./orders";
import { profileRoutes } from "./profile";
import { shopRoutes } from "./shop";

export const api = new Hono<AppEnv>();

api.onError((err, c) => {
  if (err instanceof ApiError) return errorResponse(err.code, err.details);
  logError("api", err, { kind: `${c.req.method} ${new URL(c.req.url).pathname}` });
  return errorResponse("INTERNAL");
});

const userId = (c: { var: AppEnv["Variables"] }) => c.var.ctx.user.tgId;
const limits = { read: rateLimit<AppEnv>("read", userId), write: rateLimit<AppEnv>("write", userId), admin: rateLimit<AppEnv>("admin", userId) };

api.use("*", authenticate);
api.use("*", (c, next) => (c.req.path.startsWith("/api/admin/") ? limits.admin : c.req.method === "GET" ? limits.read : limits.write)(c, next));
api.use("*", demoBudget);
for (const routes of [profileRoutes, shopRoutes, favoriteRoutes, cartRoutes, checkoutRoutes, orderRoutes, deliveryRoutes, clickRoutes, aiRoutes]) api.route("/", routes);
api.route("/admin", adminRoutes);
api.all("*", () => errorResponse("NOT_FOUND"));
