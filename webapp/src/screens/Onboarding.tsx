// S-ONB-1…3 (F-B1). Pictures come with the photos (stage 12): until then an icon on the pad.
import { LayoutGrid, Sparkles, Truck } from "lucide-react";
import { useState } from "react";
import { usePatchMe } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { haptic, showBackButton } from "../lib/telegram";
import { useT } from "../texts";
import { useEffect } from "react";

const STEPS = [
  { title: "onb.1.title", text: "onb.1.text", icon: LayoutGrid, pad: "bg-pad-c2" },
  { title: "onb.2.title", text: "onb.2.text", icon: Sparkles, pad: "bg-accent-soft" },
  { title: "onb.3.title", text: "onb.3.text", icon: Truck, pad: "bg-pad-c4" },
] as const;

export function Onboarding({ onDone }: { onDone: () => void }) {
  const t = useT();
  const patch = usePatchMe();
  const [n, setN] = useState(0);
  const step = STEPS[n]!;
  const last = n === STEPS.length - 1;
  const finish = () => {
    patch.mutate({ onboarded: true });
    onDone();
  };
  useEffect(() => (n > 0 ? showBackButton(() => setN(n - 1)) : undefined), [n]);
  return (
    <main className="flex min-h-[var(--tg-viewport-stable-height,100vh)] flex-col px-5 pt-[calc(12px+var(--safe-top))] pb-[calc(16px+var(--safe-bottom))]">
      <div className="flex justify-end">
        <button type="button" className="t-body h-11 px-2 text-text-2" onClick={finish}>
          {t("onb.skip")}
        </button>
      </div>
      <div key={n} className="enter-forward flex flex-1 flex-col">
        <div className={`flex max-h-[46vh] min-h-48 flex-1 items-center justify-center rounded-lg ${step.pad}`}>
          <step.icon size={88} strokeWidth={1} className="text-accent" aria-hidden="true" />
        </div>
        <h1 className="t-display mt-6">{t(step.title)}</h1>
        <p className="t-body mt-3 text-text-2">{t(step.text)}</p>
      </div>
      <div className="mt-6 flex gap-1.5" aria-label={`${n + 1} / ${STEPS.length}`} role="img">
        {STEPS.map((s, i) => (
          <span key={s.title} className={`h-1.5 rounded-full ${i === n ? "w-[18px] bg-accent" : "w-1.5 bg-border"}`} />
        ))}
      </div>
      <BottomBar
        main={{
          text: t(last ? "onb.start" : "onb.next"),
          onClick: () => {
            haptic.select();
            if (last) finish();
            else setN(n + 1);
          },
        }}
      />
    </main>
  );
}
