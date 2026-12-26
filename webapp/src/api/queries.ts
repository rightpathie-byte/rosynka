// Data of the screens (TanStack Query): what is asked, how long it is fresh, what a change does to it.
import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { CatalogDto, MeDto, OrderDetailsDto, OrderDto, PatchMe, PaymentStateDto, ProductDto, QuoteDto, ShopDto } from "../../../shared/types";
import type { DeliveryType } from "../../../shared/constants";
import { buildIndex } from "../../../src/shop/search";
import { showError } from "../lib/errors";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { setLang, t } from "../texts";
import { ApiFailure, request } from "./client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Our own client knows better than the browser whether there is a connection.
      networkMode: "always",
      staleTime: 30_000,
      gcTime: 30 * 60_000,
      retry: (n, e) => n < 2 && e instanceof ApiFailure && (e.code === "NETWORK" || e.code === "INTERNAL"),
      refetchOnReconnect: "always",
    },
    mutations: { networkMode: "always" },
  },
});

export const KEYS = { me: ["me"], shop: ["shop"], catalog: ["catalog"], cart: ["cart"], favorites: ["favorites"], orders: ["orders"] } as const;

export const useMe = () => useQuery({ queryKey: KEYS.me, queryFn: async () => (await request<{ me: MeDto }>("GET", "/me")).me, staleTime: 5 * 60_000 });
const shopQuery = { queryKey: KEYS.shop, queryFn: () => request<ShopDto>("GET", "/shop") };
export const useShop = () => useQuery(shopQuery);
/** Asked together with «who am I»: the first screen does not wait for one after the other. */
export const prefetchShop = () => queryClient.prefetchQuery(shopQuery);

const catalogQuery = { queryKey: KEYS.catalog, queryFn: () => request<CatalogDto>("GET", "/catalog") };
export const useCatalog = () => useQuery(catalogQuery);
/** Loaded ahead, so the catalog and search open at once. */
export const prefetchCatalog = () => queryClient.prefetchQuery(catalogQuery);

/** Built once per catalog. */
export function useSearchIndex(catalog: CatalogDto | undefined) {
  return useMemo(() => (catalog ? buildIndex(catalog) : null), [catalog]);
}

export const useProduct = (id: string) => useQuery({ queryKey: ["product", id], queryFn: async () => (await request<{ product: ProductDto }>("GET", `/products/${encodeURIComponent(id)}`)).product });

const ordersQuery = { queryKey: KEYS.orders, queryFn: async () => (await request<{ orders: OrderDto[] }>("GET", "/orders")).orders };
export const useOrders = () => useQuery({ ...ordersQuery,
    staleTime: 0,
    // An unpaid order may be paid or run out at any moment.
    refetchInterval: (q) => (q.state.data?.some((o) => o.status === "pending_payment") ? 5000 : false),
  });
export const prefetchOrders = () => queryClient.prefetchQuery(ordersQuery);
/** A new or changed order, in the list at once. */
export const putOrder = (order: OrderDto) => queryClient.setQueryData<OrderDto[]>(KEYS.orders, (now) => now && [order, ...now.filter((o) => o.id !== order.id)].sort((a, b) => b.createdAt - a.createdAt));
export const useOrder = (id: string) => useQuery({ queryKey: [...KEYS.orders, id], queryFn: async () => (await request<{ order: OrderDetailsDto }>("GET", `/orders/${encodeURIComponent(id)}`)).order, staleTime: 0,
    // Back from the bank: «paid» comes with the webhook, within seconds.
    refetchInterval: (q) => (q.state.data?.status === "pending_payment" ? 5000 : false),
  });

/** S-PAY-WAIT: the server asks the bank itself if there is no news. */
export const usePayment = (id: string) =>
  useQuery({
    queryKey: ["payment", id],
    queryFn: async () => (await request<{ payment: PaymentStateDto }>("GET", `/orders/${encodeURIComponent(id)}/payment`)).payment,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => (!q.state.data || q.state.data.status === "pending_payment" ? 3000 : false),
  });

/** An order was made or changed: what the screens know about goods and orders is old. */
export function orderChanged(): void {
  for (const queryKey of [KEYS.cart, KEYS.orders, KEYS.catalog, KEYS.shop, KEYS.me, ["product"]]) void queryClient.invalidateQueries({ queryKey });
}

export const getQuote = (delivery: DeliveryType) => request<QuoteDto>("POST", "/checkout/quote", { delivery });

/** Language, onboarding, news: shown at once, put back if the server refuses. */
export function usePatchMe() {
  return useMutation({
    mutationFn: async (patch: PatchMe) => (await request<{ me: MeDto }>("PATCH", "/me", patch)).me,
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: KEYS.me });
      const before = queryClient.getQueryData<MeDto>(KEYS.me);
      if (before) queryClient.setQueryData<MeDto>(KEYS.me, { ...before, ...patch });
      if (patch.lang) setLang(patch.lang);
      return before;
    },
    onError: (e, patch, before) => {
      // Onboarding seen once is not shown again on this screen, whatever the server says.
      if (patch.onboarded) return;
      if (before) {
        queryClient.setQueryData(KEYS.me, before);
        setLang(before.lang);
      }
      showError(e);
    },
  });
}

export const useFavorites = () => useQuery({ queryKey: KEYS.favorites, queryFn: async () => (await request<{ productIds: string[] }>("GET", "/favorites")).productIds });

export function useToggleFavorite() {
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => request(on ? "PUT" : "DELETE", `/favorites/${encodeURIComponent(id)}`),
    onMutate: async ({ id, on }) => {
      haptic.light();
      await queryClient.cancelQueries({ queryKey: KEYS.favorites });
      const before = queryClient.getQueryData<string[]>(KEYS.favorites);
      queryClient.setQueryData<string[]>(KEYS.favorites, (now = []) => (on ? [id, ...now.filter((x) => x !== id)] : now.filter((x) => x !== id)));
      toast(t(on ? "toast.fav_on" : "toast.fav_off"));
      return before;
    },
    onError: (e, _, before) => {
      queryClient.setQueryData(KEYS.favorites, before);
      showError(e);
    },
  });
}
