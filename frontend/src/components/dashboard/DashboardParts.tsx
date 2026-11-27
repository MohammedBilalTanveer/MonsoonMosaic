import { ArrowRight, Box, Brain, ClipboardCheck, Clock3, Gavel, Inbox, Radar, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { ClusterActivity, DashboardSummary, DecisionActivity, Finding, Report } from "../../types/api";
import { FINDING_STATUS_LABELS, TASK_STATUS_LABELS, findingTitle, formatDateTime, relativeTime } from "../../utils/formatters";
import { CategoryBadge, EvidenceBadge, PriorityBadge, SeverityBadge, StatusBadge } from "../common/Badges";
import { EmptyState } from "../common/States";

export function MetricTile({ label, value, sub, icon, to, tone = "default", onClick }: {
  label: string; value: number | string; sub?: string; icon: ReactNode; to: string; tone?: "default" | "attn" | "alert" | "ok"; onClick?: () => void;
}) {
  const toneCls = tone === "alert" ? "text-alert-700" : tone === "attn" ? "text-attn-700" : tone === "ok" ? "text-ok-700" : "text-water-700";
  return (
    <Link to={to} onClick={onClick} className="card group flex min-w-0 items-start gap-3 px-3.5 py-3 transition-colors hover:border-water-500/50">
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-surface-line bg-surface-raised ${toneCls}`}>{icon}</span>
      <span className="min-w-0">
        <span className="metric block">{value}</span>
        <span className="mt-1 block text-xs font-medium leading-snug text-ink">{label}</span>
        {sub && <span className="block text-[11px] leading-snug text-ink-mute">{sub}</span>}
      </span>
      <ArrowRight size={14} aria-hidden className="ml-auto mt-1 shrink-0 text-ink-mute opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}

/** Evidence as a bar with its score; always labelled as a heuristic, never a probability. */
export function EvidenceMeter({ score, level }: { score: number; level: string }) {
  const color = level === "high" ? "bg-ok-500" : level === "medium" ? "bg-attn-500" : "bg-ink-mute";
  return (
    <div title="Heuristic evidence score (0-100). A ranking aid, not a probability.">
      <div className="flex items-baseline justify-between text-[11px] text-ink-mute">
        <span>Evidence (heuristic)</span>
        <span className="font-semibold tabular-nums text-ink">{score}<span className="text-ink-mute">/100</span></span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-raised" role="img" aria-label={`Evidence score ${score} of 100, ${level}`}>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

export function IntelligencePanel({ findings, generatedAt, stale, selectedId, onSelect }: {
  findings: Finding[]; generatedAt: string | null; stale: boolean; selectedId?: string; onSelect: (id: string) => void;
}) {
  const ranked = [...findings].sort((a, b) => b.priority.score - a.priority.score);
  return (
    <section aria-labelledby="intel-h" className="card flex min-h-0 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-surface-line px-4 py-3">
        <h2 id="intel-h" className="panel-title"><Brain size={14} aria-hidden className="text-water-500" /> Intelligence · emerging patterns</h2>
        <span className="flex items-center gap-1 text-[11px] text-ink-mute" title={formatDateTime(generatedAt)}>
          <Clock3 size={12} aria-hidden /> {relativeTime(generatedAt)}{stale && <span className="text-attn-700"> · stale</span>}
        </span>
      </header>
      {ranked.length === 0 ? (
        <p className="p-4 text-sm text-ink-soft">No connected pattern in the latest analysis. Individual reports remain listed in Pattern Discovery.</p>
      ) : (
        <ol className="scroll-thin max-h-[23rem] space-y-2 overflow-y-auto p-3">
          {ranked.map((f) => {
            const active = f.cluster_id === selectedId;
            return (
              <li key={f.cluster_id}>
                <button type="button" onClick={() => onSelect(f.cluster_id)} aria-pressed={active}
                  className={`w-full space-y-2.5 rounded-lg border p-3 text-left transition-colors ${active ? "border-water-500/70 bg-water-50/60" : "border-surface-line bg-surface-raised/40 hover:border-water-500/40"}`}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`grid h-6 w-6 place-items-center rounded-md border text-[11px] font-bold ${f.candidate_edge_id ? "border-alert-500/50 bg-alert-50 text-alert-700" : "border-surface-line text-ink-soft"}`} aria-hidden>!</span>
                    <span className="text-sm font-semibold">{findingTitle(f)}</span>
                    <span className="chip">{f.cluster_id}</span>
                    <span className="ml-auto"><PriorityBadge label={f.priority.label} /></span>
                  </span>
                  <span className="block text-xs text-ink-soft">{f.area_label} · <strong className="text-ink">{f.report_ids.length}</strong> supporting reports</span>
                  <EvidenceMeter score={f.evidence_score} level={f.evidence_level} />
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-mute">
                    <StatusBadge status={f.verification_status} finding />
                    <span>Priority {f.priority.score}/100</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

type ActivityTab = "reports" | "clusters" | "verify" | "decisions";

function ClusterRow({ c, onSelect }: { c: ClusterActivity; onSelect: (id: string) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onSelect(c.cluster_id)} className="flex w-full flex-col gap-1 px-1 py-2 text-left hover:bg-surface-raised/50">
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <span className="chip">{c.cluster_id}</span>
          <span className="font-semibold">{findingTitle(c)}</span>
          <StatusBadge status={c.verification_status} finding />
          <span className="ml-auto text-[11px] text-ink-mute">{relativeTime(c.end_time)}</span>
        </span>
        <span className="text-[11px] text-ink-soft">{c.report_count} reports · {c.area_label} · evidence {c.evidence_score} · {c.priority_label}</span>
      </button>
    </li>
  );
}

function DecisionRow({ d }: { d: DecisionActivity }) {
  const Icon = d.kind === "inspection" ? ClipboardCheck : Gavel;
  const status = d.kind === "inspection" ? TASK_STATUS_LABELS[d.status] ?? d.status : FINDING_STATUS_LABELS[d.status as keyof typeof FINDING_STATUS_LABELS] ?? d.status;
  return (
    <li className="flex items-start gap-2 px-1 py-2 text-xs">
      <Icon size={14} aria-hidden className="mt-0.5 shrink-0 text-water-500" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <strong>{d.kind === "inspection" ? `Task ${d.task_id}` : "Review"}</strong>
          <span className="text-ink-soft">{status}</span>
          {d.cluster_id && <span className="chip">{d.cluster_id}</span>}
          <span className="ml-auto text-[11px] text-ink-mute">{relativeTime(d.updated_at)}</span>
        </span>
        {d.note && <span className="mt-0.5 block truncate text-[11px] text-ink-mute">{d.note}</span>}
      </span>
    </li>
  );
}

export function ActivityPanel({ summary, selectedReportId, onSelectReport, onSelectCluster }: {
  summary: DashboardSummary; selectedReportId?: string; onSelectReport: (id: string) => void; onSelectCluster: (id: string) => void;
}) {
  const [tab, setTab] = useState<ActivityTab>("reports");
  const a = summary.activity;
  const tabs: { id: ActivityTab; label: string; count: number; icon: ReactNode }[] = [
    { id: "reports", label: "New reports", count: summary.recent_reports.length, icon: <Inbox size={13} aria-hidden /> },
    { id: "clusters", label: "Clusters", count: a.recent_clusters.length, icon: <Radar size={13} aria-hidden /> },
    { id: "verify", label: "Awaiting verification", count: a.awaiting_verification.length, icon: <Search size={13} aria-hidden /> },
    { id: "decisions", label: "Decisions", count: a.latest_decisions.length, icon: <Gavel size={13} aria-hidden /> },
  ];
  return (
    <section aria-labelledby="act-h" className="card flex min-h-0 flex-col">
      <header className="border-b border-surface-line px-4 pt-3">
        <h2 id="act-h" className="panel-title">Activity</h2>
        <div role="tablist" aria-label="Activity" className="-mb-px mt-2 flex gap-1 overflow-x-auto scroll-thin">
          {tabs.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 pb-2 text-xs font-medium ${tab === t.id ? "border-water-500 text-ink" : "border-transparent text-ink-mute hover:text-ink"}`}>
              {t.icon}{t.label}<span className="rounded bg-surface-raised px-1 tabular-nums text-[10px] text-ink-soft">{t.count}</span>
            </button>
          ))}
        </div>
      </header>
      <div role="tabpanel" className="scroll-thin max-h-[17rem] overflow-y-auto px-3 py-1">
        {tab === "reports" && <RecentReports reports={summary.recent_reports} selectedId={selectedReportId} onSelect={onSelectReport} />}
        {tab === "clusters" && (a.recent_clusters.length ? <ul className="divide-y divide-surface-line">{a.recent_clusters.map((c) => <ClusterRow key={c.cluster_id} c={c} onSelect={onSelectCluster} />)}</ul> : <p className="py-3 text-xs text-ink-soft">No clusters in the latest analysis.</p>)}
        {tab === "verify" && (a.awaiting_verification.length ? <ul className="divide-y divide-surface-line">{a.awaiting_verification.map((c) => <ClusterRow key={c.cluster_id} c={c} onSelect={onSelectCluster} />)}</ul> : <p className="py-3 text-xs text-ink-soft">Nothing is waiting for verification.</p>)}
        {tab === "decisions" && (a.latest_decisions.length ? <ul className="divide-y divide-surface-line">{a.latest_decisions.map((d, i) => <DecisionRow key={`${d.kind}-${d.task_id ?? d.signature}-${i}`} d={d} />)}</ul> : <p className="py-3 text-xs text-ink-soft">No review or inspection decisions yet. Decisions recorded in Pattern Discovery and Inspections appear here.</p>)}
      </div>
    </section>
  );
}

