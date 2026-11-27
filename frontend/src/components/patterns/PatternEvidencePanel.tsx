import { Box, Check, ClipboardCheck, Loader2, Map as MapIcon, Route } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { invalidateAll } from "../../hooks/useQuery";
import { analysisApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { Finding, FindingStatus, InspectionTask, Network, Report } from "../../types/api";
import {
  CATEGORY_LABELS, FINDING_STATUS_LABELS, SYMPTOM_LABELS, TASK_STATUS_LABELS, formatDateTime, formatTimeRange, hoursBetween, label,
} from "../../utils/formatters";
import { PALETTE, routeToEdge } from "../../utils/networkPaths";
import { CategoryBadge, EvidenceBadge, FieldVerificationNote, PriorityBadge, SeverityBadge, StatusBadge } from "../common/Badges";
import { EvidenceBreakdown } from "./EvidenceBreakdown";

interface Props {
  finding: Finding;
  reports: Report[];
  network: Network;
  onOpenReport: (id: string) => void;
  onShowOnMap?: (reportId: string) => void;
  onShowIn3D?: (reportId: string) => void;
  task?: InspectionTask;
  onCreateTask?: () => void;
  creatingTask?: boolean;
}

function Section({ id, title, kicker, children }: { id: string; title: string; kicker?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 space-y-2.5 border-t border-surface-line pt-4 first:border-0 first:pt-0">
      {kicker && <p className="kicker">{kicker}</p>}
      <h3 id={`${id}-h`} className="text-[15px]">{title}</h3>
      {children}
    </section>
  );
}

/** Report submission times placed on one axis, so the time relationship is visible at a glance. */
function TimeStrip({ finding, byId }: { finding: Finding; byId: Map<string, Report> }) {
  const span = Math.max(hoursBetween(finding.start_time, finding.end_time), 0.01);
  return (
    <div className="space-y-1">
      <div className="relative h-10 rounded-lg border border-surface-line bg-surface-deep" role="img"
        aria-label={`Reports submitted over ${span.toFixed(1)} hours`}>
        <div className="absolute inset-x-3 top-1/2 h-px bg-surface-line" />
        {finding.report_ids.map((id) => {
          const r = byId.get(id);
          if (!r) return null;
          const x = (hoursBetween(finding.start_time, r.created_at) / span) * 100;
          return (
            <span key={id} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `calc(0.75rem + ${x} * (100% - 1.5rem) / 100)` }} title={`${id} · ${formatDateTime(r.created_at)}`}>
              <span className="block h-3 w-3 rounded-full border-2 border-surface-deep" style={{ background: PALETTE.cluster }} />
              <span className="absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap font-mono text-[9px] text-ink-mute">{id}</span>
            </span>
          );
        })}
      </div>
      <div className="flex justify-between text-[10px] text-ink-mute"><span>{formatDateTime(finding.start_time)}</span><span>{span.toFixed(1)} h window</span><span>{formatDateTime(finding.end_time)}</span></div>
    </div>
  );
}

