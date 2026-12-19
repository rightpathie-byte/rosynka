import { Hono } from "hono";
import { fail } from "../core/http/errors";
import { addFavorite, listFavorites, removeFavorite } from "../db/repos/favorites";
import { customerOf, makeCustomer, type AppEnv } from "./context";

export const favoriteRoutes = new Hono<AppEnv>()
  .get("/favorites", async (c) => {
    const { db, tenant } = c.var.ctx;
    const customer = await customerOf(c.var.ctx);
    return c.json({ productIds: customer ? await listFavorites(db, tenant.id, customer.id) : [] });
  })
  .put("/favorites/:productId", async (c) => {
    const { db, tenant, source, now } = c.var.ctx;
    const id = c.req.param("productId");
    if (!(await source.product(tenant, id))?.visible) fail("NOT_FOUND");
    await addFavorite(db, tenant.id, (await makeCustomer(c.var.ctx)).id, id, now);
    return c.json({ ok: true });
  })
  .delete("/favorites/:productId", async (c) => {
    const { db, tenant } = c.var.ctx;
    const customer = await customerOf(c.var.ctx);
    if (customer) await removeFavorite(db, tenant.id, customer.id, c.req.param("productId"));
    return c.json({ ok: true });
  });
