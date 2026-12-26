// S-ADM-HOME (F-A1).
import { useAdminHome } from "../../api/admin";
import { useMe } from "../../api/queries";
import { DemoBar } from "../../components/DemoBar";
import { Screen } from "../../components/Screen";
import { Load, RowsSkeleton } from "../../components/States";
import { hour, price } from "../../lib/format";
import { replace } from "../../lib/nav";
import { haptic } from "../../lib/telegram";
import { useT } from "../../texts";
import { ordersTab } from "./Orders";
import { stockFilter } from "./Stock";

export function AdminHome() {
  const t = useT();
  const home = useAdminHome();
  const { data: me } = useMe();
  const h = hour(Date.now());
  return (
    <Screen tab title={t(h >= 5 && h < 12 ? "adm.hello.morning" : h >= 12 && h < 18 ? "adm.hello.day" : "adm.hello.evening", { first_name: me?.firstName ?? "" })}>
      <DemoBar />
      <Load query={home} skeleton={<RowsSkeleton n={2} className="h-36" />}>
        {({ waiting, today, sheetsLate }) => (
          <div className="flex flex-col gap-6">
            {sheetsLate && <p className="t-small rounded-lg bg-surface-2 p-3">{t("adm.sheet.late")}</p>}
            <section>
              <h2 className="t-h3 mb-3">{t("adm.waiting")}</h2>
              <div className="grid grid-cols-3 gap-2">
                <Tile
                  n={waiting.orders}
                  label={t("adm.waiting.orders")}
                  onClick={() => {
                    ordersTab.set("new");
                    replace("/admin/orders");
                  }}
                />
                <Tile n={waiting.questions} label={t("adm.waiting.questions")} onClick={() => replace("/admin/mia")} />
                <Tile
                  n={waiting.low}
                  label={t("adm.waiting.low")}
                  onClick={() => {
                    stockFilter.set("low");
                    replace("/admin/stock");
                  }}
                />
              </div>
            </section>
            {today && (
              <section>
                <h2 className="t-h3 mb-3">{t("adm.today")}</h2>
                <dl className="flex flex-col gap-3 rounded-lg bg-surface p-4">
                  <Line name={t("adm.today.orders")}>{today.orders}</Line>
                  <Line name={t("adm.today.revenue")}>{price(today.revenue, t.lang)}</Line>
                  <Line name={t("adm.today.average")}>{price(today.average, t.lang)}</Line>
                </dl>
              </section>
            )}
          </div>
        )}
      </Load>
    </Screen>
  );
}

function Tile({ n, label, onClick }: { n: number; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={`flex min-h-24 min-w-0 flex-col justify-between gap-2 rounded-lg p-3 text-left ${n > 0 ? "bg-accent-soft text-on-accent-soft" : "bg-surface text-text-2"}`}
    >
      <span className="t-price">{n}</span>
      <span className="t-caption w-full hyphens-auto">{label}</span>
    </button>
  );
}

function Line({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="t-body text-text-2">{name}</dt>
      <dd className="t-h3 m-0 tabular-nums">{children}</dd>
    </div>
  );
}
