import { useEffect } from "react";
import { offline } from "../api/client";
import { flushCart } from "../api/cart";
import { queryClient } from "../api/queries";
import { useT } from "../texts";

/** E-15: a thin strip that goes away by itself; what waited is repeated. */
export function OfflineBanner() {
  const t = useT();
  const off = offline.use();
  useEffect(() => {
    const lost = () => offline.set(true);
    const found = () => {
      offline.set(false);
      void flushCart();
      void queryClient.invalidateQueries();
    };
    window.addEventListener("offline", lost);
    window.addEventListener("online", found);
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", found);
    };
  }, []);
  if (!off) return null;
  return (
    <div role="status" className="t-caption fixed inset-x-0 top-0 z-30 border-b border-border bg-surface px-5 pt-[calc(6px+var(--safe-top))] pb-1.5 text-center text-warning">
      {t("err.offline")}
    </div>
  );
}
