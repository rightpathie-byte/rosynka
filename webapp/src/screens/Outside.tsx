// The page opened in a plain browser, not in Telegram (E-16a): what this is and where it works. Asks the server nothing.
import { Send } from "lucide-react";
import { buttonClass } from "../components/Button";
import { Photo } from "../components/Photo";
import { SHOP_NAME } from "../lib/shopName";
import { useT } from "../texts";

const BOT: string = import.meta.env.VITE_BOT_USERNAME;
const DEMO = import.meta.env.VITE_SHOP_MODE === "demo";

export function Outside() {
  const t = useT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-[960px] flex-col justify-center gap-8 px-5 py-8 md:flex-row md:items-center md:gap-14">
      <Photo src={DEMO ? "/media/rosynka/onb_1" : null} width={800} category={{ icon: "droplets", tint: "c2" }} eager iconSize={88} className="h-[44vh] max-h-[420px] w-full rounded-lg md:h-[60vh] md:max-h-[560px] md:flex-1" />
      <div className="flex flex-col md:flex-1">
        <h1 className="t-display">{SHOP_NAME}</h1>
        <p className="t-h3 mt-3">{t("out.text")}</p>
        <a href={`https://t.me/${BOT}`} className={`${buttonClass("primary", false, true)} mt-6 md:max-w-[320px]`}>
          <Send size={20} strokeWidth={1.75} aria-hidden="true" />
          {t("out.open", { bot: BOT })}
        </a>
        {DEMO && <p className="t-small mt-4 text-text-2">{t("out.demo")}</p>}
      </div>
    </main>
  );
}
