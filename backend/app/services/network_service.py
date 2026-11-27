"""Drainage-network graph helpers (pure functions) and DB-backed network responses.

Edges are directed in the ASSUMED flow direction: from_node (upstream) -> to_node (downstream).
All values are synthetic.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import networkx as nx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.seed import city_blocks
from app.models.network import DrainEdge, DrainNode
from app.schemas.network import (
    BlockOut,
    CatchmentOut,
    EdgeDetail,
    EdgeOut,
    LandmarkOut,
    NetworkOut,
    NodeDetail,
    NodeOut,
    RoadOut,
    WaterFeatureOut,
)

_BLOCKS = city_blocks()  # deterministic synthetic surface context, computed once

DATA_LABEL = "SIMULATED DEMO DATA"
AREA_NAME = "Demo Ward - Synthetic Drainage Network"
FLOW_NOTE = (
    "Edges point from upstream to downstream (assumed flow direction). "
    "A restriction on a downstream segment can back water up into the nodes upstream of it."
)
SIMULATION_NOTE = (
    "Illustrative network simulation using synthetic data; not a hydraulic forecast."
)


@dataclass(frozen=True)
class NodeInfo:
    id: str
    label: str
    x: float
    y: float
    node_type: str = "junction"
    capacity_lps: float = 0.0
    sample_flow_lps: float = 0.0
    condition: str = "normal"


@dataclass(frozen=True)
class EdgeInfo:
    id: str
    from_id: str
    to_id: str
    length_m: float = 0.0
    capacity_lps: float = 0.0
    sample_flow_lps: float = 0.0
    condition: str = "normal"

    @property
    def utilisation(self) -> float:
        return self.sample_flow_lps / self.capacity_lps if self.capacity_lps else 0.0


# ---------------------------------------------------------------- pure graph helpers
def build_graph(nodes: list[NodeInfo], edges: list[EdgeInfo]) -> nx.DiGraph:
    graph = nx.DiGraph()
    for n in nodes:
        graph.add_node(n.id, info=n)
    for e in edges:
        graph.add_edge(e.from_id, e.to_id, id=e.id, info=e)
    return graph


def edge_by_id(graph: nx.DiGraph, edge_id: str) -> EdgeInfo | None:
    for _u, _v, data in graph.edges(data=True):
        if data["id"] == edge_id:
            return data["info"]
    return None


def snap_to_node(
    x: float, y: float, nodes: list[NodeInfo], threshold_m: float
) -> tuple[str | None, float | None]:
    """Nearest node within ``threshold_m``; never silently snaps to a distant node.

    Returns ``(None, nearest_distance)`` when the nearest node is beyond the threshold.
    """
    best_id: str | None = None
    best = math.inf
    for n in nodes:
        d = math.hypot(n.x - x, n.y - y)
        if d < best or (d == best and best_id is not None and n.id < best_id):
            best, best_id = d, n.id
    if best_id is None:
        return None, None
    if best > threshold_m:
        return None, round(best, 1)
    return best_id, round(best, 1)


def reachable_edges(graph: nx.DiGraph, start: str, max_hops: int) -> dict[str, int]:
    """Edges reachable by following flow direction from ``start`` within ``max_hops`` edges.

    The value is the hop count: 1 for an edge leaving ``start`` directly.
    """
    if start not in graph or max_hops < 1:
        return {}
    dist = nx.single_source_shortest_path_length(graph, start, cutoff=max_hops - 1)
    hops: dict[str, int] = {}
    for u, d in dist.items():
        for _u, _v, data in graph.out_edges(u, data=True):
            eid = data["id"]
            hops[eid] = min(hops.get(eid, 10**9), d + 1)
    return hops


def upstream_catchment(graph: nx.DiGraph, edge_id: str) -> list[str]:
    """Nodes whose water must pass through the edge: ancestors of its upstream end + that end."""
    info = edge_by_id(graph, edge_id)
    if info is None:
        return []
    return sorted(nx.ancestors(graph, info.from_id) | {info.from_id})


def downstream_nodes(graph: nx.DiGraph, edge_id: str) -> list[str]:
    """Nodes that receive flow leaving the edge (normal-flow connectivity, NOT backwater)."""
    info = edge_by_id(graph, edge_id)
    if info is None:
        return []
    return sorted(nx.descendants(graph, info.to_id) | {info.to_id})


# ---------------------------------------------------------------- DB-backed responses
def load_network(db: Session) -> tuple[list[DrainNode], list[DrainEdge]]:
    nodes = list(db.scalars(select(DrainNode).order_by(DrainNode.id)))
    edges = list(db.scalars(select(DrainEdge).order_by(DrainEdge.id)))
    return nodes, edges


def to_node_info(n: DrainNode) -> NodeInfo:
    return NodeInfo(
        n.id, n.label, n.x, n.y, n.node_type, n.capacity_lps, n.sample_flow_lps, n.condition
    )


def to_edge_info(e: DrainEdge) -> EdgeInfo:
    return EdgeInfo(
        e.id, e.from_node_id, e.to_node_id, e.length_m, e.capacity_lps, e.sample_flow_lps,
        e.condition,
    )


def node_out(n: DrainNode, report_ids: list[str] | None = None) -> NodeOut:
    return NodeOut(
        id=n.id, label=n.label, x=n.x, y=n.y, z=n.z, node_type=n.node_type,  # type: ignore[arg-type]
        elevation_m=n.elevation_m, capacity_lps=n.capacity_lps,
        sample_flow_lps=n.sample_flow_lps, condition=n.condition,  # type: ignore[arg-type]
        catchment=n.catchment, report_ids=report_ids or [],
    )


def edge_out(e: DrainEdge) -> EdgeOut:
    return EdgeOut(
        id=e.id, from_node_id=e.from_node_id, to_node_id=e.to_node_id, length_m=e.length_m,
        capacity_lps=e.capacity_lps, sample_flow_lps=e.sample_flow_lps,
        condition=e.condition,  # type: ignore[arg-type]
        utilisation=round(e.sample_flow_lps / e.capacity_lps, 3) if e.capacity_lps else 0.0,
    )


def reports_by_node(db: Session, snap_threshold_m: float) -> dict[str, list[str]]:
    """Report ids snapped to each node (rejected reports excluded)."""
    from app.models.report import Report

    nodes, _ = load_network(db)
    infos = [to_node_info(n) for n in nodes]
    mapping: dict[str, list[str]] = {}
    for r in db.scalars(select(Report).where(Report.status != "rejected").order_by(Report.id)):
        if r.x is None or r.y is None:
            continue
        node_id, _d = snap_to_node(r.x, r.y, infos, snap_threshold_m)
        if node_id:
            mapping.setdefault(node_id, []).append(r.id)
    return mapping


def get_network(db: Session, snap_threshold_m: float) -> NetworkOut:
    from app.core.seed import CATCHMENT_NAMES, LANDMARKS, ROADS, WATER_FEATURES

    nodes, edges = load_network(db)
    mapping = reports_by_node(db, snap_threshold_m)
    xs = [n.x for n in nodes] or [0.0]
    ys = [n.y for n in nodes] or [0.0]
    catch: dict[str, list[str]] = {}
    for n in nodes:
        catch.setdefault(n.catchment, []).append(n.id)
    return NetworkOut(
        area_name=AREA_NAME,
        synthetic=True,
        data_label=DATA_LABEL,
        flow_direction_note=FLOW_NOTE,
        simulation_note=SIMULATION_NOTE,
        bounds={"min_x": min(xs) - 150, "max_x": max(xs) + 150,
                "min_y": min(ys) - 150, "max_y": max(ys) + 150},
        nodes=[node_out(n, mapping.get(n.id, [])) for n in nodes],
        edges=[edge_out(e) for e in edges],
        catchments=[
            CatchmentOut(id=cid, name=CATCHMENT_NAMES.get(cid, cid), node_ids=ids)
            for cid, ids in sorted(catch.items())
        ],
        roads=[RoadOut(name=name, points=pts) for name, pts in ROADS],
        blocks=[
            BlockOut(id=i, x=x, y=y, width=w, depth=d, height_m=h) for i, x, y, w, d, h in _BLOCKS
        ],
        landmarks=[LandmarkOut(name=n, kind=k, x=x, y=y) for n, k, x, y in LANDMARKS],
        water=[WaterFeatureOut(name=n, kind=k, points=p) for n, k, p in WATER_FEATURES],  # type: ignore[arg-type]
    )


def _graph_from_db(db: Session) -> nx.DiGraph:
    nodes, edges = load_network(db)
    return build_graph([to_node_info(n) for n in nodes], [to_edge_info(e) for e in edges])


def get_node_detail(db: Session, node_id: str, snap_threshold_m: float) -> NodeDetail | None:
    node = db.get(DrainNode, node_id)
    if node is None:
        return None
    _, edges = load_network(db)
    mapping = reports_by_node(db, snap_threshold_m)
    ids = mapping.get(node_id, [])
    return NodeDetail(
        node=node_out(node, ids),
        incoming_edges=[edge_out(e) for e in edges if e.to_node_id == node_id],
        outgoing_edges=[edge_out(e) for e in edges if e.from_node_id == node_id],
        report_ids=ids,
    )


def get_edge_detail(db: Session, edge_id: str, snap_threshold_m: float) -> EdgeDetail | None:
    edge = db.get(DrainEdge, edge_id)
    if edge is None:
        return None
    graph = _graph_from_db(db)
    mapping = reports_by_node(db, snap_threshold_m)
    frm = db.get(DrainNode, edge.from_node_id)
    to = db.get(DrainNode, edge.to_node_id)
    return EdgeDetail(
        edge=edge_out(edge),
        from_node=node_out(frm, mapping.get(frm.id, [])),  # type: ignore[union-attr]
        to_node=node_out(to, mapping.get(to.id, [])),  # type: ignore[union-attr]
        upstream_node_ids=upstream_catchment(graph, edge_id),
        downstream_node_ids=downstream_nodes(graph, edge_id),
    )
