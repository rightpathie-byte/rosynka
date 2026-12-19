import { DEMO_VIEWS } from "../../../shared/constants";
import { useDemoView } from "../api/admin";
import { useMe } from "../api/queries";
import { showError } from "../lib/errors";
import { replace } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT } from "../texts";

/** «Демо · Ви дивитесь як: …» at the top of the admin tabs; nothing in a real shop. */
export function DemoBar() {
  const t = useT();
  const { data: me } = useMe();
  const view = useDemoView();
  if (me?.mode !== "demo") return null;
  const shown = view.isPending ? view.variables : me.demoView;
  return (
    <section className="mb-4 rounded-lg bg-accent-soft p-3 text-on-accent-soft">
      <p id="demo-view" className="t-caption mb-2">
        {t("adm.demo.as")}
      </p>
      <div className="flex rounded-md bg-surface p-1 text-text" role="radiogroup" aria-labelledby="demo-view">
        {DEMO_VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={shown === v}
            disabled={view.isPending}
            className={`t-small h-9 min-w-0 flex-1 rounded-sm px-1 ${shown === v ? "bg-accent text-on-accent" : ""}`}
            onClick={() => {
              if (v === me.demoView) return;
              haptic.select();
              // Out of here first: inside, a buyer would be made the owner again.
              if (v === "buyer") replace("/");
              view.mutateAsync(v).then(() => toast(t("adm.demo.now", { role: t(`adm.role.${v}`).toLowerCase() })), showError);
            }}
          >
            {t(`adm.role.${v}`)}
          </button>
        ))}
      </div>
    </section>
  );
}
