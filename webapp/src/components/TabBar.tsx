// Bottom navigation (05-design §4): five main tabs.
import { House, LayoutGrid, ShoppingBag, Sparkles, User } from "lucide-react";
import { useLocation } from "wouter";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";

const TABS = [
  { path: "/", icon: House, key: "tab.home" },
  { path: "/catalog", icon: LayoutGrid, key: "tab.catalog" },
  { path: "/mia", icon: Sparkles, key: "tab.mia" },
  { path: "/cart", icon: ShoppingBag, key: "tab.cart" },
  { path: "/profile", icon: User, key: "tab.profile" },
] as const;

export function TabBar() {
  const t = useT();
  const [location, navigate] = useLocation();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface px-1 pb-[var(--safe-bottom)]">
      {TABS.map(({ path, icon: Icon, key }) => {
        const active = location === path;
        return (
          <button
            key={path}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => {
              if (active) return;
              haptic.select();
              // Tabs do not pile up in the history.
              navigate(path, { replace: true });
            }}
            className={`t-caption flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 ${active ? "text-accent" : "text-text-2"}`}
          >
            <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
            <span className="max-w-full truncate">{t(key)}</span>
          </button>
        );
      })}
    </nav>
  );
}
