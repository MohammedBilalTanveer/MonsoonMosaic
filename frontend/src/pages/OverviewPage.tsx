import { AlertCircle, ArrowRight, ClipboardCheck, Inbox, Layers3, Mic, PlayCircle, Radar, ShieldQuestion, Target } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { QueryBoundary } from "../components/common/States";
import { ActivityPanel, IntelligencePanel, MetricTile, SelectedFindingBar } from "../components/dashboard/DashboardParts";
import { SchematicMap } from "../components/map/SchematicMap";
import { ReportDetail } from "../components/reports/ReportDetail";
import { useCreateInspection } from "../hooks/useCreateInspection";
import { useAnalysis, useDashboard, useNetwork, useReports, useScenarios } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { inspectionPoint } from "../utils/networkPaths";

export default function OverviewPage() {
  usePageTitle("Command Centre");
  const { selection, select, clearSelection } = useApp();
  const navigate = useNavigate();
  const dash = useDashboard();
  const net = useNetwork();
  const analysis = useAnalysis();
  const reports = useReports({});
  const scenarios = useScenarios();
  const { create, creating } = useCreateInspection();

  const all = useMemo(() => reports.data?.items ?? [], [reports.data]);
  const findings = analysis.data?.clusters ?? [];
  const selectedReport = all.find((r) => r.id === selection.reportId);
  const selectedFinding = findings.find((f) => f.cluster_id === selection.clusterId);
  const firstScenario = scenarios.data?.find((s) => s.available);

  const focusFinding = (id: string) => {
    const f = findings.find((x) => x.cluster_id === id);
    select({ clusterId: id, edgeId: f?.candidate_edge_id ?? undefined, nodeId: undefined, reportId: undefined }, true);
  };

  return (
    <>
      {/* Hero: what the product does, and the primary demo action. */}
      <section aria-labelledby="cc-h" className="relative overflow-hidden rounded-2xl border border-surface-line bg-gradient-to-br from-[#0d1f33] via-surface to-surface px-5 py-5 lg:px-6">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-water-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <p className="kicker text-water-700">Urban drainage intelligence · command centre</p>
            <h1 id="cc-h" className="text-[26px] leading-tight">Independent voice reports, connected into one infrastructure signal</h1>
            <p className="text-sm text-ink-soft">
              Citizens describe waterlogging in their own words. MonsoonMosaic structures each report, links reports that are close in place, time and
              symptoms, and checks the directed drainage graph for a shared pipe, giving a <strong className="text-ink">candidate location for a field inspection</strong>, never a verified fault.
            </p>
            <ol className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-ink-soft" aria-label="How a finding is produced">
              {["Voice reports", "Spatial-temporal cluster", "Shared downstream pipe", "Evidence + priority", "Human-verified inspection"].map((s, i, arr) => (
                <li key={s} className="flex items-center gap-1.5">
                  <span className="rounded-md border border-surface-line bg-surface-raised px-2 py-1">{s}</span>
                  {i < arr.length - 1 && <ArrowRight size={12} aria-hidden className="text-ink-mute" />}
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-accent px-4 py-2.5 text-[15px]" disabled={!firstScenario}
              onClick={() => navigate(`/replay?scenario=${firstScenario?.id ?? "market_quarter"}&autoplay=1`)}>
              <PlayCircle size={18} aria-hidden /> Start Demo Scenario
            </button>
            <Link to="/report" className="btn-secondary px-4 py-2.5"><Mic size={16} aria-hidden /> Voice report</Link>
          </div>
        </div>
        {scenarios.data && !firstScenario && (
          <p className="relative mt-3 text-xs text-attn-700">The demo scenario reports are not in the database. Restore the demo data from the About page to replay them.</p>
        )}
      </section>

      {/* Operational summary: every value comes from /api/dashboard/summary. */}
      <QueryBoundary {...dash} onRetry={dash.refetch} rows={2}>
        {(d) => (
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 2xl:grid-cols-7" aria-label="Operational summary">
            <MetricTile label="Reports, last 24 h" value={d.operations.reports_last_24h} sub={`${d.kpis.total_reports} stored in total`} icon={<Inbox size={15} aria-hidden />} to="/reports" />
            <MetricTile label="Awaiting triage" value={d.kpis.awaiting_review} sub="Report status: new" icon={<AlertCircle size={15} aria-hidden />} to="/reports" tone="attn" />
            <MetricTile label="Active clusters" value={d.kpis.active_clusters} sub="Not rejected or resolved" icon={<Radar size={15} aria-hidden />} to="/patterns" />
            <MetricTile label="Candidate restrictions" value={d.kpis.candidate_inspection_points} sub="Unverified hypotheses" icon={<Target size={15} aria-hidden />} to="/patterns" tone="alert" />
            <MetricTile label="High-evidence findings" value={d.operations.high_evidence_findings} sub="Heuristic score ≥ 70" icon={<Layers3 size={15} aria-hidden />} to="/patterns" tone="ok" />
            <MetricTile label="Awaiting verification" value={d.operations.awaiting_verification} sub="Unreviewed or needs inspection" icon={<ShieldQuestion size={15} aria-hidden />} to="/patterns" tone="attn" />
            <MetricTile label="Open inspections" value={d.operations.open_inspections} sub={`${d.operations.completed_inspections} completed`} icon={<ClipboardCheck size={15} aria-hidden />} to="/inspections" />
          </div>
        )}
      </QueryBoundary>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0 space-y-3">
          <QueryBoundary {...net} onRetry={net.refetch} rows={8}>
            {(network) => (
              <SchematicMap network={network} reports={all} findings={findings} selection={selection} height="min(64vh, 620px)"
                inspection={selectedFinding ? { ...inspectionPoint(network, selectedFinding), label: "Inspection area (unverified)" } : null}
                showLinks={Boolean(selectedFinding)}
                onSelectReport={(id) => select({ reportId: id })}
                onSelectCluster={focusFinding}
                onSelectNode={(id) => select({ nodeId: id })}
                onSelectEdge={(id) => select({ edgeId: id })}
                onClearSelection={clearSelection}
                overlay={<span className="rounded-full border border-surface-line bg-surface/80 px-2 py-0.5 text-[11px] text-ink-soft backdrop-blur">Operational map · click a cluster, pipe, node or report</span>} />
            )}
          </QueryBoundary>
          {reports.error && <p role="alert" className="text-sm text-alert-700">Could not refresh reports: {reports.error.message}</p>}
          {selectedFinding && (
            <SelectedFindingBar finding={selectedFinding} inspecting={creating}
              onInvestigate={() => navigate("/patterns")}
              on3D={() => navigate("/network")}
              onInspect={() => void create(selectedFinding.cluster_id)} />
          )}
          {selectedReport && <ReportDetail report={selectedReport} onClose={() => select({ reportId: undefined })} />}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <QueryBoundary {...analysis} onRetry={analysis.refetch} rows={5}>
            {(a) => <IntelligencePanel findings={a.clusters} generatedAt={a.generated_at} stale={a.stale} selectedId={selection.clusterId} onSelect={focusFinding} />}
          </QueryBoundary>
          <QueryBoundary {...dash} onRetry={dash.refetch} rows={5}>
            {(d) => <ActivityPanel summary={d} selectedReportId={selection.reportId} onSelectReport={(id) => select({ reportId: id })} onSelectCluster={focusFinding} />}
          </QueryBoundary>
        </div>
      </div>
    </>
  );
}
