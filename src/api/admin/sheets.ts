// The owner's spreadsheet (A-09, F-A10).
import { Hono } from "hono";
import { sheetLinkSchema, type SheetsDto } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { prepareSheet, serviceAccount, SheetsError } from "../../core/sheets/client";
import { connectSheet, syncState } from "../../db/repos/sheets";
import type { Env } from "../../env";
import { sheetOf, spreadsheetId, spreadsheetUrl } from "../../shop/sheetRow";
import { body, type ApiCtx, type AppEnv } from "../context";

async function dto(env: Env, { db, tenant }: ApiCtx, sheetsId = tenant.sheetsId): Promise<SheetsDto> {
  const demo = tenant.mode === "demo";
  const { late, writtenAt } = sheetsId ? await syncState(db, tenant.id) : { late: false, writtenAt: null };
  return { serviceEmail: demo ? null : (serviceAccount(env)?.email ?? null), url: sheetsId ? spreadsheetUrl(sheetsId) : null, demo, late: late && !demo, writtenAt };
}

export const adminSheetRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await dto(c.env, c.var.ctx)))
  .put("/", async (c) => {
    const { db, tenant, now } = c.var.ctx;
    const { link } = await body(c, sheetLinkSchema);
    // The demo's spreadsheet is one for everybody.
    if (tenant.mode === "demo" || !serviceAccount(c.env)) fail("FORBIDDEN");
    const id = spreadsheetId(link) ?? fail("VALIDATION", { fields: ["link"] });
    try {
      await prepareSheet(c.env, now, id, sheetOf(false));
    } catch (e) {
      if (e instanceof SheetsError && e.noAccess) fail("SHEETS_NO_ACCESS");
      throw e;
    }
    await connectSheet(db, tenant.id, id, now);
    return c.json(await dto(c.env, c.var.ctx, id));
  })
  .delete("/", async (c) => {
    const { db, tenant, now } = c.var.ctx;
    if (tenant.mode === "demo") fail("FORBIDDEN");
    await connectSheet(db, tenant.id, null, now);
    return c.json(await dto(c.env, c.var.ctx, null));
  });
