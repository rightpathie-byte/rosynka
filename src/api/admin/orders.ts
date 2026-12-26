// Orders of the shop for its team (A-01).
import { Hono } from "hono";
import { ORDER_STATUSES, TTN, type OrderStatus } from "../../../shared/constants";
import { moveOrderSchema, type AdminOrderDto, type AdminOrderRow, type AdminOrdersDto, type Delivery } from "../../../shared/types";
import { tellAbout } from "../../bot/notify";
import { fail } from "../../core/http/errors";
import { moveSynthetic, type OrderOverride } from "../../data/demoOrders";
import { moveOrder } from "../../data/moveOrder";
import type { AdminOrder } from "../../data/types";
import { orderPeople } from "../../db/repos/orders";
import { readDemoOverrides } from "../../db/repos/demo";
import { paymentsOf } from "../../db/repos/payments";
import { isSynthetic, steps } from "../../shop/demo/synthetic";
import { afterwards, body, type AppEnv, type Ctx } from "../context";
import { orderDto } from "../dto";
import { finishCancelled } from "../orders";

const findOrder = async (c: Ctx): Promise<AdminOrder> => (await c.var.ctx.source.orderForAdmin(c.var.ctx.tenant, c.req.param("id") ?? "")) ?? fail("NOT_FOUND");

const rowDto = ({ id, no, status, contactName, total, items, createdAt }: AdminOrder): AdminOrderRow => ({ id, no, status, contactName, total, count: items.reduce((n, i) => n + i.qty, 0), createdAt });

/** Steps only the team makes. In the demo the buyer and the manager are one person. */
const BY_TEAM: readonly OrderStatus[] = ["confirmed", "shipped", "completed"];

async function details(c: Ctx, order: AdminOrder): Promise<AdminOrderDto> {
  const { db, tenant } = c.var.ctx;
  const [{ history, buyer }, payments] = await Promise.all([orderPeople(db, tenant.id, order), paymentsOf(db, tenant.id, order.id)]);
  const refunds = payments.map((p) => p.refundStatus);
  return {
    ...orderDto(order),
    version: order.version,
    paid: payments.some((p) => p.status === "success"),
    refund: refunds.includes("failed") ? "failed" : refunds.includes("requested") || refunds.includes("processing") ? "pending" : refunds.includes("done") ? "done" : null,
    username: buyer?.username ?? null,
    events: history.map(({ status, at, name, byTgId }) => ({ status, at, by: byTgId !== buyer?.tgId || BY_TEAM.includes(status) ? name : null })),
  };
}

/** An order of a made-up buyer (demo). */
function syntheticDetails(order: AdminOrder, change: OrderOverride | undefined, by: string): AdminOrderDto {
  const cancelled = order.status === "cancelled" && order.paymentMethod === "online";
  return {
    ...orderDto(order),
    version: order.version,
    paid: order.paymentMethod === "online" && order.status !== "expired" && !cancelled,
    refund: cancelled ? "done" : null,
    username: null,
    events: [...steps({ ...order, status: change?.born ?? order.status }).map((e) => ({ ...e, by: null })), ...(change?.events ?? []).map((e) => ({ ...e, by }))],
  };
}

/** «Скасовані» holds the unpaid ones too. */
const TAB: Partial<Record<OrderStatus, readonly OrderStatus[]>> = { cancelled: ["cancelled", "expired"] };

/** D-SHIP: 14 digits for Nova Poshta, spaces between them are fine; a pickup has no number (OR-03). */
function ttnOf(order: AdminOrder, typed: string | undefined): string | undefined {
  if ((JSON.parse(order.delivery) as Delivery).type === "pickup") return undefined;
  const ttn = (typed ?? "").replace(/\s/g, "");
  return TTN.test(ttn) ? ttn : fail("VALIDATION", { fields: ["ttn"] });
}

export const adminOrderRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { tenant, source } = c.var.ctx;
    const status = ORDER_STATUSES.find((s) => s === c.req.query("status"));
    const q = c.req.query("q")?.slice(0, 60);
    const [page, counts] = await Promise.all([source.ordersForAdmin(tenant, { status: status && (TAB[status] ?? status), q, cursor: c.req.query("cursor") }), source.orderCounts(tenant)]);
    return c.json({ orders: page.orders.map(rowDto), next: page.next, counts } satisfies AdminOrdersDto);
  })
  .get("/:id", async (c) => {
    const { db, tenant, user } = c.var.ctx;
    const order = await findOrder(c);
    if (!isSynthetic(order.id)) return c.json({ order: await details(c, order) });
    const changes = await readDemoOverrides<OrderOverride>(db, tenant.id, [order.id]);
    return c.json({ order: syntheticDetails(order, changes.get(order.id), user.firstName) });
  })
  .post("/:id/status", async (c) => {
    const { db, tenant, user, now, tz } = c.var.ctx;
    const { to, ttn, reason, version } = await body(c, moveOrderSchema);
    const before = await findOrder(c);
    // Somebody was faster: what this person decided was about another state of the order (OR-06).
    if (before.version !== version) fail("VERSION_CONFLICT");
    if (to === "cancelled" && !reason) fail("VALIDATION", { fields: ["reason"] });
    if (isSynthetic(before.id)) {
      const changes = await readDemoOverrides<OrderOverride>(db, tenant.id, [before.id]);
      const moved = await moveSynthetic(db, tenant.id, before, changes.get(before.id), to, { now, cancelReason: to === "cancelled" ? reason : null, ttn: to === "shipped" ? ttnOf(before, ttn) : undefined });
      return c.json({ order: syntheticDetails(moved.order, moved.change, user.firstName) });
    }
    const order = await moveOrder(db, tenant, before, to, {
      actor: "staff",
      byTgId: user.tgId,
      now,
      tz,
      cancelReason: to === "cancelled" ? reason : null,
      ttn: to === "shipped" ? ttnOf(before, ttn) : undefined,
    });
    const answer = { order: await details(c, order) };
    await afterwards(c, to === "cancelled" ? finishCancelled(c.env, db, order, now) : tellAbout(c.env, db, order, now));
    return c.json(answer);
  });
