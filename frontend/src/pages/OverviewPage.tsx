import { AlertCircle, ClipboardList, Network, Target } from "lucide-react";
import { useMemo } from "react";
import { useApp } from "../app/AppContext";
import { CategoryChart, DailyChart, KpiCard, PatternInsight, RecentReports, TopCandidates } from "../components/dashboard/DashboardParts";
import { QueryBoundary } from "../components/common/States";
import { SchematicMap } from "../components/map/SchematicMap";
import { PatternEvidencePanel } from "../components/patterns/PatternEvidencePanel";
import { FilterBar } from "../components/reports/FilterBar";
import { ReportDetail } from "../components/reports/ReportDetail";
import { useAnalysis, useDashboard, useNetwork, useReports } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";

export default function OverviewPage() {
  usePageTitle("Overview");
  const { filters, setFilters, selection, select, clearSelection } = useApp();
  const dash = useDashboard();
  const net = useNetwork();
  const analysis = useAnalysis();
  const reports = useReports(filters);
  const allReports = useReports({}); // evidence tables must resolve every contributing report, even if filtered out of the map

  const filtersActive = Boolean(filters.status || filters.category || filters.severity || filters.hours || filters.search);
  const visible = useMemo(() => reports.data?.items ?? [], [reports.data]);
  const visibleIds = useMemo(() => new Set(visible.map((r) => r.id)), [visible]);
  const findings = useMemo(() => {
    const all = analysis.data?.clusters ?? [];
    return filtersActive ? all.filter((f) => f.report_ids.some((id) => visibleIds.has(id))) : all;
  }, [analysis.data, filtersActive, visibleIds]);

  const selectedReport = visible.find((r) => r.id === selection.reportId);
  const selectedFinding = analysis.data?.clusters.find((f) => f.cluster_id === selection.clusterId);

  return (
    <>
      <div>
        <h1>Operations overview</h1>
        <p className="text-sm text-ink-soft">Live from the backend database. All reports and network values are simulated for this demo.</p>
      </div>

      <QueryBoundary {...dash} onRetry={dash.refetch} rows={2}>
        {(d) => (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Total reports" value={d.kpis.total_reports} hint="All submitted incidents" icon={<ClipboardList size={20} aria-hidden />} to="/reports" onClick={() => setFilters({ status: "", category: "", severity: "", hours: "", search: "" })} />
            <KpiCard label="Awaiting review" value={d.kpis.awaiting_review} hint="Status: new" icon={<AlertCircle size={20} aria-hidden />} to="/reports" onClick={() => setFilters({ status: "new", category: "", severity: "", hours: "", search: "" })} />
            <KpiCard label="Active report clusters" value={d.kpis.active_clusters} hint="Not rejected or resolved" icon={<Network size={20} aria-hidden />} to="/patterns" />
            <KpiCard label="Candidate inspection points" value={d.kpis.candidate_inspection_points} hint="Suspected bottlenecks, unverified" icon={<Target size={20} aria-hidden />} to="/patterns" />
          </div>
        )}
      </QueryBoundary>

      <FilterBar total={reports.data?.total} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-4">
          <QueryBoundary {...net} onRetry={net.refetch} rows={6}>
            {(network) => (
              <SchematicMap network={network} reports={visible} findings={findings} selection={selection} height={470}
                onSelectReport={(id) => select({ reportId: id })}
                onSelectCluster={(id) => select({ clusterId: id, reportId: undefined })}
                onSelectNode={(id) => select({ nodeId: id })}
                onSelectEdge={(id) => select({ edgeId: id })}
                onClearSelection={clearSelection} />
            )}
          </QueryBoundary>
          {reports.error && <p role="alert" className="text-sm text-alert-700">Could not refresh reports: {reports.error.message}</p>}
          {selectedFinding && net.data && (
            <PatternEvidencePanel finding={selectedFinding} reports={allReports.data?.items ?? []} network={net.data} onOpenReport={(id) => select({ reportId: id })} />
          )}
        </div>

        <div className="space-y-4">
          {selectedReport && <ReportDetail report={selectedReport} onClose={() => select({ reportId: undefined })} />}
          <QueryBoundary {...dash} onRetry={dash.refetch} rows={4}>
            {(d) => (
              <>
                <PatternInsight insight={d.insight} top={d.top_candidates[0]} />
                <TopCandidates items={d.top_candidates} selectedId={selection.clusterId} onSelect={(id) => select({ clusterId: id, reportId: undefined })} />
              </>
            )}
          </QueryBoundary>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="feed-h" className="card-pad">
          <h2 id="feed-h" className="mb-2">Recent incident feed</h2>
          <QueryBoundary {...reports} onRetry={reports.refetch}>
            {(r) => <RecentReports reports={r.items.slice(0, 8)} selectedId={selection.reportId} onSelect={(id) => select({ reportId: id })} />}
          </QueryBoundary>
        </section>
        <CategoryChart reports={visible} />
        {dash.data && <DailyChart days={dash.data.reports_by_day} />}
      </div>
    </>
  );
}
