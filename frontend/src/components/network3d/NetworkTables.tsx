import type { Finding, Network } from "../../types/api";
import { ConditionBadge } from "../common/Badges";

interface Props {
  network: Network;
  finding?: Finding;
  nodeId?: string;
  edgeId?: string;
  onNode: (id: string) => void;
  onEdge: (id: string) => void;
}

/** Text alternative to the 3D scene with the same node and edge information. */
export function NetworkTables({ network, finding, nodeId, edgeId, onNode, onEdge }: Props) {
  const catchment = new Set(finding?.upstream_catchment_node_ids ?? []);
  const label = new Map(network.nodes.map((n) => [n.id, n.label]));
  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-xs">
          <caption className="px-3 pt-3 text-left text-sm font-semibold">Pipe segments (directed, upstream → downstream; synthetic values)</caption>
          <thead className="uppercase tracking-wide text-ink-soft"><tr>{["Pipe", "Flow direction", "Length", "Capacity", "Sample flow", "Condition", "Notes"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {network.edges.map((e) => (
              <tr key={e.id} className={`border-t border-surface-line ${edgeId === e.id ? "bg-water-50" : ""}`}>
                <td className="px-3 py-1.5"><button type="button" className="font-mono font-semibold text-water-700 hover:underline" onClick={() => onEdge(e.id)}>{e.id}</button></td>
                <td className="px-3 py-1.5">{e.from_node_id} → {e.to_node_id}</td>
                <td className="px-3 py-1.5">{e.length_m} m</td>
                <td className="px-3 py-1.5">{e.capacity_lps} L/s</td>
                <td className="px-3 py-1.5">{e.sample_flow_lps} L/s ({Math.round(e.utilisation * 100)}%)</td>
                <td className="px-3 py-1.5"><ConditionBadge condition={e.condition} /></td>
                <td className="px-3 py-1.5 text-ink-soft">{finding?.candidate_edge_id === e.id ? "Candidate inspection point" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-xs">
          <caption className="px-3 pt-3 text-left text-sm font-semibold">Junctions, inlets, manholes and outfall (synthetic)</caption>
          <thead className="uppercase tracking-wide text-ink-soft"><tr>{["Node", "Name", "Type", "Elevation", "Capacity / flow", "Condition", "Reports", "Notes"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {network.nodes.map((n) => (
              <tr key={n.id} className={`border-t border-surface-line ${nodeId === n.id ? "bg-water-50" : ""}`}>
                <td className="px-3 py-1.5"><button type="button" className="font-mono font-semibold text-water-700 hover:underline" onClick={() => onNode(n.id)}>{n.id}</button></td>
                <td className="px-3 py-1.5">{label.get(n.id)}</td>
                <td className="px-3 py-1.5 capitalize">{n.node_type}</td>
                <td className="px-3 py-1.5">{n.elevation_m} m</td>
                <td className="px-3 py-1.5">{n.capacity_lps} / {n.sample_flow_lps} L/s</td>
                <td className="px-3 py-1.5"><ConditionBadge condition={n.condition} /></td>
                <td className="px-3 py-1.5">{n.report_ids.length ? n.report_ids.join(", ") : "-"}</td>
                <td className="px-3 py-1.5 text-ink-soft">{catchment.has(n.id) ? "Upstream catchment of candidate" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
