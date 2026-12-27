// S-ADM-SETTINGS (F-A11): every field is saved by itself, when the owner leaves it. And the team.
import { useEffect, useRef, useState } from "react";
import type { AdminSettingsDto, PatchSettings } from "../../../../shared/types";
import { saveSettings, useAdminSettings, useInvite, useRemindNow, useRemoveManager, useResetDemo, useSaveSheet, useSheets, useTeam } from "../../api/admin";
import { useMe } from "../../api/queries";
import { DemoBar } from "../../components/DemoBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { AreaField, TextField } from "../../components/Field";
import { Screen } from "../../components/Screen";
import { Load, RowsSkeleton } from "../../components/States";
import { SwitchRow } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { moneyChars, parseMoney, showMoney } from "../../lib/money";
import { codeOf, showError } from "../../lib/errors";
import { dateTime } from "../../lib/format";
import { haptic, openLink, openTelegramLink } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT, type TextKey } from "../../texts";

export function AdminSettings() {
  const t = useT();
  const settings = useAdminSettings();
  return (
    <Screen title={t("adm.set")}>
      <Load query={settings} skeleton={<RowsSkeleton className="h-52" />}>
        {(d) => <Groups {...d} />}
      </Load>
    </Screen>
  );
}

const digits = (max: number) => (v: string) => v.replace(/\D/g, "").slice(0, max);

function Groups({ name, settings: s }: AdminSettingsDto) {
  const t = useT();
  const { contacts, managerHours, pickup } = s;
  return (
    <div className="flex flex-col gap-4">
      <Demo />
      <Card title={t("adm.set.shop")}>
        <Auto label="adm.set.name" value={name} max={60} read={(v) => (v ? { name: v } : "adm.set.bad.name")} />
        <Auto area label="adm.set.desc_uk" value={s.descriptionUk} max={500} read={(v) => ({ descriptionUk: v })} />
        <Auto area label="adm.set.desc_en" value={s.descriptionEn} max={500} read={(v) => ({ descriptionEn: v })} />
      </Card>
      <Card title={t("adm.set.contacts")}>
        <Auto label="adm.set.phone" type="tel" value={contacts.phone} max={20} read={(phone) => ({ contacts: { ...contacts, phone } })} />
        <Auto label="Telegram" placeholder="@" value={contacts.telegram} max={40} read={(telegram) => ({ contacts: { ...contacts, telegram } })} />
        <Auto label="Instagram" placeholder="@" value={contacts.instagram} max={40} read={(instagram) => ({ contacts: { ...contacts, instagram } })} />
        <Hours title={t("adm.set.hours")} value={managerHours} save={(h) => ({ managerHours: h })} />
      </Card>
      <Pickup value={pickup} />
      <Sheets />
      <Card title={t("adm.set.rules")}>
        <Auto
          label="adm.set.free"
          inputMode="decimal"
          hint="adm.set.free.hint"
          value={s.freeDeliveryFrom === null ? "" : showMoney(s.freeDeliveryFrom)}
          max={10}
          clean={moneyChars}
          read={(v) => {
            const sum = v === "" ? null : parseMoney(v);
            return v !== "" && !sum ? "adm.set.bad.number" : { freeDeliveryFrom: sum };
          }}
        />
        <SwitchRow on={s.codEnabled} onChange={(codEnabled) => void saveSettings({ codEnabled })}>
          {t("adm.set.cod")}
        </SwitchRow>
        <SwitchRow on={s.cartReminder} onChange={(cartReminder) => void saveSettings({ cartReminder })}>
          {t("adm.set.remind")}
        </SwitchRow>
        <Auto
          label="adm.set.mia"
          hint="adm.set.mia.hint"
          inputMode="numeric"
          value={String(s.aiDailyLimit)}
          max={3}
          clean={digits(3)}
          read={(v) => (Number(v) >= 1 && Number(v) <= 200 ? { aiDailyLimit: Number(v) } : "adm.set.bad.number")}
        />
      </Card>
    </div>
  );
}

interface AutoProps {
  /** A text's key, or a name that is the same in both languages. */
  label: TextKey | "Telegram" | "Instagram";
  value: string;
  max: number;
  /** → what to save, or the text of what is wrong. */
  read: (typed: string) => PatchSettings | TextKey;
  clean?: (typed: string) => string;
  hint?: TextKey;
  area?: boolean;
  type?: "tel" | "time";
  inputMode?: "decimal" | "numeric";
  placeholder?: string;
}

