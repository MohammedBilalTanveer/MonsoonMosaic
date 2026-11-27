"""Step B of Hidden Pattern Discovery: group related reports.

Builds an undirected similarity graph (reports are vertices) and returns its connected
components. Two reports are linked only if ALL of these hold:

* spatial distance <= radius,
* time separation <= window,
* categories are identical / in a compatible group, or they share a drainage symptom.

Reports without a location are never placed in spatial clusters; they are returned separately.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime
from itertools import combinations

import networkx as nx

from app.services.keywords import DRAINAGE_SYMPTOMS

# Categories in the same group describe compatible symptoms.
CATEGORY_GROUPS = {
    "waterlogging": "standing",
    "slow_drainage": "standing",
    "blocked_inlet": "inlet",
    "overflow": "inlet",
}


@dataclass(frozen=True)
class ReportPoint:
    id: str
    category: str
    symptoms: frozenset[str]
    severity: int
    created_at: datetime
    x: float | None
    y: float | None
    location_confidence: float = 0.5
    extraction_confidence: float = 0.5

    @property
    def located(self) -> bool:
        return self.x is not None and self.y is not None


@dataclass
class ClusterLink:
    report_a: str
    report_b: str
    distance_m: float
    time_gap_hours: float
    compatibility: str


@dataclass
class Grouping:
    clusters: list[list[ReportPoint]] = field(default_factory=list)
    links: list[list[ClusterLink]] = field(default_factory=list)
    isolated: list[ReportPoint] = field(default_factory=list)
    no_location: list[ReportPoint] = field(default_factory=list)


def distance_m(a: ReportPoint, b: ReportPoint) -> float:
    return math.hypot(a.x - b.x, a.y - b.y)  # type: ignore[operator]


def time_gap_hours(a: ReportPoint, b: ReportPoint) -> float:
    return abs((a.created_at - b.created_at).total_seconds()) / 3600.0


def category_group(category: str) -> str:
    return CATEGORY_GROUPS.get(category, f"own:{category}")


def compatibility(a: ReportPoint, b: ReportPoint) -> str | None:
    """Return a short reason string if the reports are compatible, else None."""
    if a.category == b.category and a.category != "other":
        return f"same category ({a.category})"
    if category_group(a.category) == category_group(b.category) and a.category != "other":
        return f"compatible categories ({a.category} / {b.category})"
    shared = sorted((a.symptoms & b.symptoms) & DRAINAGE_SYMPTOMS)
    if shared:
        return "shared symptoms (" + ", ".join(shared) + ")"
    return None


def build_clusters(
    reports: list[ReportPoint], radius_m: float, window_hours: float
) -> Grouping:
    located = [r for r in reports if r.located]
    result = Grouping(no_location=[r for r in reports if not r.located])

    graph = nx.Graph()
    graph.add_nodes_from(r.id for r in located)
    by_id = {r.id: r for r in located}
    edge_info: dict[tuple[str, str], ClusterLink] = {}
    for a, b in combinations(sorted(located, key=lambda r: r.id), 2):
        d = distance_m(a, b)
        if d > radius_m:
            continue
        gap = time_gap_hours(a, b)
        if gap > window_hours:
            continue
        why = compatibility(a, b)
        if why is None:
            continue
        graph.add_edge(a.id, b.id)
        edge_info[(a.id, b.id)] = ClusterLink(a.id, b.id, round(d, 1), round(gap, 2), why)

    components = sorted(
        (sorted(c) for c in nx.connected_components(graph)),
        key=lambda ids: (-len(ids), ids[0]),
    )
    for ids in components:
        members = [by_id[i] for i in ids]
        if len(members) < 2:
            result.isolated.append(members[0])
            continue
        id_set = set(ids)
        result.clusters.append(members)
        result.links.append(
            [link for (a, b), link in sorted(edge_info.items()) if a in id_set and b in id_set]
        )
    result.isolated.sort(key=lambda r: r.id)
    return result
