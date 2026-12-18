// Last line of defence: a render error shows ERR-GENERIC with a button, never an empty screen.
import { Component, type ReactNode } from "react";
import { t } from "../texts";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
        <p className="t-body">{t("err.generic")}</p>
        <button
          type="button"
          className="t-button h-12 rounded-lg bg-accent px-6 text-on-accent"
          onClick={() => {
            location.hash = "#/";
            location.reload();
          }}
        >
          {t("err.retry")}
        </button>
      </main>
    );
  }
}
