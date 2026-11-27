import { AlertTriangle, Loader2, Play, WifiOff } from "lucide-react";
import { useEffect } from "react";
import { useDashboard, useHealth } from "../../hooks/useData";
import { useRunAnalysis } from "../../hooks/useRunAnalysis";
import { relativeTime } from "../../utils/formatters";
import { SimulatedTag } from "../common/Badges";

const HEALTH_POLL_MS = 30000;

export function TopBar() {
  const dash = useDashboard();
  const health = useHealth();
  const { run, running } = useRunAnalysis();

  useEffect(() => {
    const id = setInterval(health.refetch, HEALTH_POLL_MS);
    return () => clearInterval(id);
  }, [health.refetch]);

  const offline = Boolean(health.error?.offline);
  const last = dash.data?.latest_analysis_at;

  return (
    <>
      {offline && (
        <div role="alert" className="flex flex-wrap items-center gap-3 bg-alert-500 px-4 py-2 text-sm text-white">
          <WifiOff size={16} aria-hidden /> Cannot reach the MonsoonMosaic API. Numbers shown may be out of date.
          <button type="button" className="rounded border border-white/70 px-2 py-0.5 text-xs font-semibold hover:bg-white/10" onClick={() => { health.refetch(); dash.refetch(); }}>Retry</button>
        </div>
      )}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-surface-line bg-white px-4 py-2.5">
        <div className="min-w-0">
          <p className="kicker">Demo area</p>
          <p className="truncate text-sm font-semibold">Demo Ward — Synthetic Drainage Network</p>
        </div>
        <SimulatedTag />
        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-ink-soft">
          <span aria-live="polite">
            Last analysis: <strong className="text-ink">{relativeTime(last)}</strong>
            {dash.data?.analysis_stale && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-attn-500/40 bg-attn-50 px-2 py-0.5 font-medium text-attn-700"><AlertTriangle size={11} aria-hidden /> New data since last run</span>
            )}
          </span>
          <button type="button" className="btn-primary btn-sm" onClick={() => void run()} disabled={running || offline}>
            {running ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />} Run analysis
          </button>
        </div>
      </header>
    </>
  );
}
