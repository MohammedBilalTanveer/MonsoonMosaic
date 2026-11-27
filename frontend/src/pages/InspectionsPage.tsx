import { ClipboardCheck, FlaskConical, Loader2, MapPin, Plus, Search, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { EvidenceBadge, PriorityBadge, StatusBadge } from "../components/common/Badges";
import { EmptyState, QueryBoundary } from "../components/common/States";
import { SchematicMap } from "../components/map/SchematicMap";
import { useCreateInspection } from "../hooks/useCreateInspection";
import { useAnalysis, useInspectionMeta, useInspections, useNetwork } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { invalidateAll } from "../hooks/useQuery";
import { inspectionApi } from "../services/api";
import { ApiError } from "../services/apiClient";
import type { InspectionTask, TaskStatus } from "../types/api";
import { TASK_STATUS_LABELS, findingTitle, formatDateTime, relativeTime } from "../utils/formatters";

const STATUS_TONE: Record<TaskStatus, string> = {
  open: "border-water-500/40 bg-water-50 text-water-700",
  assigned: "border-water-500/40 bg-water-50 text-water-700",
  in_progress: "border-attn-500/40 bg-attn-50 text-attn-700",
  completed: "border-ok-500/40 bg-ok-50 text-ok-700",
  cancelled: "border-surface-line bg-surface-raised text-ink-mute",
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`badge ${STATUS_TONE[status]}`}><ClipboardCheck size={12} aria-hidden />{TASK_STATUS_LABELS[status]}</span>;
}

