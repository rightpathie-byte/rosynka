// Nova Poshta's cities and branches for the checkout fields (08-payments §11).
import { Hono } from "hono";
import { fail } from "../core/http/errors";
import { searchCities, searchWarehouses } from "../integrations/novaposhta";
import type { AppEnv } from "./context";

export const deliveryRoutes = new Hono<AppEnv>()
  .get("/delivery/cities", async (c) => c.json({ cities: await searchCities(c.env, c.req.query("q") ?? "") }))
  .get("/delivery/warehouses", async (c) => {
    const city = c.req.query("city") ?? "";
    if (!/^[\w-]{8,64}$/.test(city)) fail("VALIDATION", { fields: ["city"] });
    return c.json({ warehouses: await searchWarehouses(c.env, city, c.req.query("q") ?? "") });
  });
