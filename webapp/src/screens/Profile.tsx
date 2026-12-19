// S-PROFILE (F-B9) and «Про магазин».
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { LANGS } from "../../../shared/constants";
import { useMe, usePatchMe, useShop } from "../api/queries";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { Load, RowsSkeleton } from "../components/States";
import { local } from "../lib/format";
import { go } from "../lib/nav";
import { haptic, openLink, openTelegramLink } from "../lib/telegram";
import { useT } from "../texts";

const ROW = "t-body flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-border px-4 text-left last:border-0";

export function Profile() {
  const t = useT();
  const me = useMe();
  const patch = usePatchMe();
  return (
    <Screen tab title={me.data?.firstName ?? t("tab.profile")}>
      <Load query={me} skeleton={<RowsSkeleton n={2} className="h-52" />}>
        {(m) => (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-surface">
              <Link to="/orders">{t("profile.orders")}</Link>
              <Link to="/favorites">{t("profile.favorites")}</Link>
              {m.staff && <Link to="/admin">{t(m.mode === "demo" ? "profile.admin.demo" : "profile.admin")}</Link>}
              <div className={ROW} role="radiogroup" aria-label={t("profile.lang")}>
                {t("profile.lang")}
                <span className="flex rounded-md bg-surface-2 p-1">
                  {LANGS.map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={m.lang === l}
                      className={`t-small h-9 rounded-sm px-3 ${m.lang === l ? "bg-accent text-on-accent" : ""}`}
                      onClick={() => {
                        if (m.lang === l) return;
                        haptic.select();
                        patch.mutate({ lang: l });
                      }}
                    >
                      {t(`lang.${l}`)}
                    </button>
                  ))}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={m.newsOptIn}
                className={ROW}
                onClick={() => {
                  haptic.select();
                  patch.mutate({ newsOptIn: !m.newsOptIn });
                }}
              >
                {t("profile.news")}
                <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${m.newsOptIn ? "bg-accent" : "bg-border"}`}>
                  <span className={`size-6 rounded-full bg-surface transition-transform ${m.newsOptIn ? "translate-x-5" : ""}`} />
                </span>
              </button>
              <Link to="/about">{t("profile.about")}</Link>
            </div>
            {m.mode === "demo" && (
              <section className="flex flex-col items-start gap-2 rounded-lg bg-accent-soft p-4 text-on-accent-soft">
                <h2 className="t-h3">{t("profile.dev")}</h2>
                <p className="t-small">{t("profile.dev.text")}</p>
                {m.developer && (
                  <Button small className="mt-1" onClick={() => openTelegramLink(`https://t.me/${m.developer}`)}>
                    {t("profile.dev.write")}
                  </Button>
                )}
              </section>
            )}
          </div>
        )}
      </Load>
    </Screen>
  );
}

function Link({ to, children }: { to: string; children: ReactNode }) {
  return (
    <button type="button" className={ROW} onClick={() => go(to)}>
      {children}
      <ChevronRight size={18} strokeWidth={1.75} className="text-text-2" aria-hidden="true" />
    </button>
  );
}

export function About() {
  const t = useT();
  const shop = useShop();
  return (
    <Screen title={t("profile.about")}>
      <Load query={shop} skeleton={<RowsSkeleton />}>
        {({ name, settings: s }) => {
          const telegram = /^@?(\w{4,32})$/.exec(s.contacts.telegram)?.[1];
          const instagram = /^@?([\w.]{1,30})$/.exec(s.contacts.instagram)?.[1];
          return (
            <div className="flex flex-col gap-4">
              <section className="rounded-lg bg-surface p-4">
                <h2 className="t-h2">{name}</h2>
                <p className="t-body mt-2 whitespace-pre-line">{local(s, "description", t.lang)}</p>
              </section>
              <dl className="flex flex-col gap-3 rounded-lg bg-surface p-4">
                <Fact name={t("about.hours")}>{`${s.managerHours.from}–${s.managerHours.to}`}</Fact>
                {s.pickup && <Fact name={t("about.pickup")}>{`${local(s.pickup, "address", t.lang)}, ${s.pickup.hours.from}–${s.pickup.hours.to}`}</Fact>}
                {s.contacts.phone && <Fact name={t("co.phone")}>{s.contacts.phone}</Fact>}
                {telegram && (
                  <Fact name="Telegram">
                    <button type="button" className="text-accent" onClick={() => openTelegramLink(`https://t.me/${telegram}`)}>{`@${telegram}`}</button>
                  </Fact>
                )}
                {instagram && (
                  <Fact name="Instagram">
                    <button type="button" className="text-accent" onClick={() => openLink(`https://www.instagram.com/${instagram}`)}>{`@${instagram}`}</button>
                  </Fact>
                )}
              </dl>
            </div>
          );
        }}
      </Load>
    </Screen>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="t-small text-text-2">{name}</dt>
      <dd className="t-body m-0">{children}</dd>
    </div>
  );
}
