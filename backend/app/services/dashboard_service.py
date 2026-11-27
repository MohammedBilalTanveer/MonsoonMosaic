"""Dashboard summary: every number is computed from current database contents."""
from __future__ import annotations

from collections import Counter
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.report import Report
from app.schemas.dashboard import DashboardSummary, DayCount, Kpis, TopCandidate
from app.schemas.report import ReportOut
from app.services import analysis_service

INACTIVE = ("rejected", "resolved")
RECENT_LIMIT = 8
TOP_LIMIT = 5
DAYS = 7


def build_summary(db: Session) -> DashboardSummary:
    reports = list(db.scalars(select(Report).order_by(Report.created_at.desc(), Report.id.desc())))
    analysis = analysis_service.get_latest(db)
    active = [f for f in analysis.clusters if f.verification_status not in INACTIVE]
    with_candidate = [f for f in active if f.candidate_edge_id or f.candidate_node_id]

    today = utcnow().date()
    per_day = Counter(r.created_at.date() for r in reports)
    by_day = [
        DayCount(date=(today - timedelta(days=i)).isoformat(), count=per_day.get(today - timedelta(days=i), 0))
        for i in range(DAYS - 1, -1, -1)
    ]
    top = sorted(with_candidate, key=lambda f: (-f.priority.score, -f.evidence_score))[:TOP_LIMIT]
    return DashboardSummary(
        kpis=Kpis(
            total_reports=len(reports),
            awaiting_review=sum(1 for r in reports if r.status == "new"),
            active_clusters=len(active),
            candidate_inspection_points=len(with_candidate),
        ),
        category_counts=dict(Counter(r.category for r in reports)),
        status_counts=dict(Counter(r.status for r in reports)),
        severity_counts={str(k): v for k, v in sorted(Counter(r.severity for r in reports).items())},
        reports_by_day=by_day,
        recent_reports=[ReportOut.model_validate(r) for r in reports[:RECENT_LIMIT]],
        top_candidates=[
            TopCandidate(
                cluster_id=f.cluster_id, candidate_edge_id=f.candidate_edge_id,
                candidate_node_id=f.candidate_node_id, evidence_score=f.evidence_score,
                evidence_level=f.evidence_level, priority_label=f.priority.label,
                priority_score=f.priority.score, report_count=len(f.report_ids),
                area_label=f.area_label, verification_status=f.verification_status,
            )
            for f in top
        ],
        insight=top[0].explanation if top else None,
        latest_analysis_at=analysis.generated_at,
        analysis_stale=analysis.stale,
    )
