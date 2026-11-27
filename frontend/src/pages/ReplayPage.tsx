import {
  AlertTriangle, Box, ChevronLeft, ChevronRight, ClipboardCheck, Cpu, FlaskConical, Map as MapIcon, MapPin, Pause, Play, RefreshCw, RotateCcw, Search, ShieldAlert,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { CategoryBadge, EvidenceBadge, PriorityBadge, SeverityBadge, StatusBadge } from "../components/common/Badges";
import { ErrorState, LoadingState, QueryBoundary } from "../components/common/States";
import { EvidenceMeter } from "../components/dashboard/DashboardParts";
import { SchematicMap } from "../components/map/SchematicMap";
import { EvidenceBreakdown } from "../components/patterns/EvidenceBreakdown";
import { useCreateInspection } from "../hooks/useCreateInspection";
import { useNetwork, useScenarios } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { useRunAnalysis } from "../hooks/useRunAnalysis";
import { SPEEDS, type Stage, type StageKind } from "../replay/machine";
import { useReplay } from "../replay/useReplay";
import type { Finding, Network, ScenarioFrame } from "../types/api";
import { SYMPTOM_LABELS, formatDateTime, hoursBetween, label } from "../utils/formatters";
import { bestFindingFor } from "../utils/networkPaths";

const Network3DView = lazy(() => import("../components/network3d/Network3DView"));

const ORDER: StageKind[] = ["idle", "report", "analyse", "cluster", "candidate", "support", "network3d", "recommend"];
const atLeast = (stage: Stage | undefined, kind: StageKind) => Boolean(stage && ORDER.indexOf(stage.kind) >= ORDER.indexOf(kind));

function Narration({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <div className="fade-up space-y-3" key={title}>
      <p className="kicker text-water-700">{kicker}</p>
      <h2 className="text-lg leading-snug">{title}</h2>
      {children}
    </div>
  );
}

function StagePanel({ stage, frame, finding, liveId, network, ready, onCreateTask, creating, onOpenFinding, onOpen3D, onRunAnalysis, analysing }: {
  stage: Stage; frame: ScenarioFrame | null; finding?: Finding; liveId?: string; network: Network; ready: boolean;
  onCreateTask: () => void; creating: boolean; onOpenFinding: () => void; onOpen3D: () => void; onRunAnalysis: () => void; analysing: boolean;
}) {
  if (!frame || !ready) return <LoadingState label="Loading replay data" rows={4} />;
  const scenario = frame.scenario;

  if (stage.kind === "idle") {
    return (
      <Narration kicker="Before the storm" title="An idle city network">
        <p className="text-sm text-ink-soft">
          {network.nodes.length} drainage nodes and {network.edges.length} directed pipes carry water towards the canal outfall. No reports yet.
          Over the next steps {scenario.total_steps} citizen reports from {scenario.area} arrive one by one, exactly as stored in the database.
        </p>
        <p className="rounded-lg border border-surface-line bg-surface-raised p-3 text-xs text-ink-soft">{scenario.summary}</p>
      </Narration>
    );
  }

  if (stage.kind === "report") {
    const r = frame.reports[frame.reports.length - 1];
    const m = frame.matches.find((x) => x.report_id === r?.id);
    if (!r) return null;
    const first = frame.reports[0];
    return (
      <Narration kicker={`Report ${frame.step} of ${frame.total_steps} · ${formatDateTime(r.created_at)}`} title={`${r.id} arrives from ${r.location_label || "an unknown place"}`}>
        <blockquote lang={r.language} className="rounded-lg border-l-2 border-water-500 bg-surface-raised px-3 py-2 text-sm italic text-ink">“{r.raw_transcript}”</blockquote>
        <div className="flex flex-wrap gap-1.5"><CategoryBadge category={r.category} /><SeverityBadge severity={r.severity} /><span className="chip">{r.language}</span></div>
        <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-ink-mute">Symptoms</dt><dd>{r.symptoms.map((s) => label(SYMPTOM_LABELS, s)).join(", ") || "-"}</dd>
          <dt className="text-ink-mute">Network match</dt>
          <dd>{m?.node_id ? <>snapped to <strong>{m.node_id}</strong> ({m.snap_distance_m} m)</> : m?.status === "no_location" ? "no location" : `not matched (nearest node ${m?.snap_distance_m ?? "-"} m away)`}</dd>
          {first && first.id !== r.id && (<><dt className="text-ink-mute">Since first report</dt><dd>{hoursBetween(first.created_at, r.created_at).toFixed(1)} h</dd></>)}
        </dl>
        <p className="text-xs text-ink-mute">Each report is independent. Nothing links them until the analysis runs.</p>
      </Narration>
    );
  }

  const a = frame.analysis;
  if (!a) return <LoadingState label="Running analysis" rows={3} />;

  if (stage.kind === "analyse") {
    return (
      <Narration kicker="Hidden Pattern Discovery" title={`Analysis run on ${a.summary?.reports_considered ?? 0} reports`}>
        <p className="text-sm text-ink-soft">The backend snaps reports to drainage nodes (≤ {a.params.snap_threshold_m} m), links reports within {a.params.cluster_radius_m} m and {a.params.cluster_window_hours} h with compatible symptoms, and searches the directed graph for downstream pipes shared by at least two report locations within {a.params.max_hops} hops.</p>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[["Clusters", a.summary?.clusters ?? 0], ["With candidate", a.summary?.with_candidate ?? 0], ["Individual", a.summary?.isolated ?? 0]].map(([k, v]) => (
            <div key={k as string} className="rounded-lg border border-surface-line bg-surface-raised p-2"><dd className="metric">{v}</dd><dt className="mt-1 text-[11px] text-ink-mute">{k}</dt></div>
          ))}
        </dl>
        <p className="flex items-center gap-1.5 text-[11px] text-ink-mute"><Cpu size={12} aria-hidden /> Computed live by the backend analysis service · not saved</p>
      </Narration>
    );
  }

  if (!finding) {
    return (
      <Narration kicker="Result" title="No connected pattern">
        <p className="text-sm text-ink-soft">The analysis did not link these reports into a cluster, so there is no candidate restriction to show. Individual reports stay listed.</p>
      </Narration>
    );
  }

  const excluded = a.isolated.filter((i) => scenario.report_ids.includes(i.report_id));

  if (stage.kind === "cluster") {
    const span = hoursBetween(finding.start_time, finding.end_time);
    return (
      <Narration kicker="Spatial-temporal cluster" title={`${finding.report_ids.length} independent reports become one cluster`}>
        <p className="text-sm text-ink-soft">They lie within {Math.round(finding.radius_m)} m of their centre and were submitted over {span.toFixed(1)} h. Orange lines on the map show each linked pair.</p>
        <div className="flex flex-wrap gap-1">{finding.report_ids.map((id) => <span key={id} className="chip">{id}</span>)}</div>
        <p className="text-xs text-ink-soft"><strong className="text-ink">Shared symptoms:</strong> {finding.common_symptoms.map((s) => label(SYMPTOM_LABELS, s)).join(", ") || "none shared by most"}</p>
        {excluded.length > 0 && (
          <p className="rounded-lg border border-surface-line bg-surface-raised p-2 text-xs text-ink-soft">
            Not linked: {excluded.map((i) => `${i.report_id} (${i.reason.replace(/_/g, " ")})`).join(", ")}. It stays visible as an individual report.
          </p>
        )}
      </Narration>
    );
  }

  if (stage.kind === "candidate") {
    return (
      <Narration kicker="Candidate shared restriction" title={finding.candidate_edge_id ? `Pipe ${finding.candidate_edge_id} is downstream of every cluster location` : `Node ${finding.candidate_node_id} is the shared point`}>
        <p className="text-sm text-ink-soft">{finding.explanation}</p>
        <EvidenceMeter score={finding.evidence_score} level={finding.evidence_level} />
        {finding.candidates.length > 1 && <p className="text-xs text-ink-mute">Also considered: {finding.candidates.slice(1).map((c) => `${c.id} (${c.evidence_score})`).join(", ")}</p>}
      </Narration>
    );
  }

  if (stage.kind === "support") {
    return (
      <Narration kicker="Why the system thinks so" title="Supporting reports and network connections">
        <p className="text-sm text-ink-soft">
          Report nodes {finding.supporting_node_ids.join(", ") || "-"} all reach {finding.candidate_edge_id ?? finding.candidate_node_id} by following the flow direction.
          If it were restricted, water could back up through the <span className="text-attn-700">upstream catchment</span> ({finding.upstream_catchment_node_ids.join(", ")}).
        </p>
        <EvidenceBreakdown finding={finding} />
      </Narration>
    );
  }

  if (stage.kind === "network3d") {
    return (
      <Narration kicker="Underground view" title="Candidate pipe, catchment and downstream path">
        <ul className="space-y-2 text-sm">
          <li className="flex gap-2"><span aria-hidden className="mt-1.5 h-[3px] w-5 shrink-0 rounded-full bg-alert-500" /><span><strong>{finding.candidate_edge_id ?? finding.candidate_node_id}</strong> candidate restriction, drawn with an illustrative obstruction where flow particles stall.</span></li>
          <li className="flex gap-2"><span aria-hidden className="mt-1.5 h-[3px] w-5 shrink-0 rounded-full bg-attn-500" /><span><strong>Upstream catchment</strong> {finding.upstream_catchment_node_ids.join(", ")}: where water could back up.</span></li>
          <li className="flex gap-2"><span aria-hidden className="mt-1.5 h-[3px] w-5 shrink-0 rounded-full bg-path-500" /><span><strong>Downstream path</strong> {finding.downstream_node_ids.join(", ") || "-"}: normal flow onwards, not backwater.</span></li>
        </ul>
        <p className="text-xs text-ink-mute">Drag to orbit, click a pipe or junction. The ponding shown is illustrative, not a flood prediction.</p>
      </Narration>
    );
  }

  // recommend
  return (
    <Narration kicker="Inspection recommendation" title={`Inspect ${finding.candidate_edge_id ? `pipe ${finding.candidate_edge_id}` : `node ${finding.candidate_node_id}`}`}>
      <div className="flex flex-wrap gap-1.5"><PriorityBadge label={finding.priority.label} /><EvidenceBadge level={finding.evidence_level} score={finding.evidence_score} /><StatusBadge status={finding.verification_status} finding /></div>
      <p className="rounded-lg border border-surface-line bg-surface-raised p-3 text-sm">{finding.recommended_action}</p>
      <p role="note" className="flex items-start gap-2 rounded-lg border border-attn-500/50 bg-attn-50 p-3 text-xs text-attn-700">
        <ShieldAlert size={15} aria-hidden className="mt-0.5 shrink-0" />
        <span><strong>Human verification required.</strong> This is a candidate location from a heuristic analysis of simulated data. Nothing is confirmed until a field crew inspects it and a reviewer records the result.</span>
      </p>
      {liveId ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={onCreateTask} disabled={creating}><ClipboardCheck size={15} aria-hidden /> Create inspection task</button>
          <button type="button" className="btn-secondary" onClick={onOpenFinding}><Search size={15} aria-hidden /> Open evidence</button>
          <button type="button" className="btn-secondary" onClick={onOpen3D}><Box size={15} aria-hidden /> Explore in 3D</button>
        </div>
      ) : (
        <div className="space-y-2 text-xs text-ink-soft">
          <p>This finding is not in the stored analysis yet, so a task cannot be created from it. Run the analysis to store it.</p>
          <button type="button" className="btn-secondary btn-sm" onClick={onRunAnalysis} disabled={analysing}><RefreshCw size={13} aria-hidden /> Run analysis</button>
        </div>
      )}
    </Narration>
  );
}

