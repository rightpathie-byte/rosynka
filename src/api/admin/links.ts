// What a banner or a broadcast shows and opens must be there.
import { fail } from "../../core/http/errors";
import { mediaOf } from "../../db/repos/media";
import type { ApiCtx } from "../context";

export async function checkLink({ source, tenant }: ApiCtx, link: string): Promise<void> {
  const [, kind, id] = link.split("/");
  if (!id) return;
  const { categories, products } = await source.rawCatalog(tenant);
  if (kind === "catalog" ? !categories.some((c) => c.id === id) : !products.some((p) => p.id === id && p.visible)) fail("VALIDATION", { fields: ["link"] });
}

/** `known` — addresses the shop already uses. */
export async function checkImage({ db, tenant }: ApiCtx, image: string, known: readonly string[] = []): Promise<void> {
  if (image === "" || known.includes(image)) return;
  if (!image.startsWith("tg:") || (await mediaOf(db, tenant.id, [image.slice(3)])).length === 0) fail("VALIDATION", { fields: ["image"] });
}
