// Data of the admin part (06-architecture §7.4). Everything lies under ["admin"]: another role asks for it anew.
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import type { DemoView, OrderStatus, Period } from "../../../shared/constants";
import type { AdminDialogDto, AdminDialogRow, AdminKbDto, CardDto, SaveKb, UnknownDto, AdminHomeDto, AdminOrderDto, AdminOrdersDto, AdminProductDto, AdminProductsDto, AdminPromoDto, AdminSettingsDto, BannerDto, BroadcastForm, BroadcastsDto, MeDto, PatchSettings, SaveBanner, SheetsDto, SaveCategory, SaveProduct, SavePromo, StatsDto, StockRowDto, TeamDto } from "../../../shared/types";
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

// ── Products and categories (F-A3) ──

/** What buyers see has changed. */
function shopChanged(): void {
  adminChanged();
  for (const queryKey of [KEYS.catalog, KEYS.shop, KEYS.cart, KEYS.me, ["product"]]) void queryClient.invalidateQueries({ queryKey });
}

const productsKey = [...ADMIN, "products"];
export const useAdminProducts = () => useQuery({ queryKey: productsKey, queryFn: () => request<AdminProductsDto>("GET", "/admin/products"), staleTime: 0 });

/** For a form: never refreshed under the fingers of the owner. */
export const useAdminProduct = (id: string | null) =>
  useQuery({
    queryKey: [...ADMIN, "product", id],
    queryFn: async () => (await request<{ product: AdminProductDto }>("GET", `/admin/products/${encodeURIComponent(id!)}`)).product,
    enabled: id !== null,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/** Throws: the form decides what to say. */
export async function saveProduct(id: string | null, body: SaveProduct): Promise<void> {
  await request(id === null ? "POST" : "PUT", id === null ? "/admin/products" : `/admin/products/${encodeURIComponent(id)}`, body);
  shopChanged();
}

export function useSetVisible() {
  const paint = (id: string, visible: boolean) =>
    queryClient.setQueryData<AdminProductsDto>(productsKey, (d) => d && { ...d, products: d.products.map((p) => (p.id === id ? { ...p, visible } : p)) });
  return useMutation({
    mutationFn: ({ id, visible }: { id: string; visible: boolean }) => request("PATCH", `/admin/products/${encodeURIComponent(id)}/visible`, { visible }),
    onMutate: ({ id, visible }) => void paint(id, visible),
    onError: (e, { id, visible }) => {
      paint(id, !visible);
      showError(e);
    },
    onSettled: shopChanged,
  });
}

type Method = "POST" | "PUT" | "DELETE";

/** Any change of the categories; true = done. */
export const changeCategory = (method: Method, path: string, body?: SaveCategory | { ids: string[] }) => change(method, `/admin/categories${path}`, body);
export const changeBanner = (method: Method, path: string, body?: SaveBanner | { ids: string[] }) => change(method, `/admin/banners${path}`, body);

async function change(method: Method, path: string, body?: unknown): Promise<boolean> {
  try {
    await request(method, path, body);
    haptic.success();
    toast(t("adm.saved"), "success");
    return true;
  } catch (e) {
    showError(e);
    return false;
  } finally {
    shopChanged();
  }
}

// ── Promo codes, banners, broadcasts, statistics ──

export const usePromos = () => useQuery({ queryKey: [...ADMIN, "promos"], queryFn: async () => (await request<{ promos: AdminPromoDto[] }>("GET", "/admin/promos")).promos, staleTime: 0 });

/** Throws: the form shows what is wrong next to the field. */
export async function savePromo(id: string | null, body: SavePromo): Promise<void> {
  await request(id === null ? "POST" : "PUT", id === null ? "/admin/promos" : `/admin/promos/${encodeURIComponent(id)}`, body);
  shopChanged();
}
export async function deletePromo(id: string): Promise<void> {
  await request("DELETE", `/admin/promos/${encodeURIComponent(id)}`);
  shopChanged();
}

export const useAdminBanners = () => useQuery({ queryKey: [...ADMIN, "banners"], queryFn: () => request<{ banners: BannerDto[]; uploads: boolean }>("GET", "/admin/banners"), staleTime: 0 });

const newsKey = [...ADMIN, "broadcasts"];
export const useBroadcasts = () =>
  useQuery({
    queryKey: newsKey,
    queryFn: () => request<BroadcastsDto>("GET", "/admin/broadcasts"),
    staleTime: 0,
    // The report grows while it is being sent.
    refetchInterval: (q) => (q.state.data?.broadcasts.some((b) => b.status === "sending") ? 10_000 : false),
  });
export const testBroadcast = async (form: BroadcastForm): Promise<boolean> => (await request<{ sent: boolean }>("POST", "/admin/broadcasts/preview", form)).sent;
export async function sendBroadcast(form: BroadcastForm): Promise<void> {
  try {
    await request("POST", "/admin/broadcasts", form);
  } finally {
    void queryClient.invalidateQueries({ queryKey: newsKey });
  }
}

export const useStats = (period: Period) => useQuery({ queryKey: [...ADMIN, "stats", period], queryFn: () => request<StatsDto>("GET", `/admin/stats?period=${period}`), staleTime: 0, placeholderData: (before) => before });

// ── Mia: the knowledge base and the chats (F-A6, F-A7) ──

export const useKb = () => useQuery({ queryKey: [...ADMIN, "kb"], queryFn: async () => (await request<AdminKbDto>("GET", "/admin/kb")).articles, staleTime: 0 });
export async function saveKb(id: string | null, body: SaveKb): Promise<void> {
  await request(id === null ? "POST" : "PUT", id === null ? "/admin/kb" : `/admin/kb/${encodeURIComponent(id)}`, body);
  adminChanged();
}
export async function deleteKb(id: string): Promise<void> {
  await request("DELETE", `/admin/kb/${encodeURIComponent(id)}`);
  adminChanged();
}
export const testKb = (question: string, draft: (Omit<SaveKb, "version" | "answers"> & { id: string | null }) | null) => request<{ text: string; products: CardDto[] }>("POST", "/admin/kb/test", { question, draft }, 60_000);

export type DialogTab = "handover" | "all";
export const useDialogs = (tab: DialogTab, on: boolean) =>
  useQuery({ queryKey: [...ADMIN, "dialogs", tab], queryFn: async () => (await request<{ dialogs: AdminDialogRow[] }>("GET", `/admin/dialogs?tab=${tab}`)).dialogs, staleTime: 0, refetchInterval: FRESH_MS, enabled: on });
export const useUnknown = (on: boolean) => useQuery({ queryKey: [...ADMIN, "unknown"], queryFn: async () => (await request<{ questions: UnknownDto[] }>("GET", "/admin/dialogs/unknown")).questions, staleTime: 0, enabled: on });
/** The buyer's next words come by themselves. */
export const useDialog = (id: string) => useQuery({ queryKey: [...ADMIN, "dialog", id], queryFn: async () => (await request<{ dialog: AdminDialogDto }>("GET", `/admin/dialogs/${encodeURIComponent(id)}`)).dialog, staleTime: 0, refetchInterval: 8000 });
/** false = not sent. */
export async function replyTo(id: string, text: string): Promise<boolean> {
  try {
    const { delivered } = await request<{ delivered: boolean }>("POST", `/admin/dialogs/${encodeURIComponent(id)}/reply`, { text });
    if (!delivered) toast(t("adm.dlg.app_only"));
    return true;
  } catch (e) {
    showError(e);
    return false;
  } finally {
    await queryClient.invalidateQueries({ queryKey: ADMIN });
  }
}
export async function releaseDialog(id: string): Promise<void> {
  try {
    await request("POST", `/admin/dialogs/${encodeURIComponent(id)}/release`);
    toast(t("adm.dlg.released"), "success");
  } catch (e) {
    showError(e);
  } finally {
    adminChanged();
  }
}

// ── Demo mode (F-D3) ──

/** Everything on the screens is old after it. */
export const useResetDemo = () =>
  useMutation({
    mutationFn: async () => (await request<{ me: MeDto }>("POST", "/demo/reset")).me,
    onSuccess: (me) => {
      queryClient.setQueryData(KEYS.me, me);
      return queryClient.invalidateQueries();
    },
  });
export const useRemindNow = () => useMutation({ mutationFn: async () => (await request<{ result: "sent" | "empty" | "failed" }>("POST", "/demo/cart-reminder")).result });

// ── The spreadsheet (F-A10) ──

const sheetsKey = [...ADMIN, "sheets"];
export const useSheets = () => useQuery({ queryKey: sheetsKey, queryFn: () => request<SheetsDto>("GET", "/admin/sheets"), staleTime: 0 });
/** null = switched off. */
export const useSaveSheet = () =>
  useMutation({
    mutationFn: (link: string | null) => (link === null ? request<SheetsDto>("DELETE", "/admin/sheets") : request<SheetsDto>("PUT", "/admin/sheets", { link }, 45_000)),
    onSuccess: (d) => queryClient.setQueryData(sheetsKey, d),
  });

// ── Settings and the team (F-A11) ──

const settingsKey = [...ADMIN, "settings"];
export const useAdminSettings = () => useQuery({ queryKey: settingsKey, queryFn: () => request<AdminSettingsDto>("GET", "/admin/settings"), staleTime: 0 });

/** Saved at once, field by field; false = not saved. */
export async function saveSettings(patch: PatchSettings): Promise<boolean> {
  try {
    queryClient.setQueryData(settingsKey, await request<AdminSettingsDto>("PUT", "/admin/settings", patch));
    toast(t("adm.saved"), "success");
    for (const queryKey of [KEYS.shop, KEYS.cart, KEYS.me]) void queryClient.invalidateQueries({ queryKey });
    return true;
  } catch (e) {
    showError(e);
    return false;
  }
}

const teamKey = [...ADMIN, "team"];
export const useTeam = () => useQuery({ queryKey: teamKey, queryFn: () => request<TeamDto>("GET", "/admin/team"), staleTime: 0 });
export const useInvite = () => useMutation({ mutationFn: async () => (await request<{ link: string }>("POST", "/admin/team/invite")).link, onError: showError });
export const useRemoveManager = () =>
  useMutation({
    mutationFn: (tgId: number) => request("DELETE", `/admin/team/${tgId}`),
    onSuccess: () => toast(t("adm.saved"), "success"),
    onError: showError,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: teamKey }),
  });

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
