import type { Finding, Network } from "../types/api";

/** Shared palette for the 2D map and the 3D scene so a pipe reads the same everywhere. */
export const PALETTE = {
  pipe: "#3aa7d9",
  constrained: "#f5a623",
  candidate: "#f45b5b",
  upstream: "#fbbf24",
  downstream: "#2dd4bf",
  selected: "#ffffff",
  report: "#38bdf8",
  cluster: "#f5a623",
  block: "#15223a",
  blockEdge: "#22324b",
  road: "#24334a",
  roadEdge: "#344a66",
  water: "#0c3450",
  waterEdge: "#1d5a80",
  ground: "#0b1422",
} as const;

export interface FindingPaths {
  candidateEdgeId: string | null;
  candidateNodeId: string | null;
  upstreamNodes: Set<string>;
  downstreamNodes: Set<string>;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
  supportingNodes: Set<string>;
}

const EMPTY: FindingPaths = {
  candidateEdgeId: null,
  candidateNodeId: null,
  upstreamNodes: new Set(),
  downstreamNodes: new Set(),
  upstreamEdges: new Set(),
  downstreamEdges: new Set(),
  supportingNodes: new Set(),
};

/**
 * Splits the network around a finding's candidate restriction:
 * upstream catchment (where water could back up) vs downstream path (normal flow onwards).
 * Uses only the node lists computed by the backend analysis; nothing is inferred here.
 */
export function findingPaths(network: Network, finding?: Finding | null): FindingPaths {
  if (!finding) return EMPTY;
  const up = new Set(finding.upstream_catchment_node_ids);
  const down = new Set(finding.downstream_node_ids);
  const cand = finding.candidate_edge_id;
  const upstreamEdges = new Set<string>();
  const downstreamEdges = new Set<string>();
  for (const e of network.edges) {
    if (e.id === cand) continue;
    if (up.has(e.from_node_id) && up.has(e.to_node_id)) upstreamEdges.add(e.id);
    else if (down.has(e.from_node_id) && down.has(e.to_node_id)) downstreamEdges.add(e.id);
  }
  return {
    candidateEdgeId: cand,
    candidateNodeId: finding.candidate_node_id,
    upstreamNodes: up,
    downstreamNodes: down,
    upstreamEdges,
    downstreamEdges,
    supportingNodes: new Set(finding.supporting_node_ids),
  };
}

/**
 * Route along the flow direction from a report's node to (and including) a target pipe:
 * e.g. J-01 → P-01 → J-04 → P-04. Returns null when the pipe is not downstream of the node.
 * Display only: it explains the backend's "shared downstream segment" relation.
 */
export function routeToEdge(network: Network, fromNode: string, edgeId: string, maxHops = 6): string[] | null {
  const out = new Map<string, { id: string; to: string }[]>();
  for (const e of network.edges) out.set(e.from_node_id, [...(out.get(e.from_node_id) ?? []), { id: e.id, to: e.to_node_id }]);
  const queue: { node: string; path: string[] }[] = [{ node: fromNode, path: [fromNode] }];
  const seen = new Set([fromNode]);
  while (queue.length) {
    const { node, path } = queue.shift()!;
    if ((path.length - 1) / 2 >= maxHops) continue;
    for (const e of out.get(node) ?? []) {
      if (e.id === edgeId) return [...path, e.id];
      if (!seen.has(e.to)) {
        seen.add(e.to);
        queue.push({ node: e.to, path: [...path, e.id, e.to] });
      }
    }
  }
  return null;
}

/** Where an inspection crew would go: candidate pipe midpoint, else candidate node, else cluster centre. */
export function inspectionPoint(network: Network, finding: Finding): { x: number; y: number } {
  const byId = new Map(network.nodes.map((n) => [n.id, n]));
  const edge = network.edges.find((e) => e.id === finding.candidate_edge_id);
  if (edge) {
    const a = byId.get(edge.from_node_id);
    const b = byId.get(edge.to_node_id);
    if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  const node = finding.candidate_node_id ? byId.get(finding.candidate_node_id) : undefined;
  if (node) return { x: node.x, y: node.y };
  return { x: finding.centroid_x, y: finding.centroid_y };
}

/** The finding that best explains a set of report ids (most overlap, then highest priority). */
export function bestFindingFor(findings: Finding[], reportIds: string[]): Finding | undefined {
  const ids = new Set(reportIds);
  return [...findings]
    .map((f) => ({ f, overlap: f.report_ids.filter((r) => ids.has(r)).length }))
    .filter((x) => x.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || b.f.priority.score - a.f.priority.score)[0]?.f;
}
