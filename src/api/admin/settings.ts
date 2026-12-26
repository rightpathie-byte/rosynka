// Settings of the shop (A-10): each field is saved by itself, at once.
import { Hono } from "hono";
import { parseSettings, patchSettingsSchema, type AdminSettingsDto } from "../../../shared/types";
import { getTenant, patchSettingsSql } from "../../db/repos/tenants";
import { rawBatch } from "../../db/batch";
import { fail } from "../../core/http/errors";
import type { Tenant } from "../../db/schema";
import { body, type AppEnv } from "../context";

const dto = (t: Pick<Tenant, "name" | "settings">): AdminSettingsDto => ({ name: t.name, settings: parseSettings(t.settings) });

export const adminSettingsRoutes = new Hono<AppEnv>()
  .get("/", (c) => c.json(dto(c.var.ctx.tenant)))
  .put("/", async (c) => {
    const { db, tenant } = c.var.ctx;
    const { name, ...settings } = await body(c, patchSettingsSchema);
    await rawBatch(db, patchSettingsSql(tenant.id, name, settings));
    return c.json(dto((await getTenant(db, tenant.id)) ?? fail("NOT_FOUND")));
  });
