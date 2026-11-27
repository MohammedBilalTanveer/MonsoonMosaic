import { Box, Loader2, Route } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { invalidateAll } from "../../hooks/useQuery";
import { analysisApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { Finding, FindingStatus, Network, Report } from "../../types/api";
import { FINDING_STATUS_LABELS, SYMPTOM_LABELS, formatDateTime, formatTimeRange, label } from "../../utils/formatters";
import { CategoryBadge, EvidenceBadge, FieldVerificationNote, PriorityBadge, SeverityBadge, StatusBadge } from "../common/Badges";
import { EvidenceBreakdown } from "./EvidenceBreakdown";

interface Props {
  finding: Finding;
  reports: Report[];
  network: Network;
  onOpenReport: (id: string) => void;
}

export function PatternEvidencePanel({ finding, reports, network, onOpenReport }: Props) {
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
    <article aria-label={`Finding ${finding.cluster_id}`} className="card space-y-5 p-4">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono">{finding.cluster_id}</h2>
          <EvidenceBadge level={finding.evidence_level} score={finding.evidence_score} />
          <PriorityBadge label={finding.priority.label} />
          <StatusBadge status={finding.verification_status} finding />
        </div>
        <p className="text-sm text-ink-soft">
          {finding.area_label} · {finding.report_ids.length} linked reports · {formatTimeRange(finding.start_time, finding.end_time)}
        </p>
        <div className="flex flex-wrap items-center gap-1 text-xs text-ink-soft">
          <span className="font-semibold">Common symptoms:</span>
          {finding.common_symptoms.length ? finding.common_symptoms.map((s) => <span key={s} className="badge border-surface-line bg-white">{label(SYMPTOM_LABELS, s)}</span>) : "none shared by most reports"}
        </div>
      </header>

      <section aria-label="Why this pattern was surfaced" className="rounded-lg border border-water-500/30 bg-water-50 p-3 text-sm leading-relaxed">
        <p className="kicker mb-1 text-water-700">Why it was surfaced</p>
        {finding.explanation}
      </section>

      <section aria-labelledby="cand-h" className="space-y-2">
        <h3 id="cand-h">Candidate inspection point</h3>
        {finding.candidate_edge_id ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-surface-line p-3 text-sm">
            <Route size={18} aria-hidden className="text-alert-500" />
            <div className="flex-1">
              <p className="font-semibold">Segment {finding.candidate_edge_id} <span className="font-normal text-ink-soft">({edge?.from_node_id} to {edge?.to_node_id}, suspected bottleneck)</span></p>
              {edge && <p className="text-xs text-ink-soft">Synthetic capacity {edge.capacity_lps} L/s, sample flow {edge.sample_flow_lps} L/s ({Math.round(edge.utilisation * 100)}%), condition {edge.condition.replace("_", " ")}</p>}
            </div>
            <Link className="btn-primary btn-sm" to="/network" onClick={() => select({ clusterId: finding.cluster_id, edgeId: finding.candidate_edge_id! }, true)}>
              <Box size={14} aria-hidden /> View in 3D
            </Link>
          </div>
        ) : finding.candidate_node_id ? (
          <p className="rounded-lg border border-surface-line p-3 text-sm">Node <strong>{finding.candidate_node_id}</strong> {nodeLabel.get(finding.candidate_node_id)} (several reports co-located there). {finding.no_bottleneck_reason}</p>
        ) : (
          <p className="rounded-lg border border-surface-line bg-surface-alt p-3 text-sm"><strong>No shared network bottleneck identified.</strong> {finding.no_bottleneck_reason}</p>
        )}
        <dl className="grid grid-cols-[9.5rem_1fr] gap-x-3 gap-y-1 text-xs text-ink-soft">
          <dt className="font-semibold">Report-matched nodes</dt><dd>{nodeList(finding.matched_node_ids)}</dd>
          <dt className="font-semibold">Upstream catchment</dt><dd>{nodeList(finding.upstream_catchment_node_ids)} <span className="text-ink-mute">(water may back up here if the segment is restricted)</span></dd>
          {finding.downstream_node_ids.length > 0 && (<><dt className="font-semibold">Downstream path</dt><dd>{finding.downstream_node_ids.join(", ")} <span className="text-ink-mute">(normal flow connectivity, not backwater)</span></dd></>)}
        </dl>
        {finding.candidates.length > 1 && (
          <p className="text-xs text-ink-mute">Also considered: {finding.candidates.slice(1).map((c) => `${c.id} (score ${c.evidence_score})`).join(", ")}.</p>
        )}
      </section>

      <EvidenceBreakdown finding={finding} />

      <section aria-labelledby="reports-h" className="space-y-2">
        <h3 id="reports-h">Contributing reports ({finding.report_ids.length})</h3>
        <div className="overflow-x-auto rounded-lg border border-surface-line">
          <table className="w-full min-w-[34rem] text-left text-xs">
            <caption className="sr-only">Reports contributing to {finding.cluster_id}</caption>
            <thead className="bg-surface-alt uppercase tracking-wide text-ink-soft"><tr>{["Report", "Category", "Severity", "Network node", "Submitted"].map((h) => <th key={h} scope="col" className="px-2 py-1.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {finding.report_ids.map((id) => {
                const r = byId.get(id);
                const m = matchOf.get(id);
                return (
                  <tr key={id} className="border-t border-surface-line">
                    <td className="px-2 py-1.5"><button type="button" className="font-mono font-semibold text-water-700 underline-offset-2 hover:underline" onClick={() => onOpenReport(id)}>{id}</button></td>
                    <td className="px-2 py-1.5">{r ? <CategoryBadge category={r.category} /> : "-"}</td>
                    <td className="px-2 py-1.5">{r ? <SeverityBadge severity={r.severity} /> : "-"}</td>
                    <td className="px-2 py-1.5">{m?.node_id ? `${m.node_id} (${m.snap_distance_m} m)` : m?.status.replace(/_/g, " ")}</td>
                    <td className="px-2 py-1.5 text-ink-soft">{r ? formatDateTime(r.created_at) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details className="text-xs text-ink-soft">
          <summary className="cursor-pointer font-semibold text-ink">Why these reports were linked ({finding.links.length} pairs)</summary>
          <p className="mt-1">Reports are linked when they are within the radius and time window and describe compatible issues.</p>
          <ul className="mt-1 space-y-0.5">
            {finding.links.map((l) => (
              <li key={`${l.report_a}-${l.report_b}`}><span className="font-mono">{l.report_a} ↔ {l.report_b}</span>: {l.distance_m} m apart, {l.time_gap_hours} h apart, {l.compatibility}</li>
            ))}
          </ul>
        </details>
      </section>

      <section aria-labelledby="prio-h" className="space-y-2">
        <h3 id="prio-h">Inspection priority: {finding.priority.label} ({finding.priority.score}/100)</h3>
        <ul className="space-y-1 text-xs text-ink-soft">
          {finding.priority.factors.map((f) => (
            <li key={f.name} className="flex justify-between gap-2"><span>{f.name.replace(/_/g, " ")} <span className="text-ink-mute">({f.detail})</span></span><span className="tabular-nums">{f.contribution.toFixed(1)} / {f.weight}</span></li>
          ))}
        </ul>
        <details className="text-xs text-ink-mute"><summary className="cursor-pointer">Priority rule</summary><p className="mt-1">{finding.priority.rule}</p></details>
      </section>

      <section className="rounded-lg border border-surface-line p-3 text-sm">
        <p className="kicker mb-1">Suggested next inspection action</p>
        {finding.recommended_action}
      </section>
      <FieldVerificationNote />

      <form className="space-y-3 border-t border-surface-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h3>Verification</h3>
        <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
          <div>
            <label htmlFor="fv-status" className="field-label">Status</label>
            <select id="fv-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as FindingStatus)}>
              {(Object.keys(FINDING_STATUS_LABELS) as FindingStatus[]).map((s) => <option key={s} value={s}>{FINDING_STATUS_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="fv-note" className="field-label">Note (optional)</label>
            <input id="fv-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Crew scheduled for Tuesday" />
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
