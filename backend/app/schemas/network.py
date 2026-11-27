from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

Condition = Literal["normal", "constrained", "suspected_blocked"]
NodeType = Literal["junction", "inlet", "manhole", "outfall"]


class NodeOut(BaseModel):
    id: str
    label: str
    x: float
    y: float
    z: float
    node_type: NodeType
    elevation_m: float
    capacity_lps: float
    sample_flow_lps: float
    condition: Condition
    catchment: str
    report_ids: list[str] = []


class EdgeOut(BaseModel):
    id: str
    from_node_id: str
    to_node_id: str
    length_m: float
    capacity_lps: float
    sample_flow_lps: float
    condition: Condition
    utilisation: float  # sample_flow / capacity (synthetic)


class CatchmentOut(BaseModel):
    id: str
    name: str
    node_ids: list[str]


class RoadOut(BaseModel):
    name: str
    points: list[tuple[float, float]]


class BlockOut(BaseModel):
    """Synthetic city block (surface context only)."""

    id: str
    x: float
    y: float
    width: float
    depth: float
    height_m: float


class LandmarkOut(BaseModel):
    name: str
    kind: str
    x: float
    y: float


class WaterFeatureOut(BaseModel):
    name: str
    kind: Literal["lake", "canal"]
    points: list[tuple[float, float]]


class NetworkOut(BaseModel):
    area_name: str
    synthetic: bool
    data_label: str
    flow_direction_note: str
    simulation_note: str
    bounds: dict[str, float]
    nodes: list[NodeOut]
    edges: list[EdgeOut]
    catchments: list[CatchmentOut]
    roads: list[RoadOut]
    # Surface context shared by the 2D map and the 3D scene (same coordinate frame, synthetic).
    blocks: list[BlockOut] = []
    landmarks: list[LandmarkOut] = []
    water: list[WaterFeatureOut] = []


class NodeDetail(BaseModel):
    node: NodeOut
    incoming_edges: list[EdgeOut]
    outgoing_edges: list[EdgeOut]
    report_ids: list[str]
    synthetic: bool = True


class EdgeDetail(BaseModel):
    edge: EdgeOut
    from_node: NodeOut
    to_node: NodeOut
    upstream_node_ids: list[str]
    downstream_node_ids: list[str]
    synthetic: bool = True
