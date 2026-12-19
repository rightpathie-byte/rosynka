// S-AI: so far only the place of the chat (stage 8). It shows the question it was opened with.
import { Droplet } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { getDirection, miaQuestion, replace } from "../lib/nav";
import { useT } from "../texts";

export function Mia() {
  // Opened from a product or an order, not by its tab: there is a way back.
  const [deeper] = useState(() => getDirection() === "forward");
  const t = useT();
  const q = miaQuestion.use();
  return (
    <Screen tab back={deeper}>
      <header className="mb-5 flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-full rounded-bl-sm bg-accent-soft text-on-accent-soft" aria-hidden="true">
          <Droplet size={20} strokeWidth={1.75} />
        </div>
        <h1 className="t-h3">{t("mia.title")}</h1>
      </header>
      <div className="flex flex-col items-start gap-3">
        {q && <p className="t-body max-w-[80%] self-end rounded-md rounded-br-[4px] bg-accent px-3.5 py-2.5 text-on-accent">{q}</p>}
        <div className="t-body max-w-[85%] rounded-md rounded-bl-[4px] bg-surface px-3.5 py-2.5">
          <p>{t("mia.soon")}</p>
          <p className="mt-1 text-text-2">{t("mia.soon.hint")}</p>
        </div>
        <Button small look="soft" onClick={() => replace("/catalog")}>
          {t("mia.to_catalog")}
        </Button>
      </div>
    </Screen>
  );
}
