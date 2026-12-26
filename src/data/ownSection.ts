// Before the first change of a section the demo copies it from the preset to D1 (06-architecture §5).
import { SHOP_SECTIONS, toMask, type ShopSection } from "../../shared/constants";
import { CHANGE_COST, MAX_DEMO_CHANGES } from "../core/demo/budget";
import { fail } from "../core/http/errors";
import type { Db } from "../db/client";
import { countDemoChanges } from "../db/repos/demo";
import { copySections } from "../db/repos/sections";
import { getPreset } from "../presets";
import { inPreset, type Shop } from "./source";

/** The same shop with the section in D1. In production, and after the first time, nothing is written. */
export async function ownSection<T extends Shop>(db: Db, shop: T, section: ShopSection, o: { now: number; tz: string }): Promise<T> {
  if (!inPreset(shop, section)) return shop;
  // The request itself has already been counted as an ordinary change.
  if (!(await countDemoChanges(db, shop.id, CHANGE_COST.heavy - CHANGE_COST.ordinary, MAX_DEMO_CHANGES))) fail("DEMO_LIMIT");
  await copySections(db, shop.id, getPreset(shop.preset, o.now, o.tz), [section]);
  return { ...shop, materialized: shop.materialized | toMask(SHOP_SECTIONS, [section]) };
}
