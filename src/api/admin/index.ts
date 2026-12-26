// /api/admin/* (06-architecture §7.4): first the role, then the section.
import { Hono } from "hono";
import { SECTION_ROLE, type AdminSection } from "../../../shared/constants";
import type { AdminHomeDto, Role } from "../../../shared/types";
import { requireRole } from "../../core/auth/roles";
import { fail } from "../../core/http/errors";
import { dayRangeUtc, localDate } from "../../core/time";
import { countWaiting } from "../../db/repos/dialogs";
import { syncState } from "../../db/repos/sheets";
import { summary } from "../../shop/stats";
import { availability } from "../../shop/stock";
import type { AppEnv } from "../context";
import { adminBannerRoutes } from "./banners";
import { adminBroadcastRoutes } from "./broadcasts";
import { adminDialogRoutes } from "./dialogs";
import { adminKbRoutes } from "./kb";
import { adminMediaRoutes } from "./media";
import { adminOrderRoutes } from "./orders";
import { adminCategoryRoutes, adminProductRoutes } from "./products";
import { adminPromoRoutes } from "./promos";
import { adminSettingsRoutes } from "./settings";
import { adminSheetRoutes } from "./sheets";
import { adminStatsRoutes } from "./stats";
import { adminStockRoutes } from "./stock";
import { adminTeamRoutes } from "./team";

/** The first word of the address → its section; what is not here is not an address of the admin part. */
const SECTION_OF: Record<string, AdminSection> = {
  orders: "orders",
  stock: "stock",
  dialogs: "dialogs",
  products: "products",
  categories: "products",
  media: "products",
  promos: "promos",
  kb: "kb",
  ai: "kb",
  broadcasts: "broadcasts",
  stats: "stats",
  settings: "settings",
  banners: "settings",
  team: "team",
  sheets: "sheets",
};

/** null = there is no such section. */
function roleFor(path: string): Role | null {
  const word = /\/admin\/([\w-]+)/.exec(path)?.[1] ?? "";
  if (word === "home") return "manager";
  return Object.hasOwn(SECTION_OF, word) ? SECTION_ROLE[SECTION_OF[word]!] : null;
}

export const adminRoutes = new Hono<AppEnv>()
  .use("*", async (c, next) => {
    const { role } = c.var.ctx;
    // A buyer learns nothing, not even which sections there are (AC-03).
    requireRole(role, "manager");
    requireRole(role, roleFor(c.req.path) ?? fail("NOT_FOUND"));
    await next();
  })
  .get("/home", async (c) => {
    const { db, tenant, source, role, now, tz } = c.var.ctx;
    const [counts, questions, { products }, today, sheet] = await Promise.all([
      source.orderCounts(tenant),
      countWaiting(db, tenant.id),
      source.catalog(tenant),
      role === "owner" ? source.statsInputs(tenant, dayRangeUtc(localDate(now, tz), tz)) : null,
      role === "owner" && tenant.sheetsId && tenant.mode === "production" ? syncState(db, tenant.id) : null,
    ]);
    const low = products.filter((p) => p.visible).flatMap((p) => p.variants).filter((v) => availability(v).state === "low").length;
    return c.json({ waiting: { orders: counts.new ?? 0, questions, low }, today: today && summary(today.orders), sheetsLate: sheet?.late ?? false } satisfies AdminHomeDto);
  })
  .route("/orders", adminOrderRoutes)
  .route("/stock", adminStockRoutes)
  .route("/products", adminProductRoutes)
  .route("/categories", adminCategoryRoutes)
  .route("/media", adminMediaRoutes)
  .route("/sheets", adminSheetRoutes)
  .route("/settings", adminSettingsRoutes)
  .route("/team", adminTeamRoutes)
  .route("/promos", adminPromoRoutes)
  .route("/banners", adminBannerRoutes)
  .route("/broadcasts", adminBroadcastRoutes)
  .route("/stats", adminStatsRoutes)
  .route("/kb", adminKbRoutes)
  .route("/dialogs", adminDialogRoutes);
