import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { CommandBar } from "./CommandBar";

function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.kind === "success" ? CheckCircle2 : t.kind === "error" ? XCircle : Info;
        const tone = t.kind === "success" ? "border-ok-500/50 text-ok-700" : t.kind === "error" ? "border-alert-500/50 text-alert-700" : "border-water-500/50 text-water-700";
        return (
          <div key={t.id} role={t.kind === "error" ? "alert" : "status"} className={`pointer-events-auto drawer-enter flex items-start gap-2 rounded-lg border bg-surface-raised p-3 text-sm shadow-panel ${tone}`}>
            <Icon size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span className="flex-1 text-ink">{t.message}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)}><X size={14} aria-hidden /></button>
          </div>
        );
      })}
    </div>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);

  // Move focus to the page content on navigation so keyboard and screen-reader users land on it.
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex min-h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface-raised focus:px-3 focus:py-2">Skip to main content</a>
      <CommandBar />
      <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-[110rem] flex-1 space-y-4 p-4 lg:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-surface-line px-4 py-2 text-center text-[11px] text-ink-mute">
        Prototype with SIMULATED demo data. Not an emergency channel and not a flood forecast. Findings are unverified hypotheses and need a field inspection.
      </footer>
      <ToastHost />
    </div>
  );
}
