// The team (A-10): who is in it, an invitation for a manager, removal.
import { Hono } from "hono";
import type { TeamDto } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { createInvite } from "../../data/invite";
import { removeManager, team } from "../../db/repos/team";
import type { AppEnv } from "../context";

export const adminTeamRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { db, tenant, user } = c.var.ctx;
    const members = await team(db, tenant.id);
    return c.json({ members: members.map((m) => ({ ...m, you: m.tgId === user.tgId })), canInvite: tenant.mode === "production" && !!c.env.LINK_SECRET } satisfies TeamDto);
  })
  .post("/invite", async (c) => {
    const { db, tenant, user, now } = c.var.ctx;
    // In the demo everybody who opens the bot gets a shop of their own: there is nowhere to invite to.
    if (tenant.mode !== "production" || !c.env.LINK_SECRET) fail("NOT_FOUND");
    const param = await createInvite(db, tenant.id, user.tgId, c.env.LINK_SECRET, now);
    return c.json({ link: `https://t.me/${c.env.BOT_USERNAME}?start=${param}` });
  })
  .delete("/:tgId", async (c) => {
    const { db, tenant } = c.var.ctx;
    // Owners stay: a shop must not be left without one.
    if (!(await removeManager(db, tenant.id, Number(c.req.param("tgId")) || 0))) fail("NOT_FOUND");
    return c.json({ ok: true });
  });
