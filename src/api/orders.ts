// The buyer's own orders (B-11).
import { Hono } from "hono";
import type { OrderDetailsDto } from "../../shared/types";
import { tellAbout } from "../bot/notify";
import { fail } from "../core/http/errors";
import { logError } from "../core/log";
import { loadCart } from "../data/cart";
import { moveOrder } from "../data/moveOrder";
import { backToCart, closeInvoices, openInvoice, payDeps, paymentState, payOnDelivery, settleCancelled } from "../data/payments";
import type { AdminOrder } from "../data/types";
import type { Db } from "../db/client";
import type { Env } from "../env";
import { customerOrders, getOrder, orderHistory } from "../db/repos/orders";
import { paymentsOf } from "../db/repos/payments";
import { afterwards, customerOf, type AppEnv, type Ctx } from "./context";
import { orderDto } from "./dto";

/** Somebody else's order is the same as none (AC-07). */
async function ownOrder(c: Ctx): Promise<AdminOrder> {
  const { db, tenant } = c.var.ctx;
  const [customer, order] = await Promise.all([customerOf(c.var.ctx), getOrder(db, tenant.id, c.req.param("id") ?? "")]);
  return customer && order?.customerId === customer.id ? order : fail("NOT_FOUND");
}

async function details(c: Ctx, order: AdminOrder): Promise<OrderDetailsDto> {
  const { db, tenant } = c.var.ctx;
  const [history, payments] = await Promise.all([orderHistory(db, tenant.id, order.id), order.paymentMethod === "online" ? paymentsOf(db, tenant.id, order.id) : []]);
  return { ...orderDto(order), events: history.map(({ status, at }) => ({ status, at })), paid: payments.some((p) => p.status === "success") };
}

/** After a cancellation by anyone: the news, the refund, and the news about the refund. */
export const finishCancelled = (env: Env, db: Db, order: AdminOrder, now: number): Promise<void> =>
  tellAbout(env, db, order, now)
    .then(() => settleCancelled(payDeps(env, db, now), order))
    .then(() => tellAbout(env, db, order, now))
    .catch((e: unknown) => logError("pay", e, { kind: "cancel" }));

export const orderRoutes = new Hono<AppEnv>()
  .get("/orders", async (c) => {
    const { db, tenant } = c.var.ctx;
    const customer = await customerOf(c.var.ctx);
    return c.json({ orders: customer ? (await customerOrders(db, tenant.id, customer.id)).map(orderDto) : [] });
  })
  .get("/orders/:id", async (c) => c.json({ order: await details(c, await ownOrder(c)) }))
  .post("/orders/:id/cancel", async (c) => {
    const { db, tenant, user, now, tz } = c.var.ctx;
    const order = await moveOrder(db, tenant, await ownOrder(c), "cancelled", { actor: "buyer", byTgId: user.tgId, now, tz, cancelReason: "request" });
    const answer = { order: await details(c, order) };
    await afterwards(c, finishCancelled(c.env, db, order, now));
    return c.json(answer);
  })
  .post("/orders/:id/pay", async (c) => {
    const { db, tenant, user, now } = c.var.ctx;
    return c.json({ payUrl: (await openInvoice(payDeps(c.env, db, now), tenant, await ownOrder(c), user.lang)) ?? fail("PAYMENT_FAILED") });
  })
  .get("/orders/:id/payment", async (c) => {
    const { db, tenant, now } = c.var.ctx;
    const order = await ownOrder(c);
    const state = await paymentState(payDeps(c.env, db, now), tenant, order);
    if (state.status !== order.status) await afterwards(c, tellAbout(c.env, db, order, now));
    return c.json({ payment: state });
  })
  .post("/orders/:id/to-cart", async (c) => {
    const { db, tenant, user, now, source } = c.var.ctx;
    const deps = payDeps(c.env, db, now);
    const { order, open } = await backToCart(deps, tenant, await ownOrder(c), user.tgId);
    const [dto, { cart }] = await Promise.all([details(c, order), customerOf(c.var.ctx).then((customer) => loadCart(db, source, tenant, customer, now))]);
    await afterwards(
      c,
      closeInvoices(deps, open)
        .catch((e: unknown) => logError("pay", e, { kind: "to-cart" }))
        .then(() => tellAbout(c.env, db, order, now)),
    );
    return c.json({ order: dto, cart });
  })
  .post("/orders/:id/cod", async (c) => {
    const { db, tenant, user, now } = c.var.ctx;
    const order = await payOnDelivery(payDeps(c.env, db, now), tenant, await ownOrder(c), user.tgId);
    await afterwards(c, tellAbout(c.env, db, order, now));
    return c.json({ order: await details(c, order) });
  });
