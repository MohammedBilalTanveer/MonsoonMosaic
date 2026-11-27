import { describe, expect, it } from "vitest";
import type { Finding, Network, NetworkEdge, NetworkNode } from "../types/api";
import { bestFindingFor, findingPaths, inspectionPoint, routeToEdge } from "./networkPaths";

const node = (id: string, x: number, y: number): NetworkNode => ({
  id, label: id, x, y, z: -2, node_type: "junction", elevation_m: 5, capacity_lps: 100,
  sample_flow_lps: 50, condition: "normal", catchment: "A", report_ids: [],
});
const edge = (id: string, from: string, to: string): NetworkEdge => ({
  id, from_node_id: from, to_node_id: to, length_m: 100, capacity_lps: 100, sample_flow_lps: 50, condition: "normal", utilisation: 0.5,
});

// J1 -> J3, J2 -> J3, J3 -> J4 (candidate P3), J4 -> J5
const network: Network = {
  area_name: "t", synthetic: true, data_label: "SIMULATED", flow_direction_note: "", simulation_note: "",
  bounds: { min_x: 0, max_x: 400, min_y: 0, max_y: 400 },
  nodes: [node("J1", 0, 0), node("J2", 0, 200), node("J3", 100, 100), node("J4", 200, 100), node("J5", 300, 100)],
  edges: [edge("P1", "J1", "J3"), edge("P2", "J2", "J3"), edge("P3", "J3", "J4"), edge("P4", "J4", "J5")],
  catchments: [], roads: [], blocks: [], landmarks: [], water: [],
};

const finding = (over: Partial<Finding> = {}): Finding => ({
  cluster_id: "CL-001", signature: "P3:R-1", report_ids: ["R-1", "R-2"], matched_node_ids: ["J1", "J2"], report_matches: [], links: [],
  centroid_x: 10, centroid_y: 20, radius_m: 50, area_label: "x", start_time: "2026-07-01T10:00:00Z", end_time: "2026-07-01T12:00:00Z",
  dominant_category: "waterlogging", common_symptoms: [], candidate_edge_id: "P3", candidate_node_id: null, supporting_node_ids: ["J1", "J2"],
  candidates: [], evidence_score: 80, evidence_level: "high", evidence_breakdown: {}, evidence_weights: {}, evidence_contributions: {},
  upstream_catchment_node_ids: ["J1", "J2", "J3"], downstream_node_ids: ["J4", "J5"], explanation: "", recommended_action: "",
  no_bottleneck_reason: null, priority: { score: 70, label: "High", factors: [], rule: "" }, verification_status: "new", review_note: null, reviewed_at: null,
  ...over,
});

describe("finding paths", () => {
  it("separates the upstream catchment from the downstream path around the candidate", () => {
    const p = findingPaths(network, finding());
    expect(p.candidateEdgeId).toBe("P3");
    expect([...p.upstreamEdges].sort()).toEqual(["P1", "P2"]);
    expect([...p.downstreamEdges]).toEqual(["P4"]);
    expect(p.upstreamEdges.has("P3") || p.downstreamEdges.has("P3")).toBe(false);
  });

  it("is empty without a finding", () => {
    expect(findingPaths(network, null).upstreamNodes.size).toBe(0);
  });

  it("routes along the flow direction only", () => {
    expect(routeToEdge(network, "J1", "P3")).toEqual(["J1", "P1", "J3", "P3"]);
    expect(routeToEdge(network, "J5", "P3")).toBeNull(); // P3 is upstream of J5
  });

  it("places the inspection at the candidate pipe midpoint", () => {
    expect(inspectionPoint(network, finding())).toEqual({ x: 150, y: 100 });
    expect(inspectionPoint(network, finding({ candidate_edge_id: null, candidate_node_id: "J5" }))).toEqual({ x: 300, y: 100 });
    expect(inspectionPoint(network, finding({ candidate_edge_id: null }))).toEqual({ x: 10, y: 20 });
  });

  it("picks the finding with the most overlapping reports", () => {
    const a = finding({ cluster_id: "A", report_ids: ["R-1"] });
    const b = finding({ cluster_id: "B", report_ids: ["R-1", "R-2", "R-3"] });
    expect(bestFindingFor([a, b], ["R-2", "R-3"])?.cluster_id).toBe("B");
    expect(bestFindingFor([a], ["R-9"])).toBeUndefined();
  });
});