export default function ReplayPage() {
  usePageTitle("Monsoon Event Replay");
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { selection, select } = useApp();
  const scenarios = useScenarios();
  const net = useNetwork();
  const { create, creating } = useCreateInspection();
  const { run: runAnalysis, running: analysing } = useRunAnalysis();
  const scenarioId = params.get("scenario") ?? scenarios.data?.find((s) => s.available)?.id;
  const scenario = scenarios.data?.find((s) => s.id === scenarioId);
  const replay = useReplay(scenario, params.get("autoplay") === "1");
  const { stage, state, dispatch, frame, ready, stages } = replay;
  const [view, setView] = useState<"map" | "3d">("map");
  const [focus3d, setFocus3d] = useState(0);

  const finding = useMemo(() => (frame?.analysis && scenario ? bestFindingFor(frame.analysis.clusters, scenario.report_ids) : undefined), [frame, scenario]);
  const liveId = finding ? frame?.live_cluster_ids[finding.signature] : undefined;

  // Stage-driven viewport: the 3D network takes over for the underground stage.
  useEffect(() => {
    if (!stage) return;
    if (stage.kind === "network3d") {
      setView("3d");
      setFocus3d((n) => n + 1);
      if (finding) select({ clusterId: liveId, edgeId: finding.candidate_edge_id ?? undefined, nodeId: undefined, reportId: undefined }, true);
    } else if (!atLeast(stage, "network3d")) setView("map");
  }, [stage?.kind, state.run]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: space play/pause, arrows step, R replay (ignored while typing or on a control).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, button, a, [role=button]")) return;
      if (e.key === " ") { e.preventDefault(); dispatch({ type: "toggle" }); }
      else if (e.key === "ArrowRight") dispatch({ type: "step" });
      else if (e.key === "ArrowLeft") dispatch({ type: "back" });
      else if (e.key.toLowerCase() === "r") dispatch({ type: "replay" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const showFinding = atLeast(stage, "cluster") ? finding : undefined;
  const freshId = stage?.kind === "report" ? frame?.reports[frame.reports.length - 1]?.id : null;
  const atEnd = state.stage >= stages.length - 1;
  const canShow3D = Boolean(showFinding && atLeast(stage, "candidate"));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <p className="kicker text-water-700">Monsoon Event Replay</p>
          <h1>{scenario?.title ?? "Demo scenario"}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Watch independent citizen reports arrive and become connected infrastructure intelligence. Every report, link, score and recommendation below is computed by the backend from stored synthetic reports; the replay itself saves nothing.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <span className="badge border-attn-500/50 bg-attn-50 text-attn-700"><FlaskConical size={12} aria-hidden /> Synthetic scenario</span>
          <div>
            <label htmlFor="scenario" className="field-label">Scenario</label>
            <select id="scenario" className="field min-w-[16rem]" value={scenarioId ?? ""} onChange={(e) => setParams({ scenario: e.target.value })}>
              {(scenarios.data ?? []).map((s) => <option key={s.id} value={s.id} disabled={!s.available}>{s.title}{s.available ? "" : " (data missing)"}</option>)}
            </select>
          </div>
        </div>
      </div>

      {scenarios.error && <ErrorState error={scenarios.error} onRetry={scenarios.refetch} />}
      {scenario && !scenario.available && (
        <p role="alert" className="rounded-lg border border-attn-500/50 bg-attn-50 p-3 text-sm text-attn-700">This scenario's reports are not in the database. Restore the demo data from the About page to replay it.</p>
      )}
      {replay.error && <ErrorState error={replay.error} onRetry={replay.retry} />}

      {/* Transport controls */}
      <section aria-label="Replay controls" className="card flex flex-wrap items-center gap-3 px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-ghost btn-sm" onClick={() => dispatch({ type: "back" })} disabled={state.stage === 0} aria-label="Step back"><ChevronLeft size={16} aria-hidden /></button>
          {state.playing ? (
            <button type="button" className="btn-primary min-w-[6.5rem]" onClick={() => dispatch({ type: "pause" })}><Pause size={15} aria-hidden /> Pause</button>
          ) : (
            <button type="button" className="btn-accent min-w-[6.5rem]" onClick={() => dispatch({ type: "play" })} disabled={!scenario?.available}>
              <Play size={15} aria-hidden /> {atEnd ? "Play again" : state.stage === 0 ? "Play" : "Resume"}
            </button>
          )}
          <button type="button" className="btn-ghost btn-sm" onClick={() => dispatch({ type: "step" })} disabled={atEnd} aria-label="Step forward"><ChevronRight size={16} aria-hidden /></button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => dispatch({ type: "replay" })} disabled={!scenario?.available}><RotateCcw size={13} aria-hidden /> Replay</button>
        </div>
        <ol className="flex min-w-[16rem] flex-1 items-center gap-1" aria-label="Replay stages">
          {stages.map((s, i) => {
            const done = i < state.stage;
            const current = i === state.stage;
            return (
              <li key={i} className="flex-1">
                <button type="button" onClick={() => dispatch({ type: "seek", stage: i })} title={s.title} aria-label={`Go to stage ${i + 1}: ${s.title}`} aria-current={current ? "step" : undefined}
                  className={`block h-2 w-full rounded-full transition-colors ${current ? "bg-water-500" : done ? "bg-water-600/70" : s.kind === "report" ? "bg-surface-line" : "bg-surface-raised"} ${s.kind !== "report" && s.kind !== "idle" ? "ring-1 ring-water-500/30" : ""}`} />
              </li>
            );
          })}
        </ol>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          Speed
          <select className="field w-auto py-1 text-xs" value={state.speed} onChange={(e) => dispatch({ type: "speed", speed: Number(e.target.value) })}>
            {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        <p className="w-full text-[11px] text-ink-mute" aria-live="polite">
          Stage {state.stage + 1} of {stages.length}: <strong className="text-ink">{stage?.title}</strong>
          {replay.loading && " · loading data…"}
          {frame?.simulated_time && <> · simulated clock {formatDateTime(frame.simulated_time)}</>}
          <span className="ml-2 hidden md:inline">Keyboard: Space play/pause · ← → step · R replay</span>
        </p>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-1" role="group" aria-label="Viewport">
            <button type="button" className={`btn-sm btn ${view === "map" ? "border-water-500/60 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft"}`} aria-pressed={view === "map"} onClick={() => setView("map")}><MapIcon size={13} aria-hidden /> Map</button>
            <button type="button" className={`btn-sm btn ${view === "3d" ? "border-water-500/60 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft"}`} aria-pressed={view === "3d"} onClick={() => { setView("3d"); setFocus3d((n) => n + 1); }} disabled={!canShow3D} title={canShow3D ? undefined : "Available once the analysis has found a candidate"}><Box size={13} aria-hidden /> 3D underground</button>
          </div>
          <QueryBoundary {...net} onRetry={net.refetch} rows={8}>
            {(network) => {
              const map = (
                <SchematicMap network={network} reports={frame?.reports ?? []} findings={showFinding ? [showFinding] : []} highlight={showFinding ?? null}
                  selection={{ reportId: freshId ?? undefined }} height="min(62vh, 600px)" freshReportId={freshId}
                  snapLines={frame?.matches} showLinks={atLeast(stage, "cluster")} revealCandidate={atLeast(stage, "candidate")}
                  layers={{ paths: atLeast(stage, "support"), clusters: atLeast(stage, "cluster") }}
                  onSelectEdge={(id) => select({ edgeId: id })} onSelectNode={(id) => select({ nodeId: id })}
                  overlay={<span className="rounded-full border border-water-500/40 bg-water-50/90 px-2 py-0.5 text-[11px] font-semibold text-water-700">REPLAY · {frame?.reports.length ?? 0} report(s) arrived</span>} />
              );
              return view === "3d" && showFinding ? (
                <Suspense fallback={<LoadingState label="Loading 3D view" rows={8} />}>
                  <Network3DView network={network} finding={showFinding} reports={frame?.reports ?? []} selectedEdgeId={selection.edgeId} selectedNodeId={selection.nodeId}
                    onSelectEdge={(id) => select({ edgeId: id, nodeId: undefined })} onSelectNode={(id) => select({ nodeId: id, edgeId: undefined })}
                    onClear={() => select({ edgeId: undefined, nodeId: undefined })} focusRequest={focus3d} fallback={map} compact heightClass="h-[min(62vh,600px)] min-h-[26rem]" />
                </Suspense>
              ) : map;
            }}
          </QueryBoundary>
        </div>

        <aside className="card flex min-h-[20rem] flex-col p-4" aria-live="polite" aria-label="Replay narration">
          {net.data && stage ? (
            <StagePanel stage={stage} frame={frame} finding={finding} liveId={liveId} network={net.data} ready={ready}
              creating={creating} analysing={analysing}
              onCreateTask={() => liveId && void create(liveId)}
              onOpenFinding={() => { if (liveId) select({ clusterId: liveId }, true); navigate("/patterns"); }}
              onOpen3D={() => { if (liveId) select({ clusterId: liveId, edgeId: finding?.candidate_edge_id ?? undefined }, true); navigate("/network"); }}
              onRunAnalysis={() => void runAnalysis()} />
          ) : (
            <LoadingState rows={4} />
          )}
          <p className="mt-auto flex items-start gap-1.5 border-t border-surface-line pt-3 text-[11px] text-ink-mute">
            <AlertTriangle size={12} aria-hidden className="mt-0.5 shrink-0" /> {frame?.note ?? "Replay of stored simulated reports."}
          </p>
        </aside>
      </div>

      {/* Report activity timeline */}
      <section aria-labelledby="tl-h" className="card p-4">
        <h2 id="tl-h" className="panel-title mb-3"><MapPin size={13} aria-hidden /> Report activity timeline</h2>
        {frame && frame.reports.length > 0 ? (
          <ol className="flex gap-3 overflow-x-auto pb-1 scroll-thin">
            {frame.reports.map((r, i) => {
              const inCluster = showFinding?.report_ids.includes(r.id);
              const excluded = atLeast(stage, "cluster") && !inCluster;
              return (
                <li key={r.id} className={`fade-up min-w-[12.5rem] max-w-[14rem] rounded-lg border p-2.5 text-xs ${inCluster ? "border-attn-500/60 bg-attn-50/40" : excluded ? "border-surface-line opacity-70" : "border-surface-line bg-surface-raised/50"}`}>
                  <div className="flex items-center gap-1.5">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-surface-raised text-[10px] font-bold">{i + 1}</span>
                    <span className="chip">{r.id}</span>
                    <span className="ml-auto text-[10px] text-ink-mute">{formatDateTime(r.created_at)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-ink-soft" lang={r.language}>{r.raw_transcript}</p>
                  <p className="mt-1 text-[10px] text-ink-mute">{inCluster ? "In cluster" : excluded ? "Not linked (kept as individual report)" : r.location_label}</p>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-ink-soft">No reports yet. Press Play or step forward.</p>
        )}
      </section>
    </>
  );
}
