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
    data_label: str = "SIMULATED DEMO DATA"


class HealthOut(BaseModel):
    status: str
    database: str
    optional_ai: str
    optional_ai_message: str
    demo_data: bool
