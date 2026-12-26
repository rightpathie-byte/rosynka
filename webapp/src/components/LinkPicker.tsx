// What a banner or the button of a broadcast opens: a screen of the shop.
import type { AdminProductsDto } from "../../../shared/types";
import { local } from "../lib/format";
import { useT } from "../texts";
import { Chip } from "./Chip";
import { BOX } from "./Field";

const KINDS = ["home", "category", "product", "mia"] as const;
type Kind = (typeof KINDS)[number];
const FIRST: Record<Kind, string> = { home: "/", category: "/catalog/", product: "/product/", mia: "/mia" };

const kindOf = (link: string): Kind => (link.startsWith("/product/") ? "product" : link.startsWith("/catalog") ? "category" : link === "/mia" || link === "/ai" ? "mia" : "home");
/** «/product/» with nothing chosen yet. */
export const linkReady = (link: string): boolean => !/^\/(product|catalog)\/$/.test(link);

export function LinkPicker({ link, onChange, shop, error }: { link: string; onChange: (link: string) => void; shop: AdminProductsDto | undefined; error?: boolean }) {
  const t = useT();
  const kind = kindOf(link);
  const list = kind === "category" ? (shop?.categories ?? []) : kind === "product" ? (shop?.products.filter((p) => p.visible) ?? []) : null;
  return (
    <div role="group" aria-label={t("adm.link")} data-invalid={error ? "" : undefined}>
      <p className="t-small mb-2">{t("adm.link")}</p>
      <div className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <Chip key={k} surface="bg-surface-2" on={kind === k} onClick={() => kind !== k && onChange(FIRST[k])}>
            {t(`adm.link.${k}`)}
          </Chip>
        ))}
      </div>
      {list && (
        <select aria-label={t(`adm.link.${kind}`)} className={`${BOX} mt-3 h-12 ${error ? "border-danger" : "border-border"}`} value={link} onChange={(e) => onChange(e.target.value)}>
          <option value={FIRST[kind]}>{t("adm.link.choose")}</option>
          {list.map((x) => (
            <option key={x.id} value={`${FIRST[kind]}${x.id}`}>
              {local(x, "name", t.lang)}
            </option>
          ))}
        </select>
      )}
      {error && <p className="t-small mt-1.5 text-danger">{t("adm.link.bad")}</p>}
    </div>
  );
}
