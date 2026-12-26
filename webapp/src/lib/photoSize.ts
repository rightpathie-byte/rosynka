import type { MediaWidth } from "../../../shared/constants";

/** The longest side of the biggest file. */
const MAX_SIDE = 1600;

/** The size of the file for `width`: the widest is limited by its longest side, the others only by the width; never enlarged. */
export function fit(w: number, h: number, width: MediaWidth): { w: number; h: number } {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h), width / w);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
