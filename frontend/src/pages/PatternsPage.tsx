import { AlertTriangle, Loader2, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { FieldVerificationNote, PriorityBadge } from "../components/common/Badges";
import { EmptyState, QueryBoundary } from "../components/common/States";
import { SchematicMap } from "../components/map/SchematicMap";
import { InvestigationFlow } from "../components/patterns/InvestigationFlow";
import { PatternEvidencePanel } from "../components/patterns/PatternEvidencePanel";
import { PatternList } from "../components/patterns/PatternList";
import { useCreateInspection } from "../hooks/useCreateInspection";
import { useAnalysis, useInspections, useNetwork, useReports } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { useRunAnalysis } from "../hooks/useRunAnalysis";
import { formatDateTime } from "../utils/formatters";

const REASONS: Record<string, string> = {
  no_compatible_neighbours: "No compatible report nearby in space and time; kept as an individual incident.",
  no_location: "No usable location, so it is left out of spatial clusters.",
  unmatched_to_network: "Located, but no drainage node within the snap distance; not forced onto a distant node.",
};

export default function PatternsPage() {
  usePageTitle("Pattern discovery");
  const { selection, select, clearSelection } = useApp();
  const navigate = useNavigate();
  const analysis = useAnalysis();
  const net = useNetwork();
  const reports = useReports({});
  const tasks = useInspections();
  const { run, running } = useRunAnalysis();
  const { create, creating } = useCreateInspection();

  const openReport = (id: string) => {
    select({ reportId: id }, true);
    navigate("/reports");
  };
  const showOnMap = (id: string, clusterId: string) => {
    select({ reportId: id, clusterId }, true);
    navigate("/");
  };
  const showIn3D = (id: string, clusterId: string) => {
    select({ reportId: id, clusterId }, true);
    navigate("/network");
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker text-water-700">Hidden Pattern Discovery</p>
          <h1>From independent reports to a candidate inspection</h1>
          <p className="max-w-3xl text-sm text-ink-soft">
            Reports are grouped by place, time and symptoms, then checked against the directed drainage graph for a shared downstream pipe.
            Every finding shows the reports, rules and scores behind it. Evidence scores rank hypotheses; they are not probabilities.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={() => void run()} disabled={running}>
          {running ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Play size={16} aria-hidden />} Run analysis
        </button>
      </div>

      <QueryBoundary {...analysis} onRetry={analysis.refetch} rows={5}>
        {(a) => {
          const active = a.clusters.find((f) => f.cluster_id === selection.clusterId) ?? a.clusters[0];
          const task = active ? (tasks.data ?? []).find((t) => t.finding_signature === active.signature && t.status !== "cancelled") : undefined;
          return (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft" aria-live="polite">
                <span>Analysis v{a.analysis_version} · generated {formatDateTime(a.generated_at)}</span>
                {a.summary && <span>{a.summary.reports_considered} reports considered · {a.summary.clusters} cluster(s) · {a.summary.isolated} individual incident(s){a.summary.reports_excluded ? ` · ${a.summary.reports_excluded} rejected excluded` : ""}</span>}
                {a.stale && <span className="badge border-attn-500/40 bg-attn-50 text-attn-700"><AlertTriangle size={12} aria-hidden /> Reports changed since this run. Run analysis to refresh.</span>}
              </div>

              {a.clusters.length === 0 ? (
                <EmptyState title="No report clusters found" hint="Clusters need at least two compatible reports close together in space and time. Individual incidents are listed below." />
              ) : (
                <div className="grid gap-4 xl:grid-cols-[19rem_minmax(0,1fr)]">
                  <div className="space-y-2">
                    <p className="kicker">Findings ({a.clusters.length})</p>
                    <PatternList findings={a.clusters} selectedId={active?.cluster_id} onSelect={(id) => select({ clusterId: id }, true)} />
                  </div>
                  <div className="min-w-0 space-y-4">
                    <InvestigationFlow finding={active} task={task} />
                    {net.data && (
                      <SchematicMap network={net.data} reports={(reports.data?.items ?? []).filter((r) => active.report_ids.includes(r.id))} findings={[active]} highlight={active}
                        selection={{ ...selection, clusterId: active.cluster_id }} height={380} showLinks
                        onSelectNode={(id) => select({ nodeId: id })} onSelectEdge={(id) => select({ edgeId: id })} onSelectReport={(id) => select({ reportId: id })} onClearSelection={clearSelection} />
                    )}
                    {net.data && reports.data && (
                      <PatternEvidencePanel finding={active} reports={reports.data.items} network={net.data} onOpenReport={openReport}
                        onShowOnMap={(id) => showOnMap(id, active.cluster_id)} onShowIn3D={(id) => showIn3D(id, active.cluster_id)}
                        task={task} onCreateTask={() => void create(active.cluster_id)} creatingTask={creating} />
                    )}
                  </div>
                </div>
              )}

              <section aria-labelledby="iso-h" className="card-pad space-y-3">
                <h2 id="iso-h">Unclustered reports and why they were excluded ({a.isolated.length})</h2>
                <p className="text-sm text-ink-soft">Reports that were not merged into a cluster. They stay visible and ranked, never discarded.</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[40rem] text-left text-xs">
                    <caption className="sr-only">Reports not part of any cluster</caption>
                    <thead className="text-[10px] uppercase tracking-wider text-ink-mute"><tr>{["Report", "Why excluded", "Network node", "Severity", "Priority"].map((h) => <th key={h} scope="col" className="px-2 py-1.5 font-semibold">{h}</th>)}</tr></thead>
                    <tbody>
                      {a.isolated.map((i) => (
                        <tr key={i.report_id} className="border-t border-surface-line">
                          <td className="px-2 py-1.5"><button type="button" className="font-mono font-semibold text-water-700 hover:underline" onClick={() => openReport(i.report_id)}>{i.report_id}</button></td>
                          <td className="px-2 py-1.5 text-ink-soft">{REASONS[i.reason]}{i.flagged && <strong className="ml-1 text-attn-700">High severity: worth an individual inspection.</strong>}</td>
                          <td className="px-2 py-1.5">{i.matched_node_id ? `${i.matched_node_id} (${i.snap_distance_m} m)` : i.snap_distance_m ? `none (nearest ${i.snap_distance_m} m)` : "-"}</td>
                          <td className="px-2 py-1.5">{i.severity}</td>
                          <td className="px-2 py-1.5"><PriorityBadge label={i.priority.label} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <FieldVerificationNote />
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
