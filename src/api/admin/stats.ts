// GET /stats?period=today|7d|30d (A-08).
import { Hono } from "hono";
import { PERIODS, type Period } from "../../../shared/constants";
import { fail } from "../../core/http/errors";
import { addDays, dayRangeUtc, localDate } from "../../core/time";
import { shopStats } from "../../shop/stats";
import type { AppEnv } from "../context";

const DAYS: Record<Period, number> = { today: 1, "7d": 7, "30d": 30 };

export const adminStatsRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const { source, tenant, now, tz } = c.var.ctx;
  const period = PERIODS.find((p) => p === (c.req.query("period") ?? "7d")) ?? fail("VALIDATION", { fields: ["period"] });
  const today = localDate(now, tz);
  const dates = Array.from({ length: DAYS[period] }, (_, i) => addDays(today, i + 1 - DAYS[period]));
  const range = { from: dayRangeUtc(dates[0]!, tz).from, to: dayRangeUtc(today, tz).to };
  return c.json(shopStats(await source.statsInputs(tenant, range), dates, (ms) => localDate(ms, tz)));
});
