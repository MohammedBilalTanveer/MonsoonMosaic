from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.schemas.report import ReportOut


class Kpis(BaseModel):
    total_reports: int
    awaiting_review: int
    active_clusters: int
    candidate_inspection_points: int


class TopCandidate(BaseModel):
    cluster_id: str
    candidate_edge_id: str | None
    candidate_node_id: str | None
    evidence_score: int
    evidence_level: str
    priority_label: str
    priority_score: int
    report_count: int
    area_label: str
    verification_status: str


class DayCount(BaseModel):
    date: str
    count: int


class Operations(BaseModel):
    """Operational metrics, all computed from the database and the latest stored analysis."""

    reports_last_6h: int
    reports_last_24h: int
    located_reports: int
    unclustered_reports: int
    flagged_individual_reports: int
    high_evidence_findings: int
    awaiting_verification: int
    open_inspections: int
    completed_inspections: int


class ClusterActivity(BaseModel):
    cluster_id: str
    signature: str
    candidate_edge_id: str | None
    candidate_node_id: str | None
    report_count: int
    area_label: str
    end_time: datetime
    evidence_score: int
    evidence_level: str
    priority_label: str
    verification_status: str


class DecisionActivity(BaseModel):
    kind: str  # "review" | "inspection"
    signature: str
    cluster_id: str | None
    task_id: str | None = None
    status: str
    note: str | None
    updated_at: datetime


class Activity(BaseModel):
    recent_clusters: list[ClusterActivity]
    awaiting_verification: list[ClusterActivity]
    latest_decisions: list[DecisionActivity]


class DashboardSummary(BaseModel):
    kpis: Kpis
    category_counts: dict[str, int]
    status_counts: dict[str, int]
    severity_counts: dict[str, int]
    reports_by_day: list[DayCount]
    recent_reports: list[ReportOut]
    top_candidates: list[TopCandidate]
    insight: str | None
    latest_analysis_at: datetime | None
    analysis_stale: bool
    operations: Operations
    activity: Activity
    data_label: str = "SIMULATED DEMO DATA"


class HealthOut(BaseModel):
    status: str
    database: str
    optional_ai: str
    optional_ai_message: str
    demo_data: bool
