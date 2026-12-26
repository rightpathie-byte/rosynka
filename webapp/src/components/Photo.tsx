// A photo on the pad of its category. Until the photos are made (stage 12) — or when one fails — the pad with the
// category's icon is all there is: never a broken picture.
import { Bath, Cylinder, Droplet, Droplets, Flower, Gift, Hand, Heart, Leaf, Moon, Package, Pipette, Scissors, Sparkles, SprayCan, Sun, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { CATEGORY_ICONS, staticImage, type MediaWidth } from "../../../shared/constants";
import type { CategoryDto } from "../../../shared/types";

const ICONS: Record<(typeof CATEGORY_ICONS)[number], LucideIcon> = {
  droplets: Droplets, "spray-can": SprayCan, pipette: Pipette, cylinder: Cylinder, sun: Sun, gift: Gift, droplet: Droplet, leaf: Leaf, flower: Flower, sparkles: Sparkles,
  heart: Heart, hand: Hand, scissors: Scissors, bath: Bath, moon: Moon, package: Package,
};
export const categoryIcon = (name: string | undefined): LucideIcon => (ICONS as Record<string, LucideIcon>)[name ?? ""] ?? Droplet;
const PADS: Record<string, string> = { c1: "bg-pad-c1", c2: "bg-pad-c2", c3: "bg-pad-c3", c4: "bg-pad-c4", c5: "bg-pad-c5", c6: "bg-pad-c6" };

/** Photos that are not there: asked once per visit. */
const missing = new Set<string>();

interface Props {
  src: string | null;
  width: MediaWidth;
  /** A sharper file for big pictures. */
  wide?: MediaWidth;
  category?: Pick<CategoryDto, "icon" | "tint">;
  alt?: string;
  eager?: boolean;
  faded?: boolean;
  iconSize?: number;
  className?: string;
}

export function Photo({ src, width, wide, category, alt = "", eager, faded, iconSize = 40, className = "" }: Props) {
  const [, setFailed] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const Icon = categoryIcon(category?.icon);
  const show = src !== null && !missing.has(src);
  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${PADS[category?.tint ?? ""] ?? "bg-surface-2"} ${className}`}>
      {!loaded && <Icon size={iconSize} strokeWidth={1.25} className={`text-accent ${faded ? "opacity-30" : "opacity-50"}`} aria-hidden="true" />}
      {show && (
        <img
          key={src}
          src={staticImage(src, width)}
          srcSet={wide ? `${staticImage(src, width)} ${width}w, ${staticImage(src, wide)} ${wide}w` : undefined}
          sizes={wide ? "100vw" : undefined}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className={`absolute inset-0 size-full object-cover ${!loaded ? "opacity-0" : faded ? "opacity-50" : ""}`}
          onLoad={() => setLoaded(true)}
          onError={() => {
            missing.add(src);
            setFailed((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
