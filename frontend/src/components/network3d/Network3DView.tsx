import { useMemo, useState, type ReactNode } from "react";
import type { Finding, Network, Report } from "../../types/api";
import { DrainageScene, SceneBoundary, type SceneToggles } from "./DrainageScene";
import { SceneControls } from "./SceneControls";
import { buildSceneModel, webglAvailable } from "./sceneModel";

interface Props {
  network: Network;
  finding?: Finding;
  reports: Report[];
  selectedNodeId?: string;
  selectedEdgeId?: string;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClear: () => void;
  /** Bump to move the camera onto the candidate segment. */
  focusRequest: number;
  fallback: ReactNode;
}

export default function Network3DView({ network, finding, reports, selectedNodeId, selectedEdgeId, onSelectNode, onSelectEdge, onClear, focusRequest, fallback }: Props) {
  const [toggles, setToggles] = useState<SceneToggles>({ showReports: true, showCatchment: true, showFlow: true, paused: false });
  const [resetToken, setResetToken] = useState(0);
  const [localFocus, setLocalFocus] = useState(0);
  const supported = useMemo(() => webglAvailable(), []);

  const model = useMemo(() => buildSceneModel(network, finding), [network, finding]);
  const focusEdgeId = finding?.candidate_edge_id ?? selectedEdgeId;
  const focusPoint = useMemo(() => {
    const edge = model.edges.find((e) => e.edge.id === focusEdgeId);
    if (edge) return edge.a.clone().add(edge.b).multiplyScalar(0.5);
    const nodeId = finding?.candidate_node_id ?? selectedNodeId;
    return model.nodes.find((n) => n.node.id === nodeId)?.pos.clone();
  }, [model, focusEdgeId, finding, selectedNodeId]);

  if (!supported) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg border border-attn-500/40 bg-attn-50 p-3 text-sm text-attn-700">
          WebGL is not available in this browser, so the 3D view is off. The same network and finding are shown below in the 2D schematic and tables.
        </p>
        {fallback}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative h-[28rem] overflow-hidden rounded-xl border border-surface-line bg-[#10283b] md:h-[32rem]">
        <SceneBoundary fallback={<div className="space-y-3 p-3"><p role="alert" className="rounded-lg bg-alert-50 p-3 text-sm text-alert-700">The 3D view could not start on this device. Showing the 2D alternative.</p>{fallback}</div>}>
          <DrainageScene network={network} finding={finding} reports={reports} selectedNodeId={selectedNodeId} selectedEdgeId={selectedEdgeId}
            onSelectNode={onSelectNode} onSelectEdge={onSelectEdge} onClear={onClear} toggles={toggles}
            focusToken={focusRequest + localFocus} resetToken={resetToken} focus={focusPoint} />
        </SceneBoundary>
        <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-attn-500/50 bg-attn-50 px-2 py-0.5 text-xs font-semibold text-attn-700">SIMULATED DATA</span>
        <span className="pointer-events-none absolute bottom-2 left-3 right-3 rounded bg-black/40 px-2 py-1 text-[11px] text-white">{network.simulation_note}</span>
      </div>
      <SceneControls toggles={toggles} onToggle={(p) => setToggles((t) => ({ ...t, ...p }))} onReset={() => setResetToken((n) => n + 1)}
        onFocus={() => setLocalFocus((n) => n + 1)} canFocus={Boolean(focusPoint)} />
    </div>
  );
}
