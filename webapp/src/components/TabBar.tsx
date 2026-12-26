// Bottom navigation (05-design §4): five main tabs and the number of pieces in the cart; another five in the admin part.
import { Boxes, ClipboardList, Ellipsis, House, LayoutGrid, Package, ShoppingBag, Sparkles, User, type LucideIcon } from "lucide-react";
import { useLocation } from "wouter";
import { useAdminHome } from "../api/admin";
import { useCart } from "../api/cart";
import { useMe } from "../api/queries";
import { typing } from "../lib/keyboard";
import { replace } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT, type TextKey } from "../texts";

interface Tab {
  path: string;
  icon: LucideIcon;
  key: TextKey;
}

const TABS: readonly Tab[] = [
  { path: "/", icon: House, key: "tab.home" },
  { path: "/catalog", icon: LayoutGrid, key: "tab.catalog" },
  { path: "/mia", icon: Sparkles, key: "tab.mia" },
  { path: "/cart", icon: ShoppingBag, key: "tab.cart" },
  { path: "/profile", icon: User, key: "tab.profile" },
];

const ADMIN_TABS: readonly Tab[] = [
  { path: "/admin", icon: House, key: "tab.home" },
  { path: "/admin/orders", icon: ClipboardList, key: "adm.tab.orders" },
  { path: "/admin/stock", icon: Boxes, key: "adm.tab.stock" },
  { path: "/admin/mia", icon: Sparkles, key: "tab.mia" },
  { path: "/admin/more", icon: Ellipsis, key: "adm.tab.more" },
];

/** The owner has the products there, and the stock next to them (components/ProductsSwitch.tsx). */
const OWNER_TABS: readonly Tab[] = ADMIN_TABS.map((t) => (t.path === "/admin/stock" ? { path: "/admin/products", icon: Package, key: "adm.tab.products" } : t));

/** The tab a route belongs to; null = a screen without the navigation. */
export function tabOf(path: string): string | null {
  const p = path.split("?")[0]!;
  if (p.startsWith("/catalog")) return "/catalog";
  return [...TABS, ...ADMIN_TABS, ...OWNER_TABS].find((t) => t.path === p)?.path ?? null;
}

export function TabBar() {
  const [location] = useLocation();
  const { data: me } = useMe();
  const current = tabOf(location);
  const hidden = typing.use();
  if (current === null || hidden) return null;
  if (!current.startsWith("/admin")) return <ShopTabs current={current} />;
  return me?.role ? <AdminTabs owner={me.role === "owner"} current={current} /> : null;
}

function ShopTabs({ current }: { current: string }) {
  const { data: cart } = useCart();
  const { data: me } = useMe();
  return <Bar tabs={TABS} current={current} badges={{ "/cart": cart?.count ?? me?.cartCount ?? 0 }} />;
}

function AdminTabs({ owner, current }: { owner: boolean; current: string }) {
  const { data: home } = useAdminHome();
  return <Bar tabs={owner ? OWNER_TABS : ADMIN_TABS} current={owner && current === "/admin/stock" ? "/admin/products" : current} badges={{ "/admin/orders": home?.waiting.orders ?? 0, "/admin/mia": home?.waiting.questions ?? 0 }} />;
}

function Bar({ tabs, current, badges }: { tabs: readonly Tab[]; current: string; badges: Record<string, number> }) {
  const t = useT();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface px-1 pb-[var(--safe-bottom)]">
      {tabs.map(({ path, icon: Icon, key }) => {
        const active = current === path;
        const count = badges[path] ?? 0;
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
              {count > 0 && (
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
