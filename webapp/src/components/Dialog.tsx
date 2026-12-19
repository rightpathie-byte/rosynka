// Draws the question of lib/dialog.ts.
import { useRef } from "react";
import { dialogStore, type DialogState } from "../lib/dialog";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";

export function Dialog() {
  const state = dialogStore.use();
  // While the sheet goes down its words stay on it.
  const last = useRef<DialogState | null>(null);
  if (state) last.current = state;
  const d = state ?? last.current;
  return (
    <BottomSheet
      open={state !== null}
      onClose={() => state?.answer(null)}
      title={d?.title}
      footer={
        d && (
          <div className="flex flex-col gap-2">
            <Button block look={d.danger ? "danger" : "primary"} onClick={() => state?.answer("ok")}>
              {d.ok}
            </Button>
            {d.other && (
              <Button block look="plain" onClick={() => state?.answer("other")}>
                {d.other}
              </Button>
            )}
          </div>
        )
      }
    >
      {d?.lines?.map((l) => (
        <p key={l} className="t-body mb-1 text-text-2">
          {l}
        </p>
      ))}
    </BottomSheet>
  );
}
