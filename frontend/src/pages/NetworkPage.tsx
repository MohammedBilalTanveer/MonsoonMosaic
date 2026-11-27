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

// three.js is only downloaded when the network page is opened.
const Network3DView = lazy(() => import("../components/network3d/Network3DView"));

type Tab = "3d" | "2d" | "tables";
const TABS: { id: Tab; label: string }[] = [
  { id: "3d", label: "3D simulation" },
  { id: "2d", label: "2D schematic" },
  { id: "tables", label: "Tables" },
];

export default function NetworkPage() {
  usePageTitle("Drainage network");
  const { selection, select, clearSelection } = useApp();
  const navigate = useNavigate();
  const net = useNetwork();
  const analysis = useAnalysis();
  const reports = useReports({});
  const [tab, setTab] = useState<Tab>("3d");
  // Arriving with a segment already selected (e.g. "View in 3D") focuses the camera on it; otherwise show the whole network.
  const [focusRequest, setFocusRequest] = useState(selection.edgeId ? 1 : 0);

  const findings = analysis.data?.clusters ?? [];
  // clusterId === "" means "no finding" was chosen on purpose; undefined means use the top candidate.
  const activeId = selection.clusterId === undefined ? findings.find((f) => f.candidate_edge_id)?.cluster_id : selection.clusterId;
  const finding = findings.find((f) => f.cluster_id === activeId);

  const chooseFinding = (id: string) => {
    const f = findings.find((x) => x.cluster_id === id);
    select({ clusterId: id, edgeId: f?.candidate_edge_id ?? undefined, nodeId: undefined }, true);
    if (f) setFocusRequest((n) => n + 1);
  };
  const openReport = (id: string) => {
    select({ reportId: id }, true);
    navigate("/reports");
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2">Drainage network <SimulatedTag /></h1>
          <p className="max-w-3xl text-sm text-ink-soft">
            The same node and pipe IDs as the map and the findings. Arrows follow the assumed flow direction (upstream to downstream).
            All capacities, flows and conditions are synthetic.
          </p>
        </div>
        <div>
          <label htmlFor="finding-select" className="field-label">Highlight a finding</label>
          <select id="finding-select" className="field min-w-[16rem]" value={activeId ?? ""} onChange={(e) => (e.target.value ? chooseFinding(e.target.value) : select({ clusterId: "", edgeId: undefined }, true))}>
            <option value="">None</option>
            {findings.map((f) => (
              <option key={f.cluster_id} value={f.cluster_id}>
                {f.cluster_id} · {f.candidate_edge_id ? `segment ${f.candidate_edge_id}` : f.candidate_node_id ? `node ${f.candidate_node_id}` : "no shared segment"} · {f.report_ids.length} reports
              </option>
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
            className={`-mb-px rounded-t-lg border border-b-0 px-4 py-2 text-sm font-medium ${tab === t.id ? "border-surface-line bg-white text-water-700" : "border-transparent text-ink-soft hover:text-ink"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <QueryBoundary {...net} onRetry={net.refetch} rows={6}>
        {(network) => {
          const map2d = (
            <SchematicMap network={network} reports={reports.data?.items ?? []} findings={finding ? [finding] : []} selection={{ ...selection, clusterId: finding?.cluster_id }} height={520}
              onSelectNode={(id) => select({ nodeId: id })} onSelectEdge={(id) => select({ edgeId: id })} onSelectReport={openReport} onClearSelection={clearSelection} />
          );
          return (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-w-0">
                {tab === "3d" && (
                  <Suspense fallback={<LoadingState label="Loading 3D view" rows={6} />}>
                    <Network3DView network={network} finding={finding} reports={reports.data?.items ?? []} selectedNodeId={selection.nodeId} selectedEdgeId={selection.edgeId}
                      onSelectNode={(id) => select({ nodeId: id })} onSelectEdge={(id) => select({ edgeId: id })} onClear={() => select({ nodeId: undefined, edgeId: undefined })}
                      focusRequest={focusRequest} fallback={map2d} />
                  </Suspense>
                )}
                {tab === "2d" && map2d}
                {tab === "tables" && <NetworkTables network={network} finding={finding} nodeId={selection.nodeId} edgeId={selection.edgeId} onNode={(id) => select({ nodeId: id })} onEdge={(id) => select({ edgeId: id })} />}
              </div>
              <NetworkDetailPanel network={network} nodeId={selection.nodeId} edgeId={selection.edgeId} finding={finding} onOpenReport={openReport} />
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
