import { Link } from "react-router-dom";
import { networkApi } from "../../services/api";
import { useQuery } from "../../hooks/useQuery";
import type { Finding, Network } from "../../types/api";
import { ConditionBadge, FieldVerificationNote } from "../common/Badges";
import { ErrorState, LoadingState } from "../common/States";

interface Props {
  network: Network;
  nodeId?: string;
  edgeId?: string;
  finding?: Finding;
  onOpenReport: (id: string) => void;
  onOpenFinding?: () => void;
}

/** Selected node/edge details live outside the canvas so 3D interaction is never the only route. */
export function NetworkDetailPanel({ network, nodeId, edgeId, finding, onOpenReport, onOpenFinding }: Props) {
  const edgeQ = useQuery((s) => (edgeId ? networkApi.edge(edgeId, s) : Promise.resolve(null)), [edgeId]);
  const nodeQ = useQuery((s) => (nodeId ? networkApi.node(nodeId, s) : Promise.resolve(null)), [nodeId]);

  const nodeLabel = new Map(network.nodes.map((n) => [n.id, n.label]));
  const isCandidate = Boolean(edgeId && finding?.candidate_edge_id === edgeId);

  return (
    <aside aria-label="Selected network element" className="card-pad space-y-4 text-sm">
      <h2>Selection details</h2>
      {!nodeId && !edgeId && <p className="text-ink-soft">Select a pipe or junction in the 3D view, the schematic or the tables to see its details here.</p>}

      {edgeId && (
        <section aria-label={`Pipe ${edgeId}`} className="space-y-2">
          <h3 className="flex flex-wrap items-center gap-2">Pipe {edgeId}{isCandidate && <span className="badge border-alert-500/40 bg-alert-50 text-alert-700">Candidate inspection point</span>}</h3>
          {edgeQ.error && <ErrorState error={edgeQ.error} onRetry={edgeQ.refetch} />}
          {edgeQ.loading && !edgeQ.data && <LoadingState rows={2} />}
          {edgeQ.data && (
            <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1.5 text-xs">
              <dt className="text-ink-mute">Flow direction</dt><dd>{edgeQ.data.from_node.id} ({edgeQ.data.from_node.label}) → {edgeQ.data.to_node.id} ({edgeQ.data.to_node.label})</dd>
              <dt className="text-ink-mute">Condition</dt><dd><ConditionBadge condition={edgeQ.data.edge.condition} /></dd>
              <dt className="text-ink-mute">Capacity (synthetic)</dt><dd>{edgeQ.data.edge.capacity_lps} L/s</dd>
              <dt className="text-ink-mute">Sample flow (synthetic)</dt><dd>{edgeQ.data.edge.sample_flow_lps} L/s ({Math.round(edgeQ.data.edge.utilisation * 100)}% of capacity)</dd>
              <dt className="text-ink-mute">Length</dt><dd>{edgeQ.data.edge.length_m} m</dd>
              <dt className="text-ink-mute">Upstream catchment</dt><dd>{edgeQ.data.upstream_node_ids.join(", ")} <span className="text-ink-mute">(could back up if restricted)</span></dd>
              <dt className="text-ink-mute">Downstream path</dt><dd>{edgeQ.data.downstream_node_ids.join(", ")} <span className="text-ink-mute">(normal flow, not backwater)</span></dd>
            </dl>
          )}
        </section>
      )}

      {nodeId && (
        <section aria-label={`Node ${nodeId}`} className="space-y-2 border-t border-surface-line pt-3 first:border-0 first:pt-0">
          <h3>Node {nodeId} · {nodeLabel.get(nodeId)}</h3>
          {nodeQ.error && <ErrorState error={nodeQ.error} onRetry={nodeQ.refetch} />}
          {nodeQ.loading && !nodeQ.data && <LoadingState rows={2} />}
          {nodeQ.data && (
            <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1.5 text-xs">
              <dt className="text-ink-mute">Type</dt><dd className="capitalize">{nodeQ.data.node.node_type}</dd>
              <dt className="text-ink-mute">Condition</dt><dd><ConditionBadge condition={nodeQ.data.node.condition} /></dd>
              <dt className="text-ink-mute">Elevation (synthetic)</dt><dd>{nodeQ.data.node.elevation_m} m relative</dd>
              <dt className="text-ink-mute">Capacity / flow</dt><dd>{nodeQ.data.node.capacity_lps} / {nodeQ.data.node.sample_flow_lps} L/s</dd>
              <dt className="text-ink-mute">Inflow pipes</dt><dd>{nodeQ.data.incoming_edges.map((e) => e.id).join(", ") || "none (headwater)"}</dd>
              <dt className="text-ink-mute">Outflow pipes</dt><dd>{nodeQ.data.outgoing_edges.map((e) => e.id).join(", ") || "none (outfall)"}</dd>
              <dt className="text-ink-mute">Linked reports</dt>
              <dd className="flex flex-wrap gap-1">{nodeQ.data.report_ids.length ? nodeQ.data.report_ids.map((id) => <button key={id} type="button" className="font-mono font-semibold text-water-700 underline-offset-2 hover:underline" onClick={() => onOpenReport(id)}>{id}</button>) : "None snapped to this node"}</dd>
            </dl>
          )}
        </section>
      )}

      {finding && (
        <section aria-label="Selected finding" className="space-y-2 border-t border-surface-line pt-3">
          <h3>Finding {finding.cluster_id}</h3>
          <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-ink-mute">Candidate</dt><dd className="font-semibold text-alert-700">{finding.candidate_edge_id ?? finding.candidate_node_id ?? "none"}</dd>
            <dt className="text-ink-mute">Upstream catchment</dt><dd className="text-attn-700">{finding.upstream_catchment_node_ids.join(", ") || "-"}</dd>
            <dt className="text-ink-mute">Downstream path</dt><dd className="text-path-700">{finding.downstream_node_ids.join(", ") || "-"}</dd>
          </dl>
          <p className="text-xs leading-relaxed text-ink-soft">{finding.explanation}</p>
          {onOpenFinding ? (
            <button type="button" className="btn-secondary btn-sm" onClick={onOpenFinding}>Open full evidence</button>
          ) : (
            <Link className="btn-secondary btn-sm" to="/patterns">Open full evidence</Link>
          )}
        </section>
      )}
      <FieldVerificationNote />
    </aside>
  );
}