export function RecentReports({ reports, selectedId, onSelect }: { reports: Report[]; selectedId?: string; onSelect: (id: string) => void }) {
  if (reports.length === 0) return <EmptyState title="No reports yet" hint="Submit a voice report to start." />;
  return (
    <ul className="divide-y divide-surface-line" aria-label="Recent incidents">
      {reports.map((r) => (
        <li key={r.id}>
          <button type="button" onClick={() => onSelect(r.id)} aria-pressed={selectedId === r.id}
            className={`flex w-full flex-col gap-1 px-1 py-2 text-left hover:bg-surface-raised/50 ${selectedId === r.id ? "bg-water-50/50" : ""}`}>
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="chip">{r.id}</span>
              <CategoryBadge category={r.category} />
              <SeverityBadge severity={r.severity} />
              <span className="ml-auto text-[11px] text-ink-mute" title={formatDateTime(r.created_at)}>{relativeTime(r.created_at)}</span>
            </span>
            <span className="line-clamp-2 text-xs text-ink-soft" lang={r.language}>{r.raw_transcript}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SelectedFindingBar({ finding, onInvestigate, on3D, onInspect, inspecting }: {
  finding: Finding; onInvestigate: () => void; on3D: () => void; onInspect: () => void; inspecting: boolean;
}) {
  return (
    <div className="card fade-up flex flex-wrap items-center gap-3 px-4 py-3" role="region" aria-label={`Selected finding ${finding.cluster_id}`}>
      <span className="chip">{finding.cluster_id}</span>
      <span className="text-sm font-semibold">{findingTitle(finding)}</span>
      <EvidenceBadge level={finding.evidence_level} score={finding.evidence_score} />
      <PriorityBadge label={finding.priority.label} />
      <StatusBadge status={finding.verification_status} finding />
      <span className="text-xs text-ink-soft">{finding.report_ids.length} reports · upstream {finding.upstream_catchment_node_ids.length} nodes · downstream {finding.downstream_node_ids.length} nodes</span>
      <span className="ml-auto flex flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={onInvestigate}><Search size={13} aria-hidden /> Investigate</button>
        <button type="button" className="btn-secondary btn-sm" onClick={on3D} disabled={!finding.candidate_edge_id && !finding.candidate_node_id}><Box size={13} aria-hidden /> View in 3D</button>
        <button type="button" className="btn-primary btn-sm" onClick={onInspect} disabled={inspecting}><ClipboardCheck size={13} aria-hidden /> Create inspection</button>
      </span>
    </div>
  );
}
