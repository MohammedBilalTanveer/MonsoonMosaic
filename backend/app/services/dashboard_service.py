"""Dashboard summary: every number is computed from current database contents."""
from __future__ import annotations

from collections import Counter
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.cluster import FindingReview
from app.models.inspection import CLOSED_STATUSES, InspectionTask
from app.models.report import Report
from app.schemas.analysis import Finding
from app.schemas.dashboard import (
    Activity,
    ClusterActivity,
    DashboardSummary,
    DayCount,
    DecisionActivity,
    Kpis,
    Operations,
    TopCandidate,
)
from app.schemas.report import ReportOut
from app.services import analysis_service

INACTIVE = ("rejected", "resolved")
AWAITING = ("new", "needs_inspection")
RECENT_LIMIT = 8
TOP_LIMIT = 5
ACTIVITY_LIMIT = 6
DAYS = 7


def _cluster_activity(f: Finding) -> ClusterActivity:
    return ClusterActivity(
        cluster_id=f.cluster_id, signature=f.signature, candidate_edge_id=f.candidate_edge_id,
        candidate_node_id=f.candidate_node_id, report_count=len(f.report_ids), area_label=f.area_label,
        end_time=f.end_time, evidence_score=f.evidence_score, evidence_level=f.evidence_level,
        priority_label=f.priority.label, verification_status=f.verification_status,
    )


def build_summary(db: Session) -> DashboardSummary:
    reports = list(db.scalars(select(Report).order_by(Report.created_at.desc(), Report.id.desc())))
    analysis = analysis_service.get_latest(db)
    active = [f for f in analysis.clusters if f.verification_status not in INACTIVE]
    with_candidate = [f for f in active if f.candidate_edge_id or f.candidate_node_id]
    tasks = list(db.scalars(select(InspectionTask).order_by(InspectionTask.updated_at.desc())))
    reviews = list(db.scalars(select(FindingReview).order_by(FindingReview.updated_at.desc())))

    now = utcnow()
    today = now.date()
    per_day = Counter(r.created_at.date() for r in reports)
    by_day = [
        DayCount(date=(today - timedelta(days=i)).isoformat(), count=per_day.get(today - timedelta(days=i), 0))
        for i in range(DAYS - 1, -1, -1)
    ]
    top = sorted(with_candidate, key=lambda f: (-f.priority.score, -f.evidence_score))[:TOP_LIMIT]

    live = {f.signature: f.cluster_id for f in analysis.clusters}
    decisions = [
        DecisionActivity(kind="review", signature=r.signature, cluster_id=live.get(r.signature),
                         status=r.status, note=r.note, updated_at=r.updated_at)
        for r in reviews if r.status != "new"
    ] + [
        DecisionActivity(kind="inspection", signature=t.finding_signature, cluster_id=live.get(t.finding_signature),
                         task_id=t.id, status=t.status, note=t.notes, updated_at=t.updated_at)
        for t in tasks
    ]
    decisions.sort(key=lambda d: d.updated_at, reverse=True)

    awaiting = [f for f in analysis.clusters if f.verification_status in AWAITING]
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
        operations=Operations(
            reports_last_6h=sum(1 for r in reports if r.created_at >= now - timedelta(hours=6)),
            reports_last_24h=sum(1 for r in reports if r.created_at >= now - timedelta(hours=24)),
            located_reports=sum(1 for r in reports if r.x is not None and r.y is not None),
            unclustered_reports=len(analysis.isolated),
            flagged_individual_reports=sum(1 for i in analysis.isolated if i.flagged),
            high_evidence_findings=sum(1 for f in active if f.evidence_level == "high"),
            awaiting_verification=len(awaiting),
            open_inspections=sum(1 for t in tasks if t.status not in CLOSED_STATUSES),
            completed_inspections=sum(1 for t in tasks if t.status == "completed"),
        ),
        activity=Activity(
            recent_clusters=[_cluster_activity(f) for f in sorted(analysis.clusters, key=lambda f: f.end_time, reverse=True)[:ACTIVITY_LIMIT]],
            awaiting_verification=[_cluster_activity(f) for f in awaiting[:ACTIVITY_LIMIT]],
            latest_decisions=decisions[:ACTIVITY_LIMIT],
        ),
    )
