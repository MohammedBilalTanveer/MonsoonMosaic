import * as THREE from "three";
import type { Finding, Network, NetworkEdge, NetworkNode } from "../../types/api";
import { toWorld } from "../../utils/mapCoordinates";
import { PALETTE, findingPaths } from "../../utils/networkPaths";

export const COLORS = {
  normal: PALETTE.pipe,
  constrained: PALETTE.constrained,
  candidate: PALETTE.candidate,
  upstream: PALETTE.upstream,
  downstream: PALETTE.downstream,
  selected: PALETTE.selected,
  ground: "#122035",
  block: "#2a3d5a",
  road: "#33465f",
  water: "#0d3a58",
  particle: "#d7f3ff",
};

/** Surface blocks are exaggerated vertically so the city reads at network scale. */
export const BLOCK_HEIGHT_SCALE = 0.022;

export type PipeClass = "normal" | "constrained" | "candidate" | "upstream" | "downstream";

export interface SceneEdge {
  edge: NetworkEdge;
  a: THREE.Vector3;
  b: THREE.Vector3;
  length: number;
  cls: PipeClass;
  isCandidate: boolean;
}

export interface SceneNode {
  node: NetworkNode;
  pos: THREE.Vector3;
  cls: "normal" | "upstream" | "downstream";
  supporting: boolean;
}

export interface SceneModel {
  nodes: SceneNode[];
  edges: SceneEdge[];
  extent: { w: number; d: number };
  worldOf: (x: number, y: number, z: number) => THREE.Vector3;
}

/**
 * One model drives the 3D scene from the SAME network payload and analysis finding as the 2D
 * map: identical node/pipe IDs and the same upstream/downstream split (see utils/networkPaths).
 */
export function buildSceneModel(network: Network, finding?: Finding | null, opts: { upstream?: boolean; downstream?: boolean } = {}): SceneModel {
  const worldOf = (x: number, y: number, z: number) => new THREE.Vector3(...toWorld(x, y, z, network.bounds));
  const byId = new Map(network.nodes.map((n) => [n.id, n]));
  const paths = findingPaths(network, finding);
  const showUp = opts.upstream ?? true;
  const showDown = opts.downstream ?? true;

  const nodes: SceneNode[] = network.nodes.map((node) => ({
    node,
    pos: worldOf(node.x, node.y, node.z),
    cls: showUp && paths.upstreamNodes.has(node.id) ? "upstream" : showDown && paths.downstreamNodes.has(node.id) ? "downstream" : "normal",
    supporting: paths.supportingNodes.has(node.id),
  }));

  const edges: SceneEdge[] = network.edges.flatMap((edge) => {
    const from = byId.get(edge.from_node_id);
    const to = byId.get(edge.to_node_id);
    if (!from || !to) return [];
    const a = worldOf(from.x, from.y, from.z);
    const b = worldOf(to.x, to.y, to.z);
    const isCandidate = paths.candidateEdgeId === edge.id;
    const cls: PipeClass = isCandidate
      ? "candidate"
      : showUp && paths.upstreamEdges.has(edge.id)
        ? "upstream"
        : showDown && paths.downstreamEdges.has(edge.id)
          ? "downstream"
          : edge.condition === "constrained"
            ? "constrained"
            : "normal";
    return [{ edge, a, b, length: a.distanceTo(b), cls, isCandidate }];
  });

  return {
    nodes,
    edges,
    extent: {
      w: (network.bounds.max_x - network.bounds.min_x) * 0.01,
      d: (network.bounds.max_y - network.bounds.min_y) * 0.01,
    },
    worldOf,
  };
}

/** WebGL feature test so the 2D/table alternative can be shown instead of a broken canvas. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}