export function PatternEvidencePanel({ finding, reports, network, onOpenReport, onShowOnMap, onShowIn3D, task, onCreateTask, creatingTask }: Props) {
  const { notify, select } = useApp();
  const [status, setStatus] = useState<FindingStatus>(finding.verification_status);
  const [note, setNote] = useState(finding.review_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(finding.verification_status);
    setNote(finding.review_note ?? "");
    setError(null);
  }, [finding.cluster_id, finding.verification_status, finding.review_note]);

  const byId = new Map(reports.map((r) => [r.id, r]));
  const nodeLabel = new Map(network.nodes.map((n) => [n.id, n.label]));
  const edge = network.edges.find((e) => e.id === finding.candidate_edge_id);
  const matchOf = new Map(finding.report_matches.map((m) => [m.report_id, m]));
  const nodeList = (ids: string[]) => ids.map((id) => `${id} ${nodeLabel.get(id) ?? ""}`.trim()).join(", ") || "-";
  const symptomCols = Array.from(new Set(finding.report_ids.flatMap((id) => byId.get(id)?.symptoms ?? []))).sort(
    (a, b) => Number(finding.common_symptoms.includes(b)) - Number(finding.common_symptoms.includes(a)),
  );

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await analysisApi.review(finding.cluster_id, status, note.trim() || null);
      invalidateAll();
      notify(`${finding.cluster_id} marked ${FINDING_STATUS_LABELS[status]}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save the review.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article aria-label={`Finding ${finding.cluster_id}`} className="card space-y-5 p-4 lg:p-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono text-lg">{finding.cluster_id}</h2>
          <EvidenceBadge level={finding.evidence_level} score={finding.evidence_score} />
          <PriorityBadge label={finding.priority.label} />
          <StatusBadge status={finding.verification_status} finding />
        </div>
        <p className="text-sm text-ink-soft">{finding.area_label} · {finding.report_ids.length} linked reports · {formatTimeRange(finding.start_time, finding.end_time)}</p>
        <section aria-label="Why this pattern was surfaced" className="rounded-lg border border-water-500/30 bg-water-50/60 p-3 text-sm leading-relaxed">
          <p className="kicker mb-1 text-water-700">Why it was surfaced</p>
          {finding.explanation}
        </section>
      </header>

      <Section id="inv-reports" kicker="Step 1" title={`Supporting reports (${finding.report_ids.length})`}>
        <div className="overflow-x-auto rounded-lg border border-surface-line">
          <table className="w-full min-w-[44rem] text-left text-xs">
            <caption className="sr-only">Reports supporting {finding.cluster_id}</caption>
            <thead className="bg-surface-raised text-[10px] uppercase tracking-wider text-ink-mute">
              <tr>{["Report", "Location", "Network node", "Time", "Category", "Severity", "Open"].map((h) => <th key={h} scope="col" className="px-2 py-1.5 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {finding.report_ids.map((id) => {
                const r = byId.get(id);
                const m = matchOf.get(id);
                return (
                  <tr key={id} className="border-t border-surface-line align-top">
                    <td className="px-2 py-1.5"><button type="button" className="font-mono font-semibold text-water-700 hover:underline" onClick={() => onOpenReport(id)}>{id}</button></td>
                    <td className="px-2 py-1.5">{r?.location_label || "-"}{r?.x !== null && r?.x !== undefined && <span className="block text-[10px] text-ink-mute">map {Math.round(r.x)}, {Math.round(r.y ?? 0)}</span>}</td>
                    <td className="px-2 py-1.5">{m?.node_id ? `${m.node_id} (${m.snap_distance_m} m)` : m?.status.replace(/_/g, " ")}</td>
                    <td className="px-2 py-1.5 text-ink-soft">{r ? <>+{hoursBetween(finding.start_time, r.created_at).toFixed(1)} h<span className="block text-[10px] text-ink-mute">{formatDateTime(r.created_at)}</span></> : "-"}</td>
                    <td className="px-2 py-1.5">{r ? <CategoryBadge category={r.category} /> : "-"}</td>
                    <td className="px-2 py-1.5">{r ? <SeverityBadge severity={r.severity} /> : "-"}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex gap-1">
                        {onShowOnMap && <button type="button" className="btn-secondary btn-sm" onClick={() => onShowOnMap(id)} aria-label={`Show ${id} on the map`}><MapIcon size={12} aria-hidden /></button>}
                        {onShowIn3D && <button type="button" className="btn-secondary btn-sm" onClick={() => onShowIn3D(id)} aria-label={`Show ${id} in 3D`}><Box size={12} aria-hidden /></button>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="inv-cluster" kicker="Step 2" title="Why these reports form one cluster">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink">Timestamp relationship</p>
            <TimeStrip finding={finding} byId={byId} />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink">Category and symptom similarity</p>
            <div className="overflow-x-auto rounded-lg border border-surface-line">
              <table className="w-full text-center text-[11px]">
                <caption className="sr-only">Symptoms mentioned by each report</caption>
                <thead className="bg-surface-raised text-ink-mute">
                  <tr><th scope="col" className="px-1.5 py-1 text-left">Report</th><th scope="col" className="px-1.5 py-1 text-left">Category</th>{symptomCols.map((s) => <th key={s} scope="col" className={`px-1 py-1 font-medium ${finding.common_symptoms.includes(s) ? "text-attn-700" : ""}`}>{label(SYMPTOM_LABELS, s)}</th>)}</tr>
                </thead>
                <tbody>
                  {finding.report_ids.map((id) => {
                    const r = byId.get(id);
                    return (
                      <tr key={id} className="border-t border-surface-line">
                        <th scope="row" className="px-1.5 py-1 text-left font-mono font-medium">{id}</th>
                        <td className="px-1.5 py-1 text-left text-ink-soft">{r ? CATEGORY_LABELS[r.category] : "-"}</td>
                        {symptomCols.map((s) => (
                          <td key={s} className="px-1 py-1">{r?.symptoms.includes(s) ? <Check size={12} className="mx-auto text-ok-500" aria-label="yes" /> : <span className="text-ink-mute" aria-label="no">·</span>}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-ink-mute">Highlighted columns are shared by at least half of the reports.</p>
          </div>
        </div>
        <details className="text-xs text-ink-soft">
          <summary className="cursor-pointer font-semibold text-ink">Linked pairs ({finding.links.length}): distance, time gap and compatibility</summary>
          <ul className="mt-1.5 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
            {finding.links.map((l) => (
              <li key={`${l.report_a}-${l.report_b}`}><span className="font-mono">{l.report_a} ↔ {l.report_b}</span>: {l.distance_m} m, {l.time_gap_hours} h, {l.compatibility}</li>
            ))}
          </ul>
        </details>
      </Section>

      <Section id="inv-candidate" kicker="Step 3" title="Candidate restriction and evidence">
        {finding.candidate_edge_id ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-alert-500/40 bg-alert-50/50 p-3 text-sm">
            <Route size={18} aria-hidden className="text-alert-500" />
            <div className="flex-1">
              <p className="font-semibold">Pipe {finding.candidate_edge_id} <span className="font-normal text-ink-soft">({edge?.from_node_id} to {edge?.to_node_id}, suspected restriction, unverified)</span></p>
              {edge && <p className="text-xs text-ink-soft">Synthetic capacity {edge.capacity_lps} L/s, sample flow {edge.sample_flow_lps} L/s ({Math.round(edge.utilisation * 100)}%), condition {edge.condition.replace("_", " ")}</p>}
            </div>
            <Link className="btn-primary btn-sm" to="/network" onClick={() => select({ clusterId: finding.cluster_id, edgeId: finding.candidate_edge_id!, nodeId: undefined, reportId: undefined }, true)}>
              <Box size={14} aria-hidden /> View {finding.candidate_edge_id} in 3D
            </Link>
          </div>
        ) : finding.candidate_node_id ? (
          <p className="rounded-lg border border-surface-line p-3 text-sm">Node <strong>{finding.candidate_node_id}</strong> {nodeLabel.get(finding.candidate_node_id)} (several reports co-located there). {finding.no_bottleneck_reason}</p>
        ) : (
          <p className="rounded-lg border border-surface-line bg-surface-raised p-3 text-sm"><strong>No shared network bottleneck identified.</strong> {finding.no_bottleneck_reason}</p>
        )}
        {finding.candidates.length > 1 && <p className="text-xs text-ink-mute">Also considered: {finding.candidates.slice(1).map((c) => `${c.id} (score ${c.evidence_score}, ${c.mean_hops} hops)`).join(", ")}.</p>}
        <EvidenceBreakdown finding={finding} />
      </Section>

      <Section id="inv-network" kicker="Step 4" title="Shared network relationship">
        {finding.candidate_edge_id && finding.supporting_node_ids.length > 0 && (
          <ul className="space-y-1 text-xs">
            {finding.supporting_node_ids.map((n) => {
              const route = routeToEdge(network, n, finding.candidate_edge_id!);
              return (
                <li key={n} className="flex flex-wrap items-center gap-1">
                  {route ? route.map((part, i) => (
                    <span key={i} className="flex items-center gap-1">
                      <span className={`chip ${part === finding.candidate_edge_id ? "border-alert-500/60 text-alert-700" : part.startsWith("P-") ? "text-water-700" : ""}`}>{part}</span>
                      {i < route.length - 1 && <span aria-hidden className="text-ink-mute">→</span>}
                    </span>
                  )) : <span className="text-ink-mute">{n}: no route within the hop limit</span>}
                </li>
              );
            })}
          </ul>
        )}
        <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1.5 text-xs text-ink-soft">
          <dt className="font-semibold">Report-matched nodes</dt><dd>{nodeList(finding.matched_node_ids)}</dd>
          <dt className="font-semibold text-attn-700">Upstream catchment</dt><dd>{nodeList(finding.upstream_catchment_node_ids)} <span className="text-ink-mute">(water may back up here if the pipe is restricted)</span></dd>
          <dt className="font-semibold text-path-700">Downstream path</dt><dd>{finding.downstream_node_ids.length ? nodeList(finding.downstream_node_ids) : "-"} <span className="text-ink-mute">(normal flow onwards, not backwater)</span></dd>
        </dl>
      </Section>

      <Section id="inv-recommend" kicker="Step 5" title={`Inspection priority: ${finding.priority.label} (${finding.priority.score}/100)`}>
        <ul className="space-y-1 text-xs text-ink-soft">
          {finding.priority.factors.map((f) => (
            <li key={f.name} className="flex justify-between gap-2"><span>{f.name.replace(/_/g, " ")} <span className="text-ink-mute">({f.detail})</span></span><span className="tabular-nums">{f.contribution.toFixed(1)} / {f.weight}</span></li>
          ))}
        </ul>
        <div className="rounded-lg border border-surface-line bg-surface-raised p-3 text-sm">
          <p className="kicker mb-1">Suggested field action</p>
          {finding.recommended_action}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {task ? (
            <Link to={`/inspections?task=${task.id}`} className="btn-secondary btn-sm"><ClipboardCheck size={13} aria-hidden /> Task {task.id}: {TASK_STATUS_LABELS[task.status]}{task.team ? ` · ${task.team}` : ""}</Link>
          ) : onCreateTask ? (
            <button type="button" className="btn-primary btn-sm" onClick={onCreateTask} disabled={creatingTask}>{creatingTask ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <ClipboardCheck size={13} aria-hidden />} Create inspection task</button>
          ) : null}
        </div>
        <FieldVerificationNote />
      </Section>

      <form className="space-y-3 border-t border-surface-line pt-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h3 className="text-[15px]">Verification decision</h3>
        <p className="text-xs text-ink-mute">Only a person sets this. Creating or completing an inspection task never marks a finding as verified.</p>
        <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
          <div>
            <label htmlFor="fv-status" className="field-label">Status</label>
            <select id="fv-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as FindingStatus)}>
              {(Object.keys(FINDING_STATUS_LABELS) as FindingStatus[]).map((s) => <option key={s} value={s}>{FINDING_STATUS_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="fv-note" className="field-label">Note (optional)</label>
            <input id="fv-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Crew found silt at P-04 outlet" />
          </div>
        </div>
        {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" aria-hidden />} Save verification</button>
          {finding.reviewed_at && <span className="text-xs text-ink-mute">Last reviewed {formatDateTime(finding.reviewed_at)}</span>}
        </div>
      </form>
    </article>
  );
}