function Auto({ label, value, max, read, clean = (v) => v, hint, area, ...input }: AutoProps) {
  const t = useT();
  /** What is typed and not saved yet; null = what the shop has. */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const live = useRef({ draft, value, read });
  live.current = { draft, value, read };
  const save = useRef(async () => {
    const { draft: typed, value: now, read: toPatch } = live.current;
    if (typed === null) return;
    const v = typed.trim();
    if (v === now) {
      setError(null);
      return setDraft(null);
    }
    const patch = toPatch(v);
    if (typeof patch === "string") return setError(patch);
    setError(null);
    const saved = await saveSettings(patch);
    if (saved && live.current.draft === typed) setDraft(null);
  });
  // «Back» while the cursor is in the field.
  useEffect(() => {
    const { current } = save;
    return () => void current();
  }, []);
  const name = label === "Telegram" || label === "Instagram" ? label : t(label);
  const props = {
    ...input,
    label: name,
    note: " ",
    value: draft ?? value,
    maxLength: max,
    error: error && t(error),
    hint: hint && t(hint),
    onChange: (v: string) => {
      setError(null);
      setDraft(clean(v));
    },
    onBlur: () => void save.current(),
  };
  return area ? <AreaField {...props} /> : <TextField {...props} />;
}

/** F-D3. */
function Demo() {
  const t = useT();
  const { data: me } = useMe();
  const reset = useResetDemo();
  const remind = useRemindNow();
  if (me?.mode !== "demo") return null;
  return (
    <Card title={t("demo.card")}>
      <Button
        small
        look="soft"
        loading={remind.isPending}
        onClick={() =>
          remind.mutate(undefined, {
            onSuccess: (r) => {
              if (r === "sent") haptic.success();
              else haptic.error();
              toast(t(`demo.remind.${r}`), r === "sent" ? "success" : "error");
            },
            onError: showError,
          })
        }
      >
        {t("demo.remind")}
      </Button>
      <Button
        small
        look="danger"
        loading={reset.isPending}
        onClick={() =>
          void ask({ title: t("demo.reset.q"), ok: t("demo.reset"), other: t("adm.no"), danger: true }).then(
            (a) =>
              a === "ok" &&
              reset.mutate(undefined, {
                onSuccess: () => {
                  haptic.success();
                  toast(t("demo.reset.done"), "success");
                },
                onError: showError,
              }),
          )
        }
      >
        {t("demo.reset")}
      </Button>
    </Card>
  );
}

/** F-A10. */
function Sheets() {
  const t = useT();
  const { data } = useSheets();
  const save = useSaveSheet();
  const [link, setLink] = useState("");
  const [bad, setBad] = useState<TextKey | null>(null);
  // The demo without a shared spreadsheet has nothing to tell.
  if (!data || (data.demo && !data.url)) return null;
  const { serviceEmail, url, writtenAt } = data;
  const connect = () =>
    save.mutate(link.trim(), {
      onSuccess: () => {
        haptic.success();
        setLink("");
      },
      onError: (e) => {
        const code = codeOf(e);
        if (code !== "VALIDATION" && code !== "SHEETS_NO_ACCESS") return showError(e);
        haptic.error();
        setBad(code === "VALIDATION" ? "adm.sheet.bad" : "adm.sheet.no_access");
      },
    });
  return (
    <Card title={t("adm.sheet")}>
      {data.demo && <p className="t-small text-text-2">{t("adm.sheet.demo")}</p>}
      {!data.demo && url && <p className="t-small text-text-2">{writtenAt ? t("adm.sheet.on_at", { datetime: dateTime(writtenAt, t.lang) }) : t("adm.sheet.on")}</p>}
      {data.late && <p className="t-small rounded-md bg-surface-2 p-3">{t("adm.sheet.late")}</p>}
      {url && (
        <div className="flex flex-wrap gap-2 *:grow *:whitespace-nowrap">
          <Button small onClick={() => openLink(url)}>
            {t("adm.sheet.open")}
          </Button>
          {!data.demo && (
            <Button small look="plain" loading={save.isPending} onClick={() => void ask({ title: t("adm.sheet.off.q"), ok: t("adm.sheet.off"), other: t("adm.no"), danger: true }).then((a) => a === "ok" && save.mutate(null))}>
              {t("adm.sheet.off")}
            </Button>
          )}
        </div>
      )}
      {!data.demo && !url && !serviceEmail && <p className="t-small text-text-2">{t("adm.sheet.none")}</p>}
      {!url && serviceEmail && (
        <>
          <p className="t-small break-words text-text-2 select-text">{t("adm.sheet.hint", { service_email: serviceEmail })}</p>
          <Button small look="plain" onClick={() => void navigator.clipboard.writeText(serviceEmail).then(() => (haptic.success(), toast(t("adm.sheet.copied"), "success")), () => undefined)}>
            {t("adm.sheet.copy")}
          </Button>
          <TextField
            label={t("adm.sheet.link")}
            note=" "
            value={link}
            maxLength={300}
            error={bad && t(bad)}
            onChange={(v) => {
              setBad(null);
              setLink(v);
            }}
          />
          <Button loading={save.isPending} disabled={!link.trim()} onClick={connect}>
            {t("adm.sheet.connect")}
          </Button>
        </>
      )}
    </Card>
  );
}

