// The cart (B-07). Every answer is the whole cart with the sums counted on the server.
import { Hono } from "hono";
import { cartItemSchema, promoSchema, type PriceChange, type ReorderDto } from "../../shared/types";
import { fail } from "../core/http/errors";
import { loadCart } from "../data/cart";
import { setCartItem, setCartItems, setCartPromo } from "../db/repos/carts";
import { getOrder } from "../db/repos/orders";
import type { Customer } from "../db/schema";
import { normalizeCode } from "../shop/promo";
import { available } from "../shop/stock";
import { body, customerOf, makeCustomer, type ApiCtx, type AppEnv } from "./context";

/** Different goods in one cart: an order is one batch, and a batch has its limits. */
const MAX_LINES = 30;

const read = async (ctx: ApiCtx, customer: Customer | null) => (await loadCart(ctx.db, ctx.source, ctx.tenant, customer, ctx.now)).cart;

export const cartRoutes = new Hono<AppEnv>()
  .get("/cart", async (c) => c.json({ cart: await read(c.var.ctx, await customerOf(c.var.ctx)) }))

  .put("/cart/items/:variantId", async (c) => {
    const ctx = c.var.ctx;
    const { db, tenant, source, now } = ctx;
    const id = c.req.param("variantId");
    const { qty } = await body(c, cartItemSchema);
    const customer = await makeCustomer(ctx);
    if (qty > 0) {
      const [{ products }, before] = await Promise.all([source.catalog(tenant, [id]), read(ctx, customer)]);
      const product = products[0];
      const variant = product?.variants.find((v) => v.id === id);
      if (!product?.visible || !variant) return fail("NOT_FOUND");
      const left = available(variant);
      const was = before.items.find((i) => i.variantId === id)?.qty ?? 0;
      // Fewer than before is always allowed: that is how a buyer gets out of «too many».
      if (qty > left && qty > was) fail("OUT_OF_STOCK", { items: [{ variantId: id, nameUk: product.nameUk, nameEn: product.nameEn, wanted: qty, available: left }] });
      if (was === 0 && before.items.length >= MAX_LINES) fail("VALIDATION", { fields: ["cart"] });
    }
    await setCartItem(db, tenant.id, customer.id, id, qty, now);
    return c.json({ cart: await read(ctx, customer) });
  })

  .put("/cart/promo", async (c) => {
    const ctx = c.var.ctx;
    const { db, tenant, source, now } = ctx;
    const code = normalizeCode((await body(c, promoSchema)).code);
    const customer = await makeCustomer(ctx);
    const before = (await loadCart(db, source, tenant, customer, now)).stored?.promoCode ?? null;
    // Tried on the cart first: a code that does not work must not push out the one that does.
    await setCartPromo(db, tenant.id, customer.id, code, now);
    const cart = await read(ctx, customer);
    if (cart.promo?.problem) {
      await setCartPromo(db, tenant.id, customer.id, before, now);
      fail("PROMO_INVALID", { code, ...cart.promo.problem });
    }
    return c.json({ cart, replaced: before !== null && before !== code ? before : null });
  })

  .delete("/cart/promo", async (c) => {
    const ctx = c.var.ctx;
    const customer = await customerOf(ctx);
    if (customer) await setCartPromo(ctx.db, ctx.tenant.id, customer.id, null, ctx.now);
    return c.json({ cart: await read(ctx, customer) });
  })

  .post("/cart/reorder/:orderId", async (c) => {
    const ctx = c.var.ctx;
    const { db, tenant, source, now } = ctx;
    const customer = await customerOf(ctx);
    const order = await getOrder(db, tenant.id, c.req.param("orderId"));
    // Somebody else's order is the same as none (AC-07).
    if (!customer || order?.customerId !== customer.id) return fail("NOT_FOUND");
    const { products } = await source.catalog(tenant, order.items.map((i) => i.variantId));
    const lines: { variantId: string; qty: number }[] = [];
    const soldOut: ReorderDto["soldOut"] = [];
    const prices: PriceChange[] = [];
    for (const i of order.items) {
      const p = products.find((x) => x.visible && x.variants.some((v) => v.id === i.variantId));
      const v = p?.variants.find((x) => x.id === i.variantId);
      const left = v ? available(v) : 0;
      if (!v || left === 0) {
        soldOut.push({ nameUk: i.nameUk, nameEn: i.nameEn });
        continue;
      }
      lines.push({ variantId: i.variantId, qty: Math.min(i.qty, left) });
      if (v.price !== i.price) prices.push({ variantId: i.variantId, nameUk: i.nameUk, nameEn: i.nameEn, old: i.price, new: v.price });
    }
    await setCartItems(db, tenant.id, customer.id, lines, now);
    return c.json({ added: lines.length, of: order.items.length, soldOut, prices, cart: await read(ctx, customer) } satisfies ReorderDto);
  });
