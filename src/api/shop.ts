// The storefront: GET /shop, /catalog, /products/:id.
import { Hono } from "hono";
import { BADGES, inMask } from "../../shared/constants";
import { parseSettings, type CatalogDto, type ProductDto, type ShopDto } from "../../shared/types";
import { toHex } from "../core/crypto";
import { fail } from "../core/http/errors";
import { paymentProvider } from "../core/pay/provider";
import type { AppEnv, Ctx } from "./context";
import { getPreset } from "../presets";
import { bannerDto, cardDto, categoryDto, productDto } from "./dto";

const HITS = 8;
const FRESH = 8;

/**
 * JSON with an ETag of its own text: the phone asks every time and gets an empty 304 while nothing has changed.
 * `no-cache` (ask first), not `max-age`: a stock or a price on the screen must not be a minute old.
 */
async function withEtag(c: Ctx, data: unknown): Promise<Response> {
  const text = JSON.stringify(data);
  const etag = `"${toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).slice(0, 32)}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  // Compression on the way turns "x" into W/"x".
  const known = (c.req.header("If-None-Match") ?? "").split(",").map((t) => t.trim().replace(/^W\//, ""));
  if (known.includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(text, { headers: { ...headers, "Content-Type": "application/json" } });
}

export const shopRoutes = new Hono<AppEnv>()
  .get("/shop", async (c) => {
    const { source, tenant, now, tz } = c.var.ctx;
    const [catalog, banners] = await Promise.all([source.catalog(tenant), source.banners(tenant)]);
    const { descriptionUk, descriptionEn, contacts, managerHours, pickup, freeDeliveryFrom, codEnabled } = parseSettings(tenant.settings);
    const withBadge = (badge: "hit" | "new") => catalog.products.filter((p) => p.visible && inMask(BADGES, p.badges, badge)).sort((a, b) => b.popularity - a.popularity);
    return withEtag(c, {
      name: tenant.name,
      categories: catalog.categories.map(categoryDto(getPreset(tenant.preset, now, tz).covers)),
      banners: banners.map(bannerDto),
      hits: withBadge("hit").slice(0, HITS).map(cardDto),
      fresh: withBadge("new").slice(0, FRESH).map(cardDto),
      settings: { descriptionUk, descriptionEn, contacts, managerHours, pickup, freeDeliveryFrom },
      payments: { online: paymentProvider(c.env) !== null, cod: codEnabled },
    } satisfies ShopDto);
  })
  .get("/catalog", async (c) => {
    const { source, tenant, now, tz } = c.var.ctx;
    const { categories, products } = await source.catalog(tenant);
    return withEtag(c, { categories: categories.map(categoryDto(getPreset(tenant.preset, now, tz).covers)), products: products.filter((p) => p.visible).map(cardDto) } satisfies CatalogDto);
  })
  .get("/products/:id", async (c) => {
    const { source, tenant } = c.var.ctx;
    const p = await source.product(tenant, c.req.param("id"));
    if (!p?.visible) return fail("NOT_FOUND");
    return c.json({ product: productDto(p) satisfies ProductDto });
  });
