// GET/PATCH /me: the person, their language and role, and what the first screen needs to know.
import { Hono } from "hono";
import { demoViewSchema, patchMeSchema, type MeDto } from "../../shared/types";
import { effectiveRole } from "../core/auth/roles";
import { remindOf } from "../bot/cartRemind";
import { CHANGE_COST, MAX_DEMO_CHANGES } from "../core/demo/budget";
import { fail } from "../core/http/errors";
import { resetDemo } from "../data/tenant";
import { countDemoChanges } from "../db/repos/demo";
import { cartCount } from "../db/repos/carts";
import { setCustomer } from "../db/repos/customers";
import { setDemoView } from "../db/repos/tenants";
import { setUser } from "../db/repos/users";
import { body, makeCustomer, type AppEnv, type Ctx } from "./context";
import { developerOf } from "../env";

async function me(c: Ctx): Promise<MeDto> {
  const { db, tenant, user, role, member, customer } = c.var.ctx;
  return {
    firstName: user.firstName,
    lang: user.lang,
    mode: tenant.mode,
    role,
    staff: (role ?? member) !== null,
    demoView: tenant.mode === "demo" ? tenant.demoView : null,
    shopName: tenant.name,
    onboarded: user.onboarded,
    newsOptIn: customer?.newsOptIn ?? false,
    cartRemindOptIn: customer?.cartRemindOptIn ?? true,
    cartCount: customer ? await cartCount(db, tenant.id, customer.id) : 0,
    demoDay: tenant.demoDay,
    developer: developerOf(c.env),
  };
}

export const profileRoutes = new Hono<AppEnv>()
  // The demo's role switch (F-A1). In a real shop there is no such address (AC-11).
  .post("/demo/view", async (c) => {
    const { db, tenant, user, member } = c.var.ctx;
    if (tenant.mode !== "demo") fail("NOT_FOUND");
    const { view } = await body(c, demoViewSchema);
    if (view !== tenant.demoView) await setDemoView(db, tenant.id, view);
    const now = { ...tenant, demoView: view };
    c.set("ctx", { ...c.var.ctx, tenant: now, role: effectiveRole(now, member, user.tgId, c.env.INITIAL_OWNER_IDS) });
    return c.json({ me: await me(c) });
  })
  // «Скинути демо» (F-D3).
  .post("/demo/reset", async (c) => {
    const { db, tenant, now } = c.var.ctx;
    if (tenant.mode !== "demo") fail("NOT_FOUND");
    if (!(await countDemoChanges(db, tenant.id, CHANGE_COST.heavy - CHANGE_COST.ordinary, MAX_DEMO_CHANGES))) fail("DEMO_LIMIT");
    c.set("ctx", { ...c.var.ctx, tenant: await resetDemo(db, c.env, tenant, now, false) });
    return c.json({ me: await me(c) });
  })
  // The cart reminder at once: a visitor does not wait for two hours (F-D3).
  .post("/demo/cart-reminder", async (c) => {
    const { db, tenant, user, customer, now } = c.var.ctx;
    if (tenant.mode !== "demo") fail("NOT_FOUND");
    const r = customer && (await remindOf(c.env, db, tenant, customer, user.lang, now));
    return c.json({ result: !r ? "empty" : r.ok ? "sent" : "failed" });
  })
  .get("/me", async (c) => c.json({ me: await me(c) }))
  .patch("/me", async (c) => {
    const { db, tenant, user } = c.var.ctx;
    const { newsOptIn, cartRemindOptIn, ...own } = await body(c, patchMeSchema);
    if (Object.keys(own).length > 0) await setUser(db, user.tgId, own);
    const asBuyer = { ...(newsOptIn !== undefined && { newsOptIn }), ...(cartRemindOptIn !== undefined && { cartRemindOptIn }) };
    let { customer } = c.var.ctx;
    if (Object.keys(asBuyer).length > 0) {
      customer = { ...(await makeCustomer(c.var.ctx)), ...asBuyer };
      await setCustomer(db, tenant.id, customer.id, asBuyer);
    }
    c.set("ctx", { ...c.var.ctx, user: { ...user, ...own }, customer });
    return c.json({ me: await me(c) });
  });
