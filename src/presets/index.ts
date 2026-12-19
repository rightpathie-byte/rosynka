import { cosmetics } from "./cosmetics";
import type { Preset } from "./types";

export type { Preset } from "./types";

/** `now` moves the promo codes' dates: «до кінця місяця» is always this month. */
const PRESETS: Record<string, (now: number, tz: string) => Preset> = { cosmetics };

export const DEFAULT_PRESET = "cosmetics";
export const PRESET_IDS = Object.keys(PRESETS);

export function getPreset(id: string, now: number, tz = "Europe/Kyiv"): Preset {
  const build = PRESETS[id];
  if (!build) throw new Error(`Unknown preset: ${id}`);
  return build(now, tz);
}
