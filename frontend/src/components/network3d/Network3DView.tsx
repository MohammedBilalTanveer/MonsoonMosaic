import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Finding, Network, Report } from "../../types/api";
import { DEFAULT_TOGGLES, DrainageScene, SceneBoundary, type SceneToggles } from "./DrainageScene";
import { SceneControls } from "./SceneControls";
import { buildSceneModel, webglAvailable } from "./sceneModel";

interface Props {
  network: Network;
  finding?: Finding | null;
  findings?: Finding[];
  onSelectFinding?: (id: string) => void;
  reports: Report[];
  selectedNodeId?: string;
  selectedEdgeId?: string;
  selectedReportId?: string;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClear: () => void;
  /** Bump to move the camera onto the selected pipe (or the candidate). */
  focusRequest: number;
  fallback: ReactNode;
  heightClass?: string;
  /** Compact: controls overlaid on the canvas (used by the replay). */
  compact?: boolean;
  initialToggles?: Partial<SceneToggles>;
}

export default function Network3DView({
  network, finding, findings, onSelectFinding, reports, selectedNodeId, selectedEdgeId, selectedReportId, onSelectNode, onSelectEdge, onClear,
  focusRequest, fallback, heightClass = "h-[30rem] md:h-[36rem]", compact = false, initialToggles,
}: Props) {
  const [toggles, setToggles] = useState<SceneToggles>({ ...DEFAULT_TOGGLES, ...initialToggles });
  const [resetToken, setResetToken] = useState(0);
  const [localFocus, setLocalFocus] = useState(0);
  const supported = useMemo(() => webglAvailable(), []);

  useEffect(() => {
    if (initialToggles) setToggles((t) => ({ ...t, ...initialToggles }));
  }, [initialToggles?.surface, initialToggles?.underground]); // eslint-disable-line react-hooks/exhaustive-deps

  const model = useMemo(() => buildSceneModel(network, finding), [network, finding]);
  const report = selectedReportId ? reports.find((r) => r.id === selectedReportId && r.x !== null && r.y !== null) : undefined;
  const focusEdgeId = selectedEdgeId ?? (report || selectedNodeId ? undefined : finding?.candidate_edge_id ?? undefined);
  const focusPoint = useMemo(() => {
    const edge = model.edges.find((e) => e.edge.id === focusEdgeId);
    if (edge) return edge.a.clone().add(edge.b).multiplyScalar(0.5);
    if (selectedNodeId) return model.nodes.find((n) => n.node.id === selectedNodeId)?.pos.clone();
    if (report) return model.worldOf(report.x as number, report.y as number, 0);
    const nodeId = finding?.candidate_node_id ?? undefined;
    return model.nodes.find((n) => n.node.id === nodeId)?.pos.clone();
  }, [model, focusEdgeId, finding, selectedNodeId, report]);
  const focusLabel = focusEdgeId ? `Focus ${focusEdgeId}` : selectedNodeId ? `Focus ${selectedNodeId}` : report ? `Focus ${report.id}` : "Focus selection";

  if (!supported) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg border border-attn-500/40 bg-attn-50 p-3 text-sm text-attn-700">
          WebGL is not available in this browser, so the 3D view is off. The same network, IDs and finding are shown in the 2D map below.
        </p>
        {fallback}
      </div>
    );
  }

  const controls = (
    <SceneControls toggles={toggles} onToggle={(p) => setToggles((t) => ({ ...t, ...p }))} onReset={() => setResetToken((n) => n + 1)}
      onFocus={() => setLocalFocus((n) => n + 1)} canFocus={Boolean(focusPoint)} focusLabel={focusLabel}
      findings={findings} findingId={finding?.cluster_id} onSelectFinding={onSelectFinding} compact={compact} />
  );

  return (
    <div className="space-y-3">
      <div className={`relative overflow-hidden rounded-xl border border-surface-line bg-surface-deep ${heightClass}`}>
        <SceneBoundary fallback={<div className="space-y-3 p-3"><p role="alert" className="rounded-lg border border-alert-500/40 bg-alert-50 p-3 text-sm text-alert-700">The 3D view could not start on this device. Showing the 2D alternative.</p>{fallback}</div>}>
          <DrainageScene network={network} finding={finding} reports={reports} selectedNodeId={selectedNodeId} selectedEdgeId={selectedEdgeId} selectedReportId={selectedReportId}
            onSelectNode={onSelectNode} onSelectEdge={onSelectEdge} onClear={onClear} toggles={toggles}
            focusToken={focusRequest + localFocus} resetToken={resetToken} focus={focusPoint} />
        </SceneBoundary>
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="rounded-full border border-attn-500/50 bg-attn-50/90 px-2 py-0.5 text-[11px] font-semibold text-attn-700">SIMULATED DATA</span>
          <span className="rounded-full border border-surface-line bg-surface/80 px-2 py-0.5 text-[11px] text-ink-soft">Illustrative · not hydraulic modelling</span>
        </div>
        {compact && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg border border-surface-line bg-surface/85 p-2 backdrop-blur">
            {controls}
          </div>
        )}
      </div>
      {!compact && controls}
    </div>
  );
}
