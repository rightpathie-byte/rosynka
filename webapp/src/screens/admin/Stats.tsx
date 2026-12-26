// S-ADM-STATS (F-A9).
import { useState } from "react";
import { PERIODS, type Period } from "../../../../shared/constants";
import type { StatsDto } from "../../../../shared/types";
import { useStats } from "../../api/admin";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { Segment } from "../../components/Switch";
import { day, local, price } from "../../lib/format";
import { useT } from "../../texts";

export function AdminStats() {
  const t = useT();
  const [period, setPeriod] = useState<Period>("7d");
  const stats = useStats(period);
  return (
    <Screen title={t("adm.stats")}>
      <div className="mb-4">
        <Segment block label={t("adm.stats.period")} value={period} options={PERIODS.map((p) => ({ value: p, text: t(`adm.stats.${p}`) }))} onChange={setPeriod} />
      </div>
      <Load query={stats} skeleton={<RowsSkeleton n={2} className="h-40" />}>
        {(s) => (
          <div className={`flex flex-col gap-4 transition-opacity ${stats.isPlaceholderData ? "opacity-60" : ""}`}>
            <dl className="grid grid-cols-2 gap-2">
              <Tile name={t("adm.stats.orders")}>{s.orders}</Tile>
              <Tile name={t("adm.stats.revenue")}>{price(s.revenue, t.lang)}</Tile>
              <Tile name={t("adm.stats.average")}>{price(s.average, t.lang)}</Tile>
              <Tile name={t("adm.stats.online")}>{s.online}%</Tile>
            </dl>
            {s.orders === 0 ? (
              <Empty title={t("adm.stats.none")} />
            ) : (
              <>
                {s.days.length > 1 && <Days key={s.days.length} days={s.days} />}
                <Card title={t("adm.stats.top")}>
                  <ol className="flex flex-col gap-3">
                    {s.top.map((p, i) => (
                      <li key={p.productId} className="flex items-baseline gap-3">
                        <span className="t-small w-4 shrink-0 text-text-2 tabular-nums">{i + 1}</span>
                        <span className="t-small min-w-0 flex-1">
                          {local(p, "name", t.lang)}
                          <span className="t-caption block text-text-2">{t("adm.prod.stock", { n: p.qty })}</span>
                        </span>
                        <span className="t-small shrink-0 tabular-nums">{price(p.revenue, t.lang)}</span>
                      </li>
                    ))}
                  </ol>
                </Card>
              </>
            )}
            <Card title={t("adm.stats.mia")}>
              <p className="t-body">{t("adm.stats.mia.text", { n: s.mia.dialogs, p: s.mia.handed })}</p>
            </Card>
          </div>
        )}
      </Load>
    </Screen>
  );
}

function Tile({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-20 min-w-0 flex-col justify-between gap-1 rounded-lg bg-surface p-3">
      <dt className="t-caption text-text-2">{name}</dt>
      <dd className="t-price m-0 truncate">{children}</dd>
    </div>
  );
}

/** One bar a day. A tap names the day and its sum; at first it is the best one. */
function Days({ days }: { days: StatsDto["days"] }) {
  const t = useT();
  const max = Math.max(...days.map((d) => d.revenue), 1);
  const [at, setAt] = useState(() => days.findIndex((d) => d.revenue === max));
  const chosen = days[at] ?? days.at(-1)!;
  return (
    <Card title={t("adm.stats.days")}>
      <p className="-mt-2" aria-live="polite">
        <span className="t-strong tabular-nums">{price(chosen.revenue, t.lang)}</span>
        <span className="t-small text-text-2">{` · ${day(chosen.date, t.lang)} · ${t("adm.stats.count", { n: chosen.orders })}`}</span>
      </p>
      {/* Hit targets are the whole column, wider and taller than the bar. */}
      <div className="flex h-36 border-b border-border" aria-hidden="true">
        {days.map((d, i) => (
          <div key={d.date} className="flex h-full min-w-0 flex-1 items-end justify-center px-px" onPointerDown={() => setAt(i)} onPointerEnter={(e) => (e.pointerType === "mouse" || e.buttons > 0) && setAt(i)}>
            <div className={`w-full max-w-6 rounded-t-[4px] bg-accent transition-opacity ${i === at ? "" : "opacity-45"}`} style={{ height: d.revenue > 0 ? `max(3px, ${(d.revenue / max) * 100}%)` : 0 }} />
          </div>
        ))}
      </div>
      <p className="t-caption -mt-2 flex justify-between text-text-2" aria-hidden="true">
        <span>{day(days[0]!.date, t.lang)}</span>
        <span>{day(days.at(-1)!.date, t.lang)}</span>
      </p>
      <table className="sr-only">
        <caption>{t("adm.stats.days")}</caption>
        <thead>
          <tr>
            <th>{t("adm.stats.day")}</th>
            <th>{t("adm.stats.revenue")}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{day(d.date, t.lang)}</td>
              <td>{price(d.revenue, t.lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
