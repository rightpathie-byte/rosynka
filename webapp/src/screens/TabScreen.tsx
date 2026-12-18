import { useT, type TextKey } from "../texts";

/** A main tab with nothing on it yet: only its title. Real screens replace it from stage 3. */
export function TabScreen({ title }: { title: TextKey }) {
  const t = useT();
  return (
    <main className="px-5 pt-[calc(16px+var(--safe-top))] pb-[calc(88px+var(--safe-bottom))]">
      <h1 className="t-display">{t(title)}</h1>
    </main>
  );
}
