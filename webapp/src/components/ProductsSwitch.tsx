// «Товари | Залишки»: one tab of the owner, two screens. A manager has only the stock.
import { useLocation } from "wouter";
import { useMe } from "../api/queries";
import { replace } from "../lib/nav";
import { useT } from "../texts";
import { Segment } from "./Switch";

export function ProductsSwitch() {
  const t = useT();
  const [path] = useLocation();
  const { data: me } = useMe();
  if (me?.role !== "owner") return null;
  return (
    <div className="mb-3">
      <Segment
        block
        label={t("adm.section")}
        value={path.startsWith("/admin/stock") ? "/admin/stock" : "/admin/products"}
        options={[
          { value: "/admin/products", text: t("adm.tab.products") },
          { value: "/admin/stock", text: t("adm.tab.stock") },
        ]}
        onChange={replace}
      />
    </div>
  );
}
