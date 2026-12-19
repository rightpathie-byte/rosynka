// «Ще», and «Мія» until the buyers' chats appear there (stage 7).
import { ChevronRight } from "lucide-react";
import { DemoBar } from "../../components/DemoBar";
import { Screen } from "../../components/Screen";
import { Empty } from "../../components/States";
import { replace } from "../../lib/nav";
import { useT } from "../../texts";

export function AdminMore() {
  const t = useT();
  return (
    <Screen tab title={t("adm.tab.more")}>
      <DemoBar />
      <button type="button" className="t-body flex min-h-[52px] w-full items-center justify-between gap-3 rounded-lg bg-surface px-4 text-left" onClick={() => replace("/")}>
        {t("adm.to_shop")}
        <ChevronRight size={18} strokeWidth={1.75} className="text-text-2" aria-hidden="true" />
      </button>
    </Screen>
  );
}

export function AdminMia() {
  const t = useT();
  return (
    <Screen tab title={t("tab.mia")}>
      <Empty title={t("adm.mia.soon")} text={t("adm.mia.soon.hint")} />
    </Screen>
  );
}
