from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

EvidenceLevel = Literal["low", "medium", "high"]
FindingStatus = Literal["new", "needs_inspection", "verified", "rejected", "resolved"]
PriorityLabel = Literal["Urgent review", "High", "Medium", "Routine review"]
MatchStatus = Literal["matched", "unmatched_to_network", "no_location"]
IsolationReason = Literal[
    "no_compatible_neighbours", "no_location", "unmatched_to_network"
]


class ReportMatch(BaseModel):
    report_id: str
    node_id: str | None
    snap_distance_m: float | None
    status: MatchStatus


class ReportLink(BaseModel):
    """Why two reports were connected in the similarity graph."""

    report_a: str
    report_b: str
    distance_m: float
    time_gap_hours: float
    compatibility: str


class PriorityFactor(BaseModel):
    name: str
    value: float  # normalised 0..1
    weight: float
    contribution: float  # points
    detail: str


class PriorityResult(BaseModel):
    score: int
    label: PriorityLabel
    factors: list[PriorityFactor]
    rule: str


class CandidateScore(BaseModel):
    """A ranked alternative considered for a cluster."""

    kind: Literal["edge", "node"]
    id: str
    supporting_node_ids: list[str]
    evidence_score: int
    mean_hops: float


class Finding(BaseModel):
    cluster_id: str
    signature: str
    report_ids: list[str]
    matched_node_ids: list[str]
    report_matches: list[ReportMatch]
    links: list[ReportLink]
    centroid_x: float
    centroid_y: float
    radius_m: float
    area_label: str
    start_time: datetime
    end_time: datetime
    dominant_category: str
    common_symptoms: list[str]
    candidate_edge_id: str | None
    candidate_node_id: str | None
    supporting_node_ids: list[str]
    candidates: list[CandidateScore]
    evidence_score: int
    evidence_level: EvidenceLevel
    evidence_breakdown: dict[str, float]  # raw 0..1 components
    evidence_weights: dict[str, float]  # points available per component
    evidence_contributions: dict[str, float]  # weighted points
    upstream_catchment_node_ids: list[str]
    downstream_node_ids: list[str]
    explanation: str
    recommended_action: str
    no_bottleneck_reason: str | None
    priority: PriorityResult
    verification_status: FindingStatus = "new"
    review_note: str | None = None
    reviewed_at: datetime | None = None


class IsolatedReport(BaseModel):
    report_id: str
    reason: IsolationReason
    matched_node_id: str | None
    snap_distance_m: float | None
    severity: int
    priority: PriorityResult
    flagged: bool = False  # lone high-severity report worth an isolated inspection


class AnalysisSummary(BaseModel):
    reports_considered: int
    reports_excluded: int
    clusters: int
    with_candidate: int
    isolated: int
    unmatched_to_network: int
    without_location: int


class AnalysisResult(BaseModel):
    status: Literal["ok", "analysis_not_run"] = "ok"
    generated_at: datetime | None = None
    analysis_version: str | None = None
    params: dict[str, float | int] = Field(default_factory=dict)
    summary: AnalysisSummary | None = None
    clusters: list[Finding] = Field(default_factory=list)
    isolated: list[IsolatedReport] = Field(default_factory=list)
    stale: bool = False
    disclaimer: str = (
        "Suspected bottlenecks are unverified hypotheses from a heuristic analysis of simulated "
        "data. Evidence scores are ranking aids, not probabilities. A field inspection is "
        "required before treating any suspected cause as fact."
    )


class AnalysisRunRequest(BaseModel):
    hours: float | None = Field(default=None, gt=0, le=24 * 365)


class FindingReviewRequest(BaseModel):
    status: FindingStatus
    note: str | None = Field(default=None, max_length=2000)
