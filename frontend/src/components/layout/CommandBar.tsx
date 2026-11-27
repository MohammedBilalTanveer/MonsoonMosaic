import {
  AlertTriangle, Box, ClipboardCheck, ClipboardList, FlaskConical, Info, LayoutDashboard, Loader2, Mic, Network, Play,
  PlayCircle, RefreshCw, UserRound, Wifi, WifiOff,
} from "lucide-react";
import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import { useDashboard, useHealth } from "../../hooks/useData";
import { useRunAnalysis } from "../../hooks/useRunAnalysis";
import { relativeTime } from "../../utils/formatters";
import { Logo } from "./Logo";

const HEALTH_POLL_MS = 30000;

export const NAV = [
  { to: "/", label: "Command Centre", icon: LayoutDashboard, end: true },
  { to: "/replay", label: "Event Replay", icon: PlayCircle },
  { to: "/patterns", label: "Pattern Discovery", icon: Network },
  { to: "/network", label: "3D Network", icon: Box },
  { to: "/inspections", label: "Inspections", icon: ClipboardCheck },
  { to: "/report", label: "Voice Report", icon: Mic },
  { to: "/reports", label: "Reports", icon: ClipboardList },
  { to: "/about", label: "About", icon: Info },
];

function BackendStatus({ offline, checking, onRetry }: { offline: boolean; checking: boolean; onRetry: () => void }) {
  if (offline) {
    return (
      <button type="button" onClick={onRetry} className="badge border-alert-500/50 bg-alert-50 text-alert-700 hover:bg-alert-100" title="Retry connection">
        <WifiOff size={12} aria-hidden /> API offline · retry
      </button>
    );
  }
  return (
    <span className="badge border-ok-500/40 bg-ok-50 text-ok-700" title="Backend API reachable">
      {checking ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <span aria-hidden className="dot-live h-1.5 w-1.5 rounded-full bg-ok-500" />}
      <Wifi size={12} aria-hidden className="sr-only" /> API connected
    </span>
  );
}

export function CommandBar() {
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
    <header className="sticky top-0 z-40 border-b border-surface-line bg-surface-alt/85 backdrop-blur-md">
      {offline && (
        <div role="alert" className="flex flex-wrap items-center gap-3 bg-alert-500/90 px-4 py-1.5 text-sm text-white">
          <WifiOff size={16} aria-hidden /> Cannot reach the MonsoonMosaic API. Numbers shown may be out of date.
          <button type="button" className="inline-flex items-center gap-1 rounded border border-white/70 px-2 py-0.5 text-xs font-semibold hover:bg-white/10" onClick={() => { health.refetch(); dash.refetch(); }}>
            <RefreshCw size={12} aria-hidden /> Retry
          </button>
        </div>
      )}
      <div className="mx-auto flex max-w-[110rem] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 lg:px-6">
        <NavLink to="/" className="flex items-center gap-2.5" aria-label="MonsoonMosaic Command Centre">
          <Logo size={30} />
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">MonsoonMosaic</span>
            <span className="block text-[10px] uppercase tracking-[0.16em] text-ink-mute">Drainage intelligence</span>
          </span>
        </NavLink>

        <div className="flex flex-wrap items-center gap-2">
          <span className="badge border-attn-500/50 bg-attn-50 text-attn-700" title="All reports, network values and assignments in this demo are synthetic">
            <FlaskConical size={12} aria-hidden /> SIMULATION · synthetic data
          </span>
          <BackendStatus offline={offline} checking={health.loading && !health.data} onRetry={() => { health.refetch(); dash.refetch(); }} />
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-ink-soft">
          <span aria-live="polite" className="hidden sm:inline">
            Analysis <strong className="font-semibold text-ink">{relativeTime(last)}</strong>
            {dash.data?.analysis_stale && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-attn-500/40 bg-attn-50 px-2 py-0.5 font-medium text-attn-700">
                <AlertTriangle size={11} aria-hidden /> new reports since
              </span>
            )}
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => void run()} disabled={running || offline}>
            {running ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />} Run analysis
          </button>
          <span className="hidden items-center gap-2 border-l border-surface-line pl-3 md:flex" title="No login: this is a public demonstration desk">
            <span className="grid h-7 w-7 place-items-center rounded-full border border-surface-line bg-surface-raised"><UserRound size={14} aria-hidden /></span>
            <span className="leading-tight">
              <span className="block font-medium text-ink">Demo operator</span>
              <span className="block text-[10px] text-ink-mute">No login · public demo</span>
            </span>
          </span>
        </div>
      </div>

      <nav aria-label="Main" className="mx-auto flex max-w-[110rem] gap-1 overflow-x-auto px-3 pb-2 scroll-thin lg:px-5">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) =>
              `flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                isActive ? "bg-water-50 text-water-700 shadow-[inset_0_0_0_1px_rgb(56_189_248/0.35)]" : "text-ink-soft hover:bg-surface-raised hover:text-ink"
              }`}>
            <Icon size={15} aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
