import { Box, ClipboardList, Droplets, Info, LayoutDashboard, Mic, Network } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useHealth } from "../../hooks/useData";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/report", label: "Report an issue", icon: Mic },
  { to: "/reports", label: "Incident reports", icon: ClipboardList },
  { to: "/patterns", label: "Pattern discovery", icon: Network },
  { to: "/network", label: "Drainage network", icon: Box },
  { to: "/about", label: "Settings / About", icon: Info },
];

export function Sidebar() {
  const health = useHealth();
  return (
    <aside className="flex shrink-0 flex-col gap-4 border-b border-surface-line bg-water-900 p-3 text-white lg:w-60 lg:border-b-0 lg:border-r lg:p-4">
      <div className="flex items-center gap-2 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-water-500/30"><Droplets size={20} aria-hidden className="text-sky-300" /></span>
        <div>
          <p className="text-base font-semibold leading-tight">MonsoonMosaic</p>
          <p className="text-[11px] leading-tight text-sky-200">Every voice reveals a hidden signal</p>
        </div>
      </div>
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-white text-water-900" : "text-sky-100 hover:bg-white/10"}`}>
            <Icon size={16} aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto hidden space-y-1 rounded-lg bg-white/10 p-3 text-[11px] text-sky-100 lg:block">
        <p className="font-semibold text-white">Prototype notes</p>
        <p>Demo data is simulated. Findings are unverified hypotheses.</p>
        <p>{health.data ? health.data.optional_ai_message : "Checking optional integrations..."}</p>
      </div>
    </aside>
  );
}