type Range = { from: string; to: string };

function Hours({ title, value, save }: { title: string; value: Range; save: (h: Range) => PatchSettings }) {
  const read = (h: Range) => (h.from && h.to && h.from < h.to ? save(h) : "adm.set.bad.hours");
  return (
    <div role="group" aria-label={title}>
      <p className="t-strong mb-2">{title}</p>
      <div className="grid grid-cols-2 items-start gap-3">
        <Auto type="time" label="adm.set.from" value={value.from} max={5} read={(from) => read({ ...value, from })} />
        <Auto type="time" label="adm.set.to" value={value.to} max={5} read={(to) => read({ ...value, to })} />
      </div>
    </div>
  );
}

function Pickup({ value }: { value: AdminSettingsDto["settings"]["pickup"] }) {
  const t = useT();
  /** Switched on, but there is no address yet: nothing to save. */
  const [opened, setOpened] = useState(false);
  const p = value ?? { addressUk: "", addressEn: "", hours: { from: "10:00", to: "20:00" } };
  const on = value !== null || opened;
  return (
    <Card title={t("adm.set.pickup")}>
      <SwitchRow
        on={on}
        onChange={(next) => {
          setOpened(next);
          if (!next && value) void saveSettings({ pickup: null });
        }}
      >
        {t("adm.set.pickup.on")}
      </SwitchRow>
      {on && (
        <>
          <Auto label="adm.set.addr_uk" value={p.addressUk} max={160} read={(addressUk) => (addressUk ? { pickup: { ...p, addressUk } } : "adm.set.bad.addr")} />
          {value && (
            <>
              <Auto label="adm.set.addr_en" value={p.addressEn} max={160} read={(addressEn) => ({ pickup: { ...p, addressEn } })} />
              <Hours title={t("adm.set.hours")} value={p.hours} save={(hours) => ({ pickup: { ...p, hours } })} />
            </>
          )}
        </>
      )}
    </Card>
  );
}

export function AdminTeam() {
  const t = useT();
  const team = useTeam();
  const { data: me } = useMe();
  const invite = useInvite();
  const remove = useRemoveManager();
  const link = invite.data;
  return (
    <Screen title={t("adm.team")}>
      <DemoBar />
      <Load query={team} skeleton={<RowsSkeleton n={2} className="h-16" />}>
        {({ members, canInvite }) => (
          <div className="flex flex-col gap-4">
            <ul className="overflow-hidden rounded-lg bg-surface">
              {members.map((m) => (
                <li key={m.tgId} className="flex min-h-16 items-center justify-between gap-3 border-b border-border px-4 py-2 last:border-0">
                  <span className="min-w-0">
                    <span className="t-body block truncate">
                      {m.name}
                      {m.you && <span className="text-text-2">{` · ${t("adm.team.you")}`}</span>}
                    </span>
                    <span className="t-caption block truncate text-text-2">
                      {t(`adm.role.${m.role}`)}
                      {m.username && ` · @${m.username}`}
                    </span>
                  </span>
                  {m.role === "manager" && (
                    <Button
                      small
                      look="danger"
                      onClick={() => void ask({ title: t("adm.team.remove.q", { name: m.name }), ok: t("adm.team.remove"), other: t("adm.no"), danger: true }).then((a) => a === "ok" && remove.mutate(m.tgId))}
                    >
                      {t("adm.team.remove")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {canInvite && !link && (
              <Button block loading={invite.isPending} onClick={() => invite.mutate()}>
                {t("adm.team.invite")}
              </Button>
            )}
            {link && (
              <Card title={t("adm.team.invite")}>
                <p className="t-small break-all rounded-md bg-surface-2 p-3 select-text">{link}</p>
                <p className="t-small text-text-2">{t("adm.team.link")}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button small look="plain" onClick={() => void navigator.clipboard.writeText(link).then(() => (haptic.success(), toast(t("adm.team.copied"), "success")), () => undefined)}>
                    {t("adm.team.copy")}
                  </Button>
                  <Button small onClick={() => openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}`)}>
                    {t("adm.team.send")}
                  </Button>
                </div>
              </Card>
            )}
            {me?.mode === "demo" && <p className="t-small text-text-2">{t("adm.team.demo")}</p>}
          </div>
        )}
      </Load>
    </Screen>
  );
}
