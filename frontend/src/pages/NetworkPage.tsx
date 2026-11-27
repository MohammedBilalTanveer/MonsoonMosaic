import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { SimulatedTag } from "../components/common/Badges";
import { LoadingState, QueryBoundary } from "../components/common/States";
import { SchematicMap } from "../components/map/SchematicMap";
import { NetworkDetailPanel } from "../components/network3d/NetworkDetailPanel";
import { NetworkTables } from "../components/network3d/NetworkTables";
import { useAnalysis, useNetwork, useReports } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { findingTitle } from "../utils/formatters";

// three.js is only downloaded when a 3D view is opened.
const Network3DView = lazy(() => import("../components/network3d/Network3DView"));

type Tab = "3d" | "2d" | "tables";
const TABS: { id: Tab; label: string }[] = [
  { id: "3d", label: "3D underground" },
  { id: "2d", label: "2D map" },
  { id: "tables", label: "Tables" },
];

export default function NetworkPage() {
  usePageTitle("3D drainage network");
  const { selection, select } = useApp();
  const navigate = useNavigate();
  const net = useNetwork();
  const analysis = useAnalysis();
  const reports = useReports({});
  const [tab, setTab] = useState<Tab>("3d");
  // Arriving with something selected elsewhere (pipe, node or report) focuses the camera on it.
  const [focusRequest, setFocusRequest] = useState(selection.edgeId || selection.nodeId || selection.reportId ? 1 : 0);

  const findings = analysis.data?.clusters ?? [];
  // clusterId === "" means "no finding" was chosen on purpose; undefined means use the top candidate.
  const activeId = selection.clusterId === undefined ? findings.find((f) => f.candidate_edge_id)?.cluster_id : selection.clusterId;
  const finding = findings.find((f) => f.cluster_id === activeId);

  const chooseFinding = (id: string) => {
    if (!id) {
      select({ clusterId: "", edgeId: undefined, nodeId: undefined, reportId: undefined }, true);
      return;
    }
    const f = findings.find((x) => x.cluster_id === id);
    select({ clusterId: id, edgeId: f?.candidate_edge_id ?? undefined, nodeId: undefined, reportId: undefined }, true);
    if (f) setFocusRequest((n) => n + 1);
  };
  const openReport = (id: string) => {
    select({ reportId: id, edgeId: undefined, nodeId: undefined });
    setFocusRequest((n) => n + 1);
  };
  const clear = () => select({ nodeId: undefined, edgeId: undefined, reportId: undefined });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker text-water-700">Underground infrastructure</p>
          <h1 className="flex flex-wrap items-center gap-2">Drainage network <SimulatedTag /></h1>
          <p className="max-w-3xl text-sm text-ink-soft">
            Surface streets and blocks above, the directed pipe network below. Same node and pipe IDs as the map, findings and inspections:
            selecting P-04 anywhere selects it here. All capacities, flows and conditions are synthetic.
          </p>
        </div>
        <div>
          <label htmlFor="finding-select" className="field-label">Highlight a finding</label>
          <select id="finding-select" className="field min-w-[18rem]" value={activeId ?? ""} onChange={(e) => chooseFinding(e.target.value)}>
            <option value="">None</option>
            {findings.map((f) => (
              <option key={f.cluster_id} value={f.cluster_id}>{f.cluster_id} · {findingTitle(f)} · {f.report_ids.length} reports</option>
            ))}
          </select>
        </div>
      </div>

      <div role="tablist" aria-label="Network views" className="flex gap-1 border-b border-surface-line">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => {
              const i = TABS.findIndex((x) => x.id === tab);
              if (e.key === "ArrowRight") setTab(TABS[(i + 1) % TABS.length].id);
              if (e.key === "ArrowLeft") setTab(TABS[(i + TABS.length - 1) % TABS.length].id);
            }}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t.id ? "border-water-500 text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <QueryBoundary {...net} onRetry={net.refetch} rows={6}>
        {(network) => {
          const map2d = (
            <SchematicMap network={network} reports={reports.data?.items ?? []} findings={finding ? [finding] : []} highlight={finding ?? null}
              selection={{ ...selection, clusterId: finding?.cluster_id }} height={560}
              onSelectNode={(id) => select({ nodeId: id })} onSelectEdge={(id) => select({ edgeId: id })} onSelectReport={openReport} onClearSelection={clear} />
          );
          return (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-w-0">
                {tab === "3d" && (
                  <Suspense fallback={<LoadingState label="Loading 3D view" rows={6} />}>
                    <Network3DView network={network} finding={finding} findings={findings} onSelectFinding={chooseFinding} reports={reports.data?.items ?? []}
                      selectedNodeId={selection.nodeId} selectedEdgeId={selection.edgeId} selectedReportId={selection.reportId}
                      onSelectNode={(id) => select({ nodeId: id, edgeId: undefined, reportId: undefined })}
                      onSelectEdge={(id) => select({ edgeId: id, nodeId: undefined, reportId: undefined })}
                      onClear={clear} focusRequest={focusRequest} fallback={map2d} />
                  </Suspense>
                )}
                {tab === "2d" && map2d}
                {tab === "tables" && <NetworkTables network={network} finding={finding} nodeId={selection.nodeId} edgeId={selection.edgeId} onNode={(id) => select({ nodeId: id })} onEdge={(id) => select({ edgeId: id })} />}
              </div>
              <NetworkDetailPanel network={network} nodeId={selection.nodeId} edgeId={selection.edgeId} finding={finding}
                onOpenReport={openReport} onOpenFinding={() => navigate("/patterns")} />
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