function TaskEditor({ task, teams }: { task: InspectionTask; teams: string[] }) {
  const { notify, select } = useApp();
  const navigate = useNavigate();
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [team, setTeam] = useState(task.team ?? "");
  const [notes, setNotes] = useState(task.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(task.status);
    setTeam(task.team ?? "");
    setNotes(task.notes ?? "");
    setError(null);
  }, [task.id, task.status, task.team, task.notes]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await inspectionApi.update(task.id, { status, team: team || null, notes: notes.trim() || null });
      invalidateAll();
      notify(`Task ${task.id} saved${status === "completed" ? ". Record the verification decision on the finding." : ""}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save the task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="t-status" className="field-label">Task status</label>
          <select id="t-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="t-team" className="field-label">Assigned team (simulated)</label>
          <select id="t-team" className="field" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">Unassigned</option>
            {teams.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="t-notes" className="field-label">Field notes</label>
        <textarea id="t-notes" className="field min-h-[5rem]" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="e.g. Crew found silt and plastic at the P-04 inlet; cleared 40%." />
      </div>
      {status === "completed" && (
        <p className="flex items-start gap-2 rounded-lg border border-attn-500/40 bg-attn-50 p-2.5 text-xs text-attn-700">
          <ShieldAlert size={14} aria-hidden className="mt-0.5 shrink-0" /> Completing the task records field work only. The finding stays {task.review_status === "verified" ? "verified" : "unverified"} until a reviewer records a decision.
        </p>
      )}
      {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn-primary" disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" aria-hidden />} Save task</button>
        {task.current_cluster_id ? (
          <button type="button" className="btn-secondary" onClick={() => { select({ clusterId: task.current_cluster_id! }, true); navigate("/patterns"); }}>
            <Search size={14} aria-hidden /> Review finding {task.current_cluster_id}
          </button>
        ) : (
          <span className="text-xs text-ink-mute">This finding is not in the latest analysis (reports may have changed).</span>
        )}
      </div>
    </form>
  );
}

export default function InspectionsPage() {
  usePageTitle("Inspections");
  const [params, setParams] = useSearchParams();
  const tasks = useInspections();
  const meta = useInspectionMeta();
  const analysis = useAnalysis();
  const net = useNetwork();
  const { create, creating } = useCreateInspection();
  const [filter, setFilter] = useState<TaskStatus | "">("");

  const list = (tasks.data ?? []).filter((t) => !filter || t.status === filter);
  const selected = (tasks.data ?? []).find((t) => t.id === params.get("task")) ?? list[0];
  const openSigs = new Set((tasks.data ?? []).filter((t) => t.status !== "completed" && t.status !== "cancelled").map((t) => t.finding_signature));
  const withoutTask = (analysis.data?.clusters ?? []).filter((f) => (f.candidate_edge_id || f.candidate_node_id) && !openSigs.has(f.signature));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <p className="kicker text-water-700">Field inspection workflow</p>
          <h1>Inspection tasks</h1>
          <p className="text-sm text-ink-soft">Turn a finding into a field task, assign a demonstration crew and record what was found. Tasks never verify a finding automatically: the verification decision is recorded separately by a reviewer.</p>
        </div>
        <span className="badge border-attn-500/50 bg-attn-50 text-attn-700"><FlaskConical size={12} aria-hidden /> Assignments are simulated</span>
      </div>

      {withoutTask.length > 0 && (
        <section aria-labelledby="new-h" className="card p-4">
          <h2 id="new-h" className="panel-title mb-2">Findings without an open task</h2>
          <ul className="flex flex-wrap gap-2">
            {withoutTask.map((f) => (
              <li key={f.cluster_id} className="flex items-center gap-2 rounded-lg border border-surface-line bg-surface-raised/50 px-3 py-2 text-xs">
                <span className="chip">{f.cluster_id}</span><strong>{findingTitle(f)}</strong><PriorityBadge label={f.priority.label} />
                <button type="button" className="btn-primary btn-sm" disabled={creating} onClick={() => void create(f.cluster_id)}><Plus size={12} aria-hidden /> Create task</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <QueryBoundary {...tasks} onRetry={tasks.refetch} rows={5}>
        {(all) => all.length === 0 ? (
          <EmptyState title="No inspection tasks yet" hint="Create one from a finding in Pattern Discovery, the Command Centre or at the end of the Event Replay." />
        ) : (
          <div className="grid gap-4 xl:grid-cols-[24rem_minmax(0,1fr)]">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="kicker">Tasks ({list.length})</p>
                <select aria-label="Filter by status" className="field w-auto py-1 text-xs" value={filter} onChange={(e) => setFilter(e.target.value as TaskStatus | "")}>
                  <option value="">All statuses</option>
                  {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>)}
                </select>
              </div>
              <ul className="space-y-2">
                {list.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => setParams({ task: t.id })} aria-pressed={selected?.id === t.id}
                      className={`card w-full space-y-1.5 p-3 text-left transition-colors hover:border-water-500/50 ${selected?.id === t.id ? "border-water-500/70" : ""}`}>
                      <span className="flex flex-wrap items-center gap-2"><span className="chip">{t.id}</span><strong className="text-sm">{t.candidate_edge_id ? `Pipe ${t.candidate_edge_id}` : `Node ${t.candidate_node_id}`}</strong><span className="ml-auto"><TaskStatusBadge status={t.status} /></span></span>
                      <span className="block text-xs text-ink-soft">{t.location_label} · {t.supporting_report_ids.length} reports</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-mute"><PriorityBadge label={t.priority_label} /> created {relativeTime(t.created_at)}{t.team && ` · ${t.team}`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {selected && (
              <article aria-label={`Inspection task ${selected.id}`} className="card space-y-4 p-4 lg:p-5">
                <header className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-lg">{selected.id}</h2>
                  <TaskStatusBadge status={selected.status} />
                  <PriorityBadge label={selected.priority_label} />
                  <EvidenceBadge level={selected.evidence_level} score={selected.evidence_score} />
                  <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-soft">Finding verification: <StatusBadge status={selected.review_status} finding /></span>
                </header>
                <div className="grid gap-4 lg:grid-cols-2">
                  <dl className="grid grid-cols-[9rem_1fr] content-start gap-x-3 gap-y-2 text-xs">
                    <dt className="text-ink-mute">Candidate pipe</dt><dd className="font-semibold text-alert-700">{selected.candidate_edge_id ?? "-"}</dd>
                    <dt className="text-ink-mute">Candidate node</dt><dd>{selected.candidate_node_id ?? "-"}</dd>
                    <dt className="text-ink-mute">Location</dt><dd className="flex items-center gap-1"><MapPin size={12} aria-hidden />{selected.location_label} <span className="text-ink-mute">(map {Math.round(selected.x)}, {Math.round(selected.y)})</span></dd>
                    <dt className="text-ink-mute">Priority</dt><dd>{selected.priority_label} ({selected.priority_score}/100)</dd>
                    <dt className="text-ink-mute">Supporting reports</dt><dd className="flex flex-wrap gap-1">{selected.supporting_report_ids.map((id) => <span key={id} className="chip">{id}</span>)}</dd>
                    <dt className="text-ink-mute">Evidence summary</dt><dd className="text-ink-soft">{selected.evidence_summary}</dd>
                    <dt className="text-ink-mute">Suggested action</dt><dd className="text-ink-soft">{selected.suggested_action}</dd>
                    <dt className="text-ink-mute">Created</dt><dd>{formatDateTime(selected.created_at)} · from {selected.cluster_id_at_creation}</dd>
                    <dt className="text-ink-mute">Last update</dt><dd>{formatDateTime(selected.updated_at)}</dd>
                  </dl>
                  {net.data && (
                    <SchematicMap network={net.data} height={300} showLayerControls={false}
                      findings={(analysis.data?.clusters ?? []).filter((f) => f.signature === selected.finding_signature)}
                      highlight={(analysis.data?.clusters ?? []).find((f) => f.signature === selected.finding_signature) ?? null}
                      inspection={{ x: selected.x, y: selected.y, label: `${selected.id} inspection area` }} />
                  )}
                </div>
                <TaskEditor task={selected} teams={meta.data?.teams ?? []} />
                {meta.data && <p className="text-[11px] text-ink-mute">{meta.data.note}</p>}
              </article>
            )}
          </div>
        )}
      </QueryBoundary>
    </>
  );
}
