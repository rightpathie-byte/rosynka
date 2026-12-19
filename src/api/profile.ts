// GET/PATCH /me: the person, their language and role, and what the first screen needs to know.
import { Hono } from "hono";
import { patchMeSchema, type MeDto } from "../../shared/types";
import { cartCount } from "../db/repos/carts";
import { setCustomer } from "../db/repos/customers";
import { memberRole } from "../db/repos/tenants";
import { setUser } from "../db/repos/users";
import { body, customerOf, makeCustomer, type AppEnv, type Ctx } from "./context";
import { developerOf } from "./middleware";

async function me(c: Ctx): Promise<MeDto> {
  const { db, tenant, user, role } = c.var.ctx;
  const customer = await customerOf(c.var.ctx);
  const [count, member] = await Promise.all([customer ? cartCount(db, tenant.id, customer.id) : 0, role ?? memberRole(db, tenant.id, user.tgId)]);
  return {
    firstName: user.firstName,
    lang: user.lang,
    mode: tenant.mode,
    role,
    staff: member !== null,
    shopName: tenant.name,
    onboarded: user.onboarded,
    newsOptIn: customer?.newsOptIn ?? false,
    cartCount: count,
    developer: developerOf(c.env),
  };
}

export const profileRoutes = new Hono<AppEnv>()
  .get("/me", async (c) => c.json({ me: await me(c) }))
  .patch("/me", async (c) => {
    const { db, tenant, user } = c.var.ctx;
    const { newsOptIn, ...own } = await body(c, patchMeSchema);
    if (Object.keys(own).length > 0) await setUser(db, user.tgId, own);
    if (newsOptIn !== undefined) await setCustomer(db, tenant.id, (await makeCustomer(c.var.ctx)).id, { newsOptIn });
    c.set("ctx", { ...c.var.ctx, user: { ...user, ...own } });
    return c.json({ me: await me(c) });
  });
