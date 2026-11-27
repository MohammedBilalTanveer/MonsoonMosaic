"""Steps D and E of Hidden Pattern Discovery: candidate bottleneck + explainable evidence score.

Flow direction matters: edges point upstream -> downstream. A restriction on a *downstream*
segment can back water up into the nodes *upstream* of it, so a good candidate is an edge that
lies on the downstream paths leaving several report-matched nodes. The result is a suspected
bottleneck / candidate inspection point, never a confirmed blockage. The 0-100 score is a
heuristic ranking aid, not a calibrated probability.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field

import networkx as nx

from app.core.config import AnalysisParams
from app.services.clustering_service import ReportPoint, category_group, distance_m
from app.services.keywords import DRAINAGE_SYMPTOMS
from app.services.network_service import EdgeInfo, NodeInfo, reachable_edges

# Points available per component (sum = 100). Edit here to retune the heuristic.
WEIGHTS: dict[str, float] = {
    "report_coverage": 30.0,
    "spatial_cohesion": 20.0,
    "temporal_cohesion": 15.0,
    "symptom_agreement": 15.0,
    "network_plausibility": 10.0,
    "data_quality": 10.0,
}
CONDITION_SIGNAL = {"suspected_blocked": 1.0, "constrained": 0.7, "normal": 0.2}
LOW_MAX, MEDIUM_MAX = 39, 69  # display bands: 0-39 low, 40-69 medium, 70-100 high


def evidence_level(score: int) -> str:
    return "low" if score <= LOW_MAX else "medium" if score <= MEDIUM_MAX else "high"


def _clamp(v: float) -> float:
    return max(0.0, min(1.0, v))


@dataclass
class CandidateEdge:
    edge_id: str
    supporting_nodes: list[str]
    hops: dict[str, int]  # supporting node -> hop count to the edge

    @property
    def mean_hops(self) -> float:
        return sum(self.hops.values()) / len(self.hops) if self.hops else 0.0


@dataclass
class EvidenceScore:
    components: dict[str, float]
    contributions: dict[str, float]
    total: int
    level: str


@dataclass
class ClusterAnalysis:
    candidate_edge_id: str | None = None
    candidate_node_id: str | None = None
    supporting_nodes: list[str] = field(default_factory=list)
    evidence: EvidenceScore | None = None
    ranked: list[tuple[str, str, list[str], int, float]] = field(default_factory=list)
    reason: str | None = None  # why no bottleneck was identified


# ------------------------------------------------------------------ candidate discovery
def find_candidate_edges(
    graph: nx.DiGraph, matched_nodes: set[str], max_hops: int, min_support: int
) -> list[CandidateEdge]:
    """Edges reachable (following flow direction) from at least ``min_support`` distinct nodes."""
    support: dict[str, dict[str, int]] = {}
    for node in sorted(matched_nodes):
        for eid, hops in reachable_edges(graph, node, max_hops).items():
            support.setdefault(eid, {})[node] = hops
    return [
        CandidateEdge(eid, sorted(h), h)
        for eid, h in sorted(support.items())
        if len(h) >= min_support
    ]


# ------------------------------------------------------------------ evidence components
def spatial_cohesion(reports: list[ReportPoint], radius_m: float) -> float:
    pts = [r for r in reports if r.located]
    if len(pts) < 2:
        return 0.0
    dists = [distance_m(a, b) for i, a in enumerate(pts) for b in pts[i + 1:]]
    return _clamp(1 - (sum(dists) / len(dists)) / (2 * radius_m))


def temporal_cohesion(reports: list[ReportPoint], window_hours: float) -> float:
    times = [r.created_at for r in reports]
    span = (max(times) - min(times)).total_seconds() / 3600.0
    return _clamp(1 - span / (2 * window_hours))


def symptom_agreement(reports: list[ReportPoint]) -> float:
    n = len(reports)
    sym = Counter(s for r in reports for s in (r.symptoms & DRAINAGE_SYMPTOMS))
    top_share = (max(sym.values()) / n) if sym else 0.0
    groups = Counter(category_group(r.category) for r in reports)
    group_share = max(groups.values()) / n
    return _clamp(0.5 * top_share + 0.5 * group_share)


def data_quality(reports: list[ReportPoint]) -> float:
    vals = [0.5 * r.location_confidence + 0.5 * r.extraction_confidence for r in reports]
    return _clamp(sum(vals) / len(vals))


def network_plausibility(condition: str, utilisation: float, mean_hops: float, max_hops: int) -> float:
    """0.4 synthetic condition + 0.4 capacity pressure (utilisation 0.5 -> 0, 1.0 -> 1) + 0.2 proximity."""
    cond = CONDITION_SIGNAL.get(condition, 0.2)
    pressure = _clamp((utilisation - 0.5) / 0.5)
    proximity = _clamp(1 - (mean_hops - 1) / max(1, max_hops))
    return _clamp(0.4 * cond + 0.4 * pressure + 0.2 * proximity)


def coverage(supporting: int, total_matched: int, saturation: int) -> float:
    """Fraction of matched nodes sharing the candidate, damped when the absolute count is small."""
    if total_matched == 0:
        return 0.0
    return _clamp((supporting / total_matched) * min(1.0, supporting / saturation))


def combine(components: dict[str, float], capped_low: bool = False) -> EvidenceScore:
    contributions = {k: round(WEIGHTS[k] * _clamp(components[k]), 2) for k in WEIGHTS}
    total = int(round(sum(contributions.values())))
    if capped_low:
        total = min(total, LOW_MAX)
    return EvidenceScore(
        components={k: round(_clamp(v), 3) for k, v in components.items()},
        contributions=contributions,
        total=total,
        level=evidence_level(total),
    )


def _base_components(reports: list[ReportPoint], params: AnalysisParams) -> dict[str, float]:
    return {
        "spatial_cohesion": spatial_cohesion(reports, params.cluster_radius_m),
        "temporal_cohesion": temporal_cohesion(reports, params.cluster_window_hours),
        "symptom_agreement": symptom_agreement(reports),
        "data_quality": data_quality(reports),
    }


# ------------------------------------------------------------------ cluster analysis
def analyse_cluster(
    graph: nx.DiGraph,
    reports: list[ReportPoint],
    report_nodes: dict[str, str | None],
    params: AnalysisParams,
) -> ClusterAnalysis:
    """Pick the best shared candidate for one cluster and score it.

    ``report_nodes`` maps report id -> snapped node id (or None when unmatched).
    """
    base = _base_components(reports, params)
    matched = {n for n in (report_nodes.get(r.id) for r in reports) if n}
    result = ClusterAnalysis()

    scored: list[tuple[int, float, str, CandidateEdge, EvidenceScore]] = []
    for cand in find_candidate_edges(graph, matched, params.max_hops, params.min_supporting_nodes):
        info: EdgeInfo = next(
            d["info"] for _u, _v, d in graph.edges(data=True) if d["id"] == cand.edge_id
        )
        comps = dict(base)
        comps["report_coverage"] = coverage(
            len(cand.supporting_nodes), len(matched), params.coverage_saturation_nodes
        )
        comps["network_plausibility"] = network_plausibility(
            info.condition, info.utilisation, cand.mean_hops, params.max_hops
        )
        ev = combine(comps)
        scored.append((ev.total, cand.mean_hops, cand.edge_id, cand, ev))
    scored.sort(key=lambda t: (-t[0], t[1], t[2]))

    result.ranked = [
        ("edge", s[2], s[3].supporting_nodes, s[0], round(s[1], 2)) for s in scored[:5]
    ]
    if scored:
        best = scored[0]
        result.candidate_edge_id = best[2]
        result.supporting_nodes = best[3].supporting_nodes
        result.evidence = best[4]
        return result

    # Fallback: several reports snapped to the very same node -> candidate node (inlet/manhole).
    per_node = Counter(n for n in (report_nodes.get(r.id) for r in reports) if n)
    shared = [(c, n) for n, c in per_node.items() if c >= 2]
    if shared:
        count, node_id = sorted(shared, key=lambda t: (-t[0], t[1]))[0]
        info_n: NodeInfo = graph.nodes[node_id]["info"]
        util = info_n.sample_flow_lps / info_n.capacity_lps if info_n.capacity_lps else 0.0
        comps = dict(base)
        comps["report_coverage"] = coverage(count, len(reports), params.coverage_saturation_nodes)
        comps["network_plausibility"] = network_plausibility(info_n.condition, util, 1.0, params.max_hops)
        result.candidate_node_id = node_id
        result.supporting_nodes = [node_id]
        result.evidence = combine(comps)
        result.ranked = [("node", node_id, [node_id], result.evidence.total, 0.0)]
        result.reason = (
            f"No shared downstream segment found; {count} reports are co-located at {node_id}, "
            "so the node itself is the candidate inspection point."
        )
        return result

    if not matched:
        result.reason = "No reports in this cluster could be matched to the drainage network."
    elif len(matched) < params.min_supporting_nodes:
        result.reason = (
            f"Fewer than {params.min_supporting_nodes} distinct drainage nodes matched; "
            "a shared bottleneck cannot be inferred."
        )
    else:
        result.reason = (
            f"No segment within {params.max_hops} downstream hops is shared by "
            f"{params.min_supporting_nodes} or more report locations."
        )
    comps = dict(base)
    comps["report_coverage"] = 0.0
    comps["network_plausibility"] = 0.0
    # With no shared network element the pattern is spatial only: cap the evidence at "low".
    result.evidence = combine(comps, capped_low=True)
    result.supporting_nodes = sorted(matched)
    return result
