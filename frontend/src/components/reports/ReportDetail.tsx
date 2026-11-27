import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { useAnalysis } from "../../hooks/useData";
import { invalidateAll } from "../../hooks/useQuery";
import { reportApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { Report, ReportStatus } from "../../types/api";
import { REPORT_STATUS_LABELS, SYMPTOM_LABELS, formatDateTime, label, pct } from "../../utils/formatters";
import { CategoryBadge, SeverityBadge, StatusBadge } from "../common/Badges";

const METHOD_LABEL: Record<string, string> = {
  local_rules: "Local keyword rules (no AI)",
  manual: "Corrected by the reporter or reviewer",
  optional_llm: "Optional AI (not enabled)",
};
const SOURCE_LABEL: Record<string, string> = {
  manual: "Typed landmark only",
  map_selection: "Picked on the demo map",
  seeded: "Seeded synthetic location",
  gps: "GPS (explicit user action)",
};

export function ReportDetail({ report, onClose }: { report: Report; onClose: () => void }) {
  const { notify, select } = useApp();
  const analysis = useAnalysis();
  const [status, setStatus] = useState<ReportStatus>(report.status);
  const [note, setNote] = useState(report.review_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setStatus(report.status);
    setNote(report.review_note ?? "");
    setError(null);
    closeRef.current?.focus();
  }, [report.id, report.status, report.review_note]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const cluster = analysis.data?.clusters.find((c) => c.report_ids.includes(report.id));
  const isolated = analysis.data?.isolated.find((i) => i.report_id === report.id);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await reportApi.patch(report.id, { status, review_note: note.trim() || null });
      invalidateAll();
      notify(`Report ${report.id} updated`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside aria-label={`Report ${report.id} details`} className="drawer-enter card flex max-h-[85vh] flex-col overflow-hidden lg:sticky lg:top-4">
      <header className="flex items-center justify-between border-b border-surface-line px-4 py-3">
        <h2 className="font-mono">{report.id}</h2>
        <button ref={closeRef} type="button" className="btn-secondary btn-sm" onClick={onClose} aria-label="Close report details"><X size={14} aria-hidden /> Close</button>
      </header>
      <div className="space-y-4 overflow-y-auto p-4 text-sm">
        <div className="flex flex-wrap gap-2"><CategoryBadge category={report.category} /><SeverityBadge severity={report.severity} /><StatusBadge status={report.status} /></div>
        <div>
          <p className="kicker">Full transcript ({report.language})</p>
          <blockquote lang={report.language} className="mt-1 rounded-lg bg-surface-alt p-3 leading-relaxed">{report.raw_transcript}</blockquote>
        </div>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2">
          <dt className="text-ink-mute">Submitted</dt><dd>{formatDateTime(report.created_at)}</dd>
          <dt className="text-ink-mute">Symptoms</dt>
          <dd className="flex flex-wrap gap-1">{report.symptoms.length ? report.symptoms.map((s) => <span key={s} className="badge border-surface-line bg-surface-raised">{label(SYMPTOM_LABELS, s)}</span>) : "None recognised"}</dd>
          <dt className="text-ink-mute">Location</dt>
          <dd>{report.location_label || "No label"}{report.has_location ? ` (map ${Math.round(report.x!)}, ${Math.round(report.y!)})` : " · no map point"}</dd>
          <dt className="text-ink-mute">Location source</dt><dd>{SOURCE_LABEL[report.location_source]} · confidence {pct(report.location_confidence)}</dd>
          <dt className="text-ink-mute">Extraction</dt>
          <dd>{METHOD_LABEL[report.extraction_method]} · match {pct(report.extraction_confidence)} <span className="text-ink-mute">(review aid, not a probability)</span></dd>
        </dl>
        {report.needs_review && <p className="rounded-lg border border-attn-500/40 bg-attn-50 p-2 text-xs text-attn-700">Needs review: low extraction match or no usable location.</p>}

        <div className="rounded-lg border border-surface-line p-3">
          <p className="kicker">Pattern discovery</p>
          {cluster ? (
            <p className="mt-1">
              Linked into <strong>{cluster.cluster_id}</strong> with {cluster.report_ids.length - 1} other report(s).{" "}
              <Link className="font-semibold text-water-700 underline" to="/patterns" onClick={() => select({ clusterId: cluster.cluster_id, reportId: report.id }, true)}>Open finding</Link>
            </p>
          ) : isolated ? (
            <p className="mt-1 text-ink-soft">Kept as an individual incident: {isolated.reason.replace(/_/g, " ")}.</p>
          ) : (
            <p className="mt-1 text-ink-soft">Not part of the latest analysis (run analysis to refresh, or it was rejected).</p>
          )}
        </div>

        <form className="space-y-3 border-t border-surface-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <p className="kicker">Review</p>
          <div>
            <label htmlFor="rd-status" className="field-label">Status</label>
            <select id="rd-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
              {(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map((s) => <option key={s} value={s}>{REPORT_STATUS_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rd-note" className="field-label">Reviewer note (optional)</label>
            <textarea id="rd-note" rows={3} className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
          </div>
          {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
          <button type="submit" className="btn-primary" disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" aria-hidden />} Save review</button>
          <p className="text-xs text-ink-mute">Rejected reports are excluded the next time analysis runs.</p>
        </form>
      </div>
    </aside>
  );
}
