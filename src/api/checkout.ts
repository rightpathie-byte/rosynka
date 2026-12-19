// POST /checkout/quote → the sums to agree to; POST /checkout → the order (B-08, B-12).
import { Hono } from "hono";
import { checkoutSchema, quoteSchema, type Delivery, type CheckoutDto, type QuoteDto } from "../../shared/types";
import { loadCart } from "../data/cart";
import { assertBuyable, checkout, hashOf } from "../data/checkout";
import { tellAbout } from "../bot/notify";
import { openInvoice, payDeps } from "../data/payments";
import { deliveryEta } from "../shop/eta";
import { afterwards, body, customerOf, makeCustomer, type AppEnv } from "./context";
import { orderDto } from "./dto";

export const checkoutRoutes = new Hono<AppEnv>()
  .post("/checkout/quote", async (c) => {
    const ctx = c.var.ctx;
    const { delivery } = await body(c, quoteSchema);
    const customer = await customerOf(ctx);
    const { cart } = await loadCart(ctx.db, ctx.source, ctx.tenant, customer, ctx.now, delivery);
    assertBuyable(cart);
    return c.json({
      cart,
      hash: await hashOf(cart, delivery),
      eta: delivery === "pickup" ? null : deliveryEta(ctx.now, ctx.tz),
      contact: { name: customer?.name ?? ctx.user.firstName, phone: customer?.phone ?? "" },
      lastDelivery: customer?.lastDelivery ? (JSON.parse(customer.lastDelivery) as Delivery) : null,
    } satisfies QuoteDto);
  })
  .post("/checkout", async (c) => {
    const ctx = c.var.ctx;
    const data = await body(c, checkoutSchema);
    const deps = payDeps(c.env, ctx.db, ctx.now);
    const { order, repeated } = await checkout({ ...ctx, customer: await makeCustomer(ctx), onlinePay: deps.provider !== null }, data);
    if (!repeated) await afterwards(c, tellAbout(c.env, ctx.db, order, ctx.now));
    // The order is made whatever the bank says: without a page S-PAY-FAIL offers to try again.
    const payUrl = order.status === "pending_payment" ? await openInvoice(deps, ctx.tenant, order, ctx.user.lang) : null;
    return c.json({ order: orderDto(order), payUrl } satisfies CheckoutDto);
  });
