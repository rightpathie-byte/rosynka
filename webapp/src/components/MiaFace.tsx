// Mia's picture is the bot's: a drop with an R (03-brand §6). A drop icon until it is loaded.
import { Photo } from "./Photo";

const ICON = { icon: "droplet", tint: "" };

export const MiaFace = ({ className, iconSize }: { className: string; iconSize: number }) => (
  <div className={`shrink-0 overflow-hidden rounded-full ${className}`} aria-hidden="true">
    <Photo src="/media/rosynka/avatar" width={iconSize > 24 ? 400 : 160} category={ICON} iconSize={iconSize} className="size-full" />
  </div>
);
