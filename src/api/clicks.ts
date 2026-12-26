// POST /api/broadcasts/:id/click: the shop was opened from the button of a broadcast (F-A8, «Переходів»).
import { Hono } from "hono";
import { countClick } from "../db/repos/broadcasts";
import type { AppEnv } from "./context";

export const clickRoutes = new Hono<AppEnv>().post("/broadcasts/:id/click", async (c) => {
  const { db, tenant } = c.var.ctx;
  await countClick(db, tenant.id, c.req.param("id"));
  return c.json({ ok: true });
});
