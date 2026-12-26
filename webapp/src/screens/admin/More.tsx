// «Ще».
import { ChevronRight } from "lucide-react";
import { useMe } from "../../api/queries";
import { DemoBar } from "../../components/DemoBar";
import { Screen } from "../../components/Screen";
import { go, replace } from "../../lib/nav";
import { useT, type TextKey } from "../../texts";

const OWNER_LINKS: readonly [string, TextKey][] = [
  ["/admin/stats", "adm.stats"],
  ["/admin/promos", "adm.promo"],
  ["/admin/broadcasts", "adm.news"],
  ["/admin/banners", "adm.ban"],
  ["/admin/kb", "adm.kb"],
  ["/admin/categories", "adm.cat"],
  ["/admin/settings", "adm.set"],
  ["/admin/team", "adm.team"],
];

const Row = ({ text, onClick }: { text: string; onClick: () => void }) => (
  <button type="button" className="t-body flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-border px-4 text-left last:border-0" onClick={onClick}>
    {text}
    <ChevronRight size={18} strokeWidth={1.75} className="text-text-2" aria-hidden="true" />
  </button>
);

export function AdminMore() {
  const t = useT();
  const { data: me } = useMe();
  return (
    <Screen tab title={t("adm.tab.more")}>
      <DemoBar />
      <div className="rounded-lg bg-surface">
        {me?.role === "owner" && OWNER_LINKS.map(([to, key]) => <Row key={to} text={t(key)} onClick={() => go(to)} />)}
        <Row text={t("adm.to_shop")} onClick={() => replace("/")} />
      </div>
    </Screen>
  );
}
