import { Link } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { EmptyState, QueryBoundary } from "../components/common/States";
import { FilterBar } from "../components/reports/FilterBar";
import { ReportDetail } from "../components/reports/ReportDetail";
import { ReportTable } from "../components/reports/ReportTable";
import { useReports } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { reportApi } from "../services/api";
import { useQuery } from "../hooks/useQuery";

export default function ReportsPage() {
  usePageTitle("Incident reports");
  const { filters, selection, select } = useApp();
  const reports = useReports(filters);
  // Fetch the selected report directly so the drawer works even when filters hide it from the table.
  const detail = useQuery(() => (selection.reportId ? reportApi.get(selection.reportId) : Promise.resolve(null)), [selection.reportId]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1>Incident reports</h1>
          <p className="text-sm text-ink-soft">Every report with its extracted fields. Select an ID to review it.</p>
        </div>
        <Link to="/report" className="btn-primary">Report an issue</Link>
      </div>
      <FilterBar total={reports.data?.total} />
      <div className={`grid gap-4 ${selection.reportId ? "xl:grid-cols-[minmax(0,1fr)_26rem]" : ""}`}>
        <QueryBoundary {...reports} onRetry={reports.refetch} rows={6}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState title="No reports match these filters" hint="Try clearing a filter, or submit a new report." action={<Link to="/report" className="btn-secondary btn-sm">Report an issue</Link>} />
            ) : (
              <ReportTable reports={data.items} selectedId={selection.reportId} onSelect={(id) => select({ reportId: id })} />
            )
          }
        </QueryBoundary>
        {selection.reportId && detail.data && <ReportDetail report={detail.data} onClose={() => select({ reportId: undefined })} />}
      </div>
    </>
  );
}
