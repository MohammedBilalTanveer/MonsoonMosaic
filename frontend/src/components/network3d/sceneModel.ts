import * as THREE from "three";
import type { Finding, Network, NetworkEdge, NetworkNode } from "../../types/api";
import { toWorld } from "../../utils/mapCoordinates";

export const COLORS = {
  normal: "#38bdf8",
  constrained: "#f59e0b",
  blocked: "#ef4444",
  affected: "#fde047",
  selected: "#ffffff",
  ground: "#8fb0c4",
};

export type PipeState = "normal" | "constrained" | "blocked" | "affected";

export interface SceneEdge {
  edge: NetworkEdge;
  a: THREE.Vector3;
  b: THREE.Vector3;
  length: number;
  state: PipeState;
  isCandidate: boolean;
}

export interface SceneNode {
  node: NetworkNode;
  pos: THREE.Vector3;
  affected: boolean;
}

export interface SceneModel {
  nodes: SceneNode[];
  edges: SceneEdge[];
  center: THREE.Vector3;
  extent: { w: number; d: number };
  worldOf: (x: number, y: number, z: number) => THREE.Vector3;
}

/** One model drives the 3D scene: same network IDs and the same analysis finding as the 2D views. */
export function buildSceneModel(network: Network, finding?: Finding): SceneModel {
  const worldOf = (x: number, y: number, z: number) => new THREE.Vector3(...toWorld(x, y, z, network.bounds));
  const byId = new Map(network.nodes.map((n) => [n.id, n]));
  const affectedNodes = new Set(finding?.upstream_catchment_node_ids ?? []);
  const candidateEdge = finding?.candidate_edge_id ?? null;

  const nodes: SceneNode[] = network.nodes.map((node) => ({
    node,
    pos: worldOf(node.x, node.y, node.z),
    affected: affectedNodes.has(node.id),
  }));

  const edges: SceneEdge[] = network.edges.flatMap((edge) => {
    const from = byId.get(edge.from_node_id);
    const to = byId.get(edge.to_node_id);
    if (!from || !to) return [];
    const a = worldOf(from.x, from.y, from.z);
    const b = worldOf(to.x, to.y, to.z);
    const isCandidate = candidateEdge === edge.id;
    const inCatchment = affectedNodes.has(edge.from_node_id) && affectedNodes.has(edge.to_node_id);
    const state: PipeState =
      isCandidate || edge.condition === "suspected_blocked"
        ? "blocked"
        : inCatchment
          ? "affected"
          : edge.condition === "constrained"
            ? "constrained"
            : "normal";
    return [{ edge, a, b, length: a.distanceTo(b), state, isCandidate }];
  });

  return {
    nodes,
    edges,
    center: new THREE.Vector3(0, 0, 0),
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
