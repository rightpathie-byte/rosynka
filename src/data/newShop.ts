// Production: the one real shop of a deployment, made from a preset (scripts/init-shop.ts). Products, prices and promo
// codes are a starting point for the owner; what is true only for the demo (address, description) is not copied.
import { z } from "zod";
import { LANGS, SHOP_SECTIONS } from "../../shared/constants";
import { DEFAULT_SETTINGS } from "../../shared/types";
import { newId } from "../core/ids";
import { insertRows, rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { copySectionsSql } from "../db/repos/sections";
import { findProductionTenant } from "../db/repos/tenants";
import { insertUser } from "../db/repos/users";
import { memberships, tenants, type Tenant } from "../db/schema";
import { getPreset, PRESET_IDS } from "../presets";

export const newShopSchema = z.strictObject({
  preset: z.string().refine((id) => PRESET_IDS.includes(id)),
  name: z.string().trim().min(1).max(60),
  /** Telegram ids. */
  owners: z.array(z.number().int().positive().max(Number.MAX_SAFE_INTEGER)).min(1).max(10),
  lang: z.enum(LANGS),
});
export type NewShop = z.infer<typeof newShopSchema>;

/** Until the person opens the bot: then Telegram tells the name (refreshUser). */
const OWNER_NAME = { uk: "Власник", en: "Owner" };

/** Mia tells buyers what is written in the articles: the new shop is not the demo and has its own name. */
const ownWords = (sample: string, name: string) => (text: string) => text.replaceAll(sample, () => name).replace("демо-магазин", "магазин").replace("a demo ", "a ");

/** One shop per database, in one atomic batch: an existing shop is never touched (`created: false`). */
export async function createShop(db: Db, input: NewShop, now: number, tz: string): Promise<{ created: boolean; tenant: Tenant }> {
  const found = await findProductionTenant(db);
  if (found) return { created: false, tenant: found };

  const sample = getPreset(input.preset, now, tz);
  const own = ownWords(sample.name, input.name);
  const preset = { ...sample, kb: sample.kb.map((a) => ({ ...a, titleUk: own(a.titleUk), titleEn: own(a.titleEn), bodyUk: own(a.bodyUk), bodyEn: own(a.bodyEn) })) };
  const id = newId();
  const tenant: Tenant = {
    id,
    mode: "production",
    ownerTgId: null,
    preset: preset.id,
    name: input.name,
    settings: JSON.stringify(DEFAULT_SETTINGS),
    materialized: 0,
    seed: 0,
    demoDay: null,
    demoView: "buyer",
    demoChanges: 0,
    sheetsId: null,
    lastActiveAt: now,
    createdAt: now,
  };
  const owners = [...new Set(input.owners)];
  await rawBatch(db, [
    ...insertRows(tenants, [tenant]),
    ...owners.flatMap((tgId) => insertUser({ tgId, firstName: OWNER_NAME[input.lang], username: null, lang: input.lang }, now)),
    ...insertRows(memberships, owners.map((tgId) => ({ tenantId: id, tgId, role: "owner" as const, createdAt: now }))),
    ...copySectionsSql(id, preset, SHOP_SECTIONS),
  ]);
  const made = await findProductionTenant(db);
  if (!made) throw new Error("createShop: shop missing after insert");
  return { created: true, tenant: made };
}
