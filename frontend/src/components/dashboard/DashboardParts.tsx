import { ArrowRight, Lightbulb } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Category, Report, TopCandidate } from "../../types/api";
import { CATEGORY_LABELS, formatDateTime, relativeTime } from "../../utils/formatters";
import { CategoryBadge, EvidenceBadge, FieldVerificationNote, PriorityBadge, SeverityBadge, StatusBadge } from "../common/Badges";
import { EmptyState } from "../common/States";

export function KpiCard({ label, value, hint, icon, to, onClick }: { label: string; value: number; hint: string; icon: ReactNode; to: string; onClick?: () => void }) {
  return (
    <Link to={to} onClick={onClick} className="card group flex items-start gap-3 p-4 transition-colors hover:border-water-500">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-water-50 text-water-700">{icon}</span>
      <span className="min-w-0">
        <span className="block text-3xl font-semibold tabular-nums leading-none">{value}</span>
        <span className="mt-1 block text-sm font-medium">{label}</span>
        <span className="block text-xs text-ink-mute">{hint}</span>
      </span>
      <ArrowRight size={16} aria-hidden className="ml-auto mt-1 text-ink-mute group-hover:text-water-600" />
    </Link>
  );
}

export function RecentReports({ reports, selectedId, onSelect }: { reports: Report[]; selectedId?: string; onSelect: (id: string) => void }) {
  if (reports.length === 0) return <EmptyState title="No reports match these filters" hint="Clear a filter or submit a new report." />;
  return (
    <ul className="divide-y divide-surface-line" aria-label="Recent incidents">
      {reports.map((r) => (
        <li key={r.id}>
          <button type="button" onClick={() => onSelect(r.id)} aria-pressed={selectedId === r.id}
            className={`flex w-full flex-col gap-1 px-1 py-2.5 text-left hover:bg-water-50/60 ${selectedId === r.id ? "bg-water-50" : ""}`}>
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold">{r.id}</span>
              <CategoryBadge category={r.category} />
              <SeverityBadge severity={r.severity} />
              <StatusBadge status={r.status} />
              <span className="ml-auto text-[11px] text-ink-mute" title={formatDateTime(r.created_at)}>{relativeTime(r.created_at)}</span>
            </span>
            <span className="line-clamp-2 text-sm text-ink-soft" lang={r.language}>{r.raw_transcript}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PatternInsight({ insight, top }: { insight: string | null; top?: TopCandidate }) {
  return (
    <section aria-labelledby="insight-h" className="card-pad space-y-3">
      <h2 id="insight-h" className="flex items-center gap-2"><Lightbulb size={18} aria-hidden className="text-attn-500" /> What the system noticed</h2>
      {insight ? (
        <>
          <p className="text-sm leading-relaxed text-ink-soft">{insight}</p>
          {top && (
            <div className="flex flex-wrap gap-1"><EvidenceBadge level={top.evidence_level} score={top.evidence_score} /><PriorityBadge label={top.priority_label} /></div>
          )}
          <Link to="/patterns" className="inline-flex items-center gap-1 text-sm font-semibold text-water-700 hover:underline">See the evidence <ArrowRight size={14} aria-hidden /></Link>
        </>
      ) : (
        <p className="text-sm text-ink-soft">No shared pattern found yet. Run the analysis after more reports arrive.</p>
      )}
      <FieldVerificationNote />
    </section>
  );
}

export function TopCandidates({ items, onSelect, selectedId }: { items: TopCandidate[]; onSelect: (clusterId: string) => void; selectedId?: string }) {
  return (
    <section aria-labelledby="top-h" className="card-pad space-y-2">
      <h2 id="top-h">Highest-ranked candidate inspection points</h2>
      {items.length === 0 ? (
        <p className="text-sm text-ink-soft">No candidate inspection points in the latest analysis.</p>
      ) : (
        <ol className="space-y-2">
          {items.map((c, i) => (
            <li key={c.cluster_id}>
              <button type="button" onClick={() => onSelect(c.cluster_id)} aria-pressed={selectedId === c.cluster_id}
                className={`w-full rounded-lg border p-2.5 text-left hover:border-water-500 ${selectedId === c.cluster_id ? "border-water-600 bg-water-50" : "border-surface-line"}`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-water-900 text-[11px] font-semibold text-white">{i + 1}</span>
                  <span className="text-sm font-semibold">{c.candidate_edge_id ? `Segment ${c.candidate_edge_id}` : `Node ${c.candidate_node_id}`}</span>
                  <span className="font-mono text-xs text-ink-mute">{c.cluster_id}</span>
                  <StatusBadge status={c.verification_status} finding />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1">
                  <EvidenceBadge level={c.evidence_level} score={c.evidence_score} /><PriorityBadge label={c.priority_label} />
                  <span className="text-xs text-ink-mute">{c.report_count} reports · {c.area_label}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function CategoryChart({ reports }: { reports: Report[] }) {
  const counts = new Map<Category, number>();
  reports.forEach((r) => counts.set(r.category, (counts.get(r.category) ?? 0) + 1));
  const rows = (Object.keys(CATEGORY_LABELS) as Category[]).map((c) => ({ c, n: counts.get(c) ?? 0 }));
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section aria-labelledby="cat-h" className="card-pad space-y-3">
      <h2 id="cat-h">Reports by category</h2>
      <ul className="space-y-2">
        {rows.map(({ c, n }) => (
          <li key={c} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-2 text-xs">
            <span>{CATEGORY_LABELS[c]}</span>
            <span className="h-3 overflow-hidden rounded-full bg-surface-alt" aria-hidden><span className="block h-full rounded-full bg-water-500" style={{ width: `${(n / max) * 100}%` }} /></span>
            <span className="text-right font-semibold tabular-nums">{n}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DailyChart({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <section aria-labelledby="day-h" className="card-pad space-y-3">
      <h2 id="day-h">Reports per day (last 7 days)</h2>
      <svg viewBox="0 0 280 110" role="img" aria-label={days.map((d) => `${d.date}: ${d.count}`).join(", ")} className="w-full">
        {days.map((d, i) => {
          const h = (d.count / max) * 70;
          return (
            <g key={d.date}>
              <rect x={i * 40 + 6} y={80 - h} width={28} height={h} rx={3} fill="#0e8fc4" />
              <text x={i * 40 + 20} y={76 - h} textAnchor="middle" fontSize="10" fill="#0f1f2e">{d.count}</text>
              <text x={i * 40 + 20} y={96} textAnchor="middle" fontSize="9" fill="#64788c">{d.date.slice(5)}</text>
            </g>
          );
        })}
        <line x1="0" x2="280" y1="80" y2="80" stroke="#d9e2ea" />
      </svg>
    </section>
  );
}
