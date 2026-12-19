// Data of the admin part (06-architecture §7.4). Everything lies under ["admin"]: another role asks for it anew.
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import type { DemoView, OrderStatus } from "../../../shared/constants";
import type { AdminHomeDto, AdminOrderDto, AdminOrdersDto, MeDto, StockRowDto } from "../../../shared/types";
import { codeOf, showError } from "../lib/errors";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { t } from "../texts";
import { request } from "./client";
import { KEYS, orderChanged, queryClient } from "./queries";

const ADMIN = ["admin"] as const;
/** New orders come by themselves while the screen is open. */
const FRESH_MS = 30_000;

export const adminChanged = () => void queryClient.invalidateQueries({ queryKey: ADMIN });

export const useAdminHome = () => useQuery({ queryKey: [...ADMIN, "home"], queryFn: () => request<AdminHomeDto>("GET", "/admin/home"), staleTime: 0, refetchInterval: FRESH_MS });

/** A search looks through all the tabs. */
export const useAdminOrders = (status: OrderStatus, q: string) =>
  useInfiniteQuery({
    queryKey: [...ADMIN, "orders", q ? "" : status, q],
    queryFn: ({ pageParam }) => request<AdminOrdersDto>("GET", `/admin/orders?${new URLSearchParams({ ...(q ? { q } : { status }), ...(pageParam ? { cursor: pageParam } : {}) }).toString()}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.next,
    staleTime: 0,
    refetchInterval: FRESH_MS,
  });

const orderKey = (id: string) => [...ADMIN, "order", id];
export const useAdminOrder = (id: string) => useQuery({ queryKey: orderKey(id), queryFn: async () => (await request<{ order: AdminOrderDto }>("GET", `/admin/orders/${encodeURIComponent(id)}`)).order, staleTime: 0 });

export interface Move {
  to: "confirmed" | "shipped" | "completed" | "cancelled";
  ttn?: string;
  reason?: string;
}

/** A new status. Somebody was faster → the error and the order as it is now. */
export function useMoveOrder(order: AdminOrderDto, onDone?: () => void) {
  return useMutation({
    mutationFn: async (move: Move) => (await request<{ order: AdminOrderDto }>("POST", `/admin/orders/${encodeURIComponent(order.id)}/status`, { ...move, version: order.version })).order,
    onSuccess: (now) => {
      queryClient.setQueryData(orderKey(order.id), now);
      haptic.success();
      toast(t("adm.order.moved"), "success");
      onDone?.();
    },
    onError: showError,
    onSettled: () => {
      adminChanged();
      orderChanged();
    },
  });
}

const stockKey = [...ADMIN, "stock"];
export const useStock = () => useQuery({ queryKey: stockKey, queryFn: async () => (await request<{ rows: StockRowDto[] }>("GET", "/admin/stock")).rows, staleTime: 0 });

/** The number is written over the one this phone knows; a sale made meanwhile wins. Returns what the shop has now, or null if nothing was saved. */
export async function saveStock(row: Pick<StockRowDto, "variantId" | "stock">, stock: number): Promise<number | null> {
  try {
    const { level } = await request<{ level: { stock: number; reserved: number } }>("PATCH", `/admin/stock/${encodeURIComponent(row.variantId)}`, { stock, was: row.stock });
    queryClient.setQueryData<StockRowDto[]>(stockKey, (rows) => rows?.map((r) => (r.variantId === row.variantId ? { ...r, ...level } : r)));
    toast(t("adm.stock.saved"), "success");
    void queryClient.invalidateQueries({ queryKey: [...ADMIN, "home"] });
    for (const queryKey of [KEYS.catalog, KEYS.shop, KEYS.cart, ["product"]]) void queryClient.invalidateQueries({ queryKey });
    return level.stock;
  } catch (e) {
    showError(e);
    if (codeOf(e) !== "NETWORK") void queryClient.invalidateQueries({ queryKey: stockKey });
    return null;
  }
}

/** The demo's role switch (F-A1). */
export function useDemoView() {
  return useMutation({
    mutationFn: async (view: DemoView) => (await request<{ me: MeDto }>("POST", "/demo/view", { view })).me,
    onSuccess: (me) => {
      queryClient.setQueryData(KEYS.me, me);
      adminChanged();
    },
  });
}
