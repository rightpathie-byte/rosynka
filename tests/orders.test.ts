import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "../shared/constants";
import { getOrder, listOrders, orderHistory, statsRows } from "../src/db/repos/orders";
import { checkMove, type Actor } from "../src/shop/orderStatus";
import { createTestDb } from "./helpers/d1";
import { buy, NOW, visit } from "./helpers/shop";

const allowed = (actor: Actor) => ORDER_STATUSES.flatMap((from) => ORDER_STATUSES.filter((to) => checkMove(from, to, actor) === null).map((to) => `${from}→${to}`));

describe("orders", () => {
  it("OR-01: the team moves an order only forward or cancels it before shipping", () => {
    expect(allowed("staff")).toEqual(["pending_payment→cancelled", "new→confirmed", "new→cancelled", "confirmed→shipped", "confirmed→cancelled", "shipped→completed"]);
    expect(checkMove("completed", "new", "staff")).toBe("VALIDATION");
  });

  it("the buyer cancels until it is confirmed; the system pays and expires", () => {
    expect(allowed("buyer")).toEqual(["pending_payment→cancelled", "new→cancelled"]);
    expect(checkMove("confirmed", "cancelled", "buyer")).toBe("ORDER_NOT_CANCELLABLE");
    expect(allowed("system")).toEqual(["pending_payment→new", "pending_payment→expired", "expired→new"]);
  });

  it("numbers count up within a shop; the list searches, filters and pages", async () => {
    const { db } = createTestDb();
    const [a, b] = [await visit(db, 1), await visit(db, 2)];
    const first = await buy(db, a, "v_calm_150", 1, { contactName: "Олена Коваль", total: 34_000 });
    await buy(db, a, "v_drink_150", 2, { contactName: "Ігор", phone: "+380501112233", createdAt: NOW + 1, status: "pending_payment" });
    await buy(db, a, "v_lip_10", 1, { contactName: "Марія", createdAt: NOW + 1 });
    await buy(db, b, "v_calm_150", 1);

    const list = async (f: Parameters<typeof listOrders>[2]) => (await listOrders(db, a.tenant.id, f)).orders.map((o) => o.no);
    expect([...(await list({}))].sort()).toEqual([1001, 1002, 1003]);
    expect((await listOrders(db, b.tenant.id, {})).orders.map((o) => o.no)).toEqual([1001]);
    for (const q of ["1001", "№ 1001", "олена", "КОВАЛЬ", " Олена "]) expect(await list({ q }), q).toEqual([1001]);
    expect(await list({ q: "050 111-22-33" })).toEqual([1002]);
    expect(await list({ status: "pending_payment" })).toEqual([1002]);

    const page1 = await listOrders(db, a.tenant.id, { limit: 2 });
    expect(page1.orders).toHaveLength(2);
    expect(await listOrders(db, a.tenant.id, { limit: 2, cursor: page1.next! })).toMatchObject({ orders: [{ no: 1001 }], next: null });

    expect(await getOrder(db, a.tenant.id, first.id)).toMatchObject({ no: 1001, items: [{ variantId: "v_calm_150", price: 34_000, qty: 1 }] });
    expect(await orderHistory(db, a.tenant.id, first.id)).toMatchObject([{ status: "new", byTgId: 1, at: NOW }]);
    expect(await statsRows(db, a.tenant.id, { from: NOW, to: NOW + 1 })).toMatchObject({
      orders: [{ id: first.id, total: 34_000 }],
      items: [{ productId: "p_calm", qty: 1 }],
      dialogs: { total: 0, handedOver: 0 },
    });
  });
});
