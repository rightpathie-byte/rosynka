// Bottom navigation (05-design §4): five main tabs and the number of pieces in the cart.
import { House, LayoutGrid, ShoppingBag, Sparkles, User } from "lucide-react";
import { useLocation } from "wouter";
import { useCart } from "../api/cart";
import { useMe } from "../api/queries";
import { typing } from "../lib/keyboard";
import { replace } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";

const TABS = [
  { path: "/", icon: House, key: "tab.home" },
  { path: "/catalog", icon: LayoutGrid, key: "tab.catalog" },
  { path: "/mia", icon: Sparkles, key: "tab.mia" },
  { path: "/cart", icon: ShoppingBag, key: "tab.cart" },
  { path: "/profile", icon: User, key: "tab.profile" },
] as const;

/** The tab a route belongs to; null = a screen without the navigation. */
export function tabOf(path: string): string | null {
  const p = path.split("?")[0]!;
  if (p.startsWith("/catalog")) return "/catalog";
  return TABS.find((t) => t.path === p)?.path ?? null;
}

export function TabBar() {
  const t = useT();
  const [location] = useLocation();
  const { data: cart } = useCart();
  const { data: me } = useMe();
  const count = cart?.count ?? me?.cartCount ?? 0;
  const current = tabOf(location);
  const hidden = typing.use();
  if (current === null || hidden) return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface px-1 pb-[var(--safe-bottom)]">
      {TABS.map(({ path, icon: Icon, key }) => {
        const active = current === path;
        return (
          <button
            key={path}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => {
              if (active) return window.scrollTo({ top: 0, behavior: "smooth" });
              haptic.select();
              replace(path);
            }}
            className={`t-caption flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 ${active ? "text-accent" : "text-text-2"}`}
          >
            <span className="relative" data-cart-target={path === "/cart" ? "" : undefined}>
              <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
              {path === "/cart" && count > 0 && (
                <span key={count} className="roll absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-on-accent tabular-nums">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{t(key)}</span>
          </button>
        );
      })}
    </nav>
  );
}
