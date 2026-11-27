from conftest import make_report

from app.core.config import AnalysisParams
from app.services import bottleneck_service as bs
from app.services import network_service as ns

# A -E1-> M, B -E2-> M, M -E4-> N, C -E3-> N, N -E5-> O ; X -E6-> Y is unrelated.
NODES = [
    ns.NodeInfo("A", "A", 0, 0, "inlet", 50, 20), ns.NodeInfo("B", "B", 100, 0, "inlet", 50, 20),
    ns.NodeInfo("C", "C", 300, 0, "inlet", 50, 20), ns.NodeInfo("M", "M", 50, 100, "junction", 100, 60),
    ns.NodeInfo("N", "N", 150, 200, "junction", 100, 60), ns.NodeInfo("O", "O", 150, 300, "outfall", 100, 60),
    ns.NodeInfo("X", "X", 900, 900, "inlet", 50, 20), ns.NodeInfo("Y", "Y", 950, 950, "outfall", 50, 20),
]
EDGES = [
    ns.EdgeInfo("E1", "A", "M", 100, 80, 40), ns.EdgeInfo("E2", "B", "M", 100, 80, 40),
    ns.EdgeInfo("E3", "C", "N", 100, 80, 40), ns.EdgeInfo("E4", "M", "N", 100, 80, 70, "constrained"),
    ns.EdgeInfo("E5", "N", "O", 100, 150, 60), ns.EdgeInfo("E6", "X", "Y", 100, 80, 40),
]
G = ns.build_graph(NODES, EDGES)
PARAMS = AnalysisParams()


def test_report_snaps_only_within_threshold():
    assert ns.snap_to_node(5, 5, NODES, 150) == ("A", 7.1)
    node, dist = ns.snap_to_node(500, 500, NODES, 150)
    assert node is None and dist is not None and dist > 150  # never silently snapped far away


def test_directed_reachability_follows_edge_direction():
    from_m = ns.reachable_edges(G, "M", 3)
    assert from_m == {"E4": 1, "E5": 2}
    assert ns.reachable_edges(G, "O", 3) == {}  # outfall has nothing downstream
    assert "E1" not in ns.reachable_edges(G, "M", 5)  # upstream pipe is not reachable from M
    assert ns.reachable_edges(G, "A", 1) == {"E1": 1}  # hop limit respected


def test_common_downstream_segment_ranks_above_unrelated_edge():
    cands = bs.find_candidate_edges(G, {"A", "B"}, 3, 2)
    assert {c.edge_id for c in cands} == {"E4", "E5"}  # E1/E2 have one supporter; E6 none
    reports = [make_report("r1", 0, 0), make_report("r2", 100, 0)]
    result = bs.analyse_cluster(G, reports, {"r1": "A", "r2": "B"}, PARAMS)
    assert result.candidate_edge_id == "E4"  # closest shared segment, constrained
    assert result.supporting_nodes == ["A", "B"]
    assert result.evidence and result.evidence.total > 0
    assert "E6" not in {r[1] for r in result.ranked}


def test_single_supporting_node_is_not_a_shared_bottleneck():
    assert bs.find_candidate_edges(G, {"A"}, 3, 2) == []
    reports = [make_report("r1", 0, 0), make_report("r2", 10, 0)]
    result = bs.analyse_cluster(G, reports, {"r1": "A", "r2": None}, PARAMS)
    assert result.candidate_edge_id is None
    assert result.reason and "Fewer than 2" in result.reason


def test_no_candidate_when_evidence_criteria_not_met():
    reports = [make_report("r1", 0, 0), make_report("r2", 10, 0)]
    result = bs.analyse_cluster(G, reports, {"r1": "A", "r2": "X"}, PARAMS)
    assert result.candidate_edge_id is None and result.candidate_node_id is None
    assert result.reason and "No segment" in result.reason
    assert result.evidence.level == "low" and result.evidence.total <= bs.LOW_MAX


def test_colocated_reports_yield_a_node_candidate_not_an_edge():
    reports = [make_report("r1", 0, 0), make_report("r2", 5, 5)]
    result = bs.analyse_cluster(G, reports, {"r1": "A", "r2": "A"}, PARAMS)
    assert result.candidate_edge_id is None and result.candidate_node_id == "A"


def test_upstream_catchment_is_relative_to_candidate_edge():
    assert ns.upstream_catchment(G, "E4") == ["A", "B", "M"]
    assert "N" not in ns.upstream_catchment(G, "E4")  # downstream of E4 is not backwater
    assert ns.downstream_nodes(G, "E4") == ["N", "O"]
    assert ns.upstream_catchment(G, "E5") == ["A", "B", "C", "M", "N"]
    assert ns.upstream_catchment(G, "nope") == []


def test_evidence_breakdown_is_normalised_and_weights_sum_to_100():
    assert sum(bs.WEIGHTS.values()) == 100
    reports = [make_report("r1", 0, 0), make_report("r2", 100, 0)]
    ev = bs.analyse_cluster(G, reports, {"r1": "A", "r2": "B"}, PARAMS).evidence
    assert set(ev.components) == set(bs.WEIGHTS)
    assert all(0 <= v <= 1 for v in ev.components.values())
    assert abs(sum(ev.contributions.values()) - ev.total) < 1.0
    assert bs.evidence_level(39) == "low" and bs.evidence_level(40) == "medium"
    assert bs.evidence_level(69) == "medium" and bs.evidence_level(70) == "high"


def test_blocked_edge_condition_raises_network_plausibility():
    blocked = bs.network_plausibility("suspected_blocked", 0.95, 1.0, 3)
    normal = bs.network_plausibility("normal", 0.4, 1.0, 3)
    assert blocked > normal
