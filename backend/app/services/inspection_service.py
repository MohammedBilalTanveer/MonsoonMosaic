"""Turn a finding into an inspection task, and track the task.

Rules:
* A task snapshots the finding (candidate, priority, evidence, supporting reports).
* Only one open task per finding signature at a time.
* Creating a task moves an *unreviewed* finding to "needs_inspection" through the existing review
  store. Nothing here ever sets a finding to "verified": that stays a human decision.
"""
from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.cluster import FindingReview
from app.models.inspection import CLOSED_STATUSES, InspectionTask
from app.models.network import DrainEdge, DrainNode
from app.schemas.analysis import Finding
from app.schemas.inspection import DEMO_TEAMS, InspectionPatch, InspectionTaskOut
from app.services import analysis_service


class TaskConflict(Exception):
    """An open task already exists for this finding."""


class UnknownTeam(ValueError):
    pass


def _next_id(db: Session) -> str:
    nums = [int(m.group(1)) for i in db.scalars(select(InspectionTask.id)) if (m := re.fullmatch(r"IT-(\d+)", i))]
    return f"IT-{(max(nums) + 1 if nums else 1):03d}"


def _check_team(team: str | None) -> str | None:
    if team in (None, ""):
        return None
    if team not in DEMO_TEAMS:
        raise UnknownTeam(f"Unknown team. Choose one of: {', '.join(DEMO_TEAMS)}")
    return team


def evidence_summary(f: Finding) -> str:
    top = sorted(f.evidence_contributions.items(), key=lambda kv: -kv[1])[:3]
    parts = ", ".join(f"{k.replace('_', ' ')} {v:.0f}/{f.evidence_weights.get(k, 0):.0f}" for k, v in top)
    span_h = (f.end_time - f.start_time).total_seconds() / 3600
    return (
        f"{len(f.report_ids)} reports within {span_h:.1f} h around {f.area_label}; heuristic evidence "
        f"{f.evidence_score}/100 ({f.evidence_level}). Strongest components: {parts}. "
        "Not a probability; unverified until inspected."
    )


def _location(db: Session, f: Finding) -> tuple[str, float, float]:
    """Where a crew goes: the candidate pipe's midpoint, else the candidate node, else the cluster centre."""
    if f.candidate_edge_id:
        edge = db.get(DrainEdge, f.candidate_edge_id)
        a = db.get(DrainNode, edge.from_node_id) if edge else None
        b = db.get(DrainNode, edge.to_node_id) if edge else None
        if edge and a and b:
            return (f"Pipe {edge.id} between {a.id} {a.label} and {b.id} {b.label}",
                    round((a.x + b.x) / 2, 1), round((a.y + b.y) / 2, 1))
    if f.candidate_node_id:
        node = db.get(DrainNode, f.candidate_node_id)
        if node:
            return f"{node.id} {node.label}", node.x, node.y
    return f.area_label, f.centroid_x, f.centroid_y


def to_out(db: Session, task: InspectionTask, live: dict[str, str] | None = None,
           reviews: dict[str, str] | None = None) -> InspectionTaskOut:
    if live is None:
        live = {f.signature: f.cluster_id for f in analysis_service.get_latest(db).clusters}
    if reviews is None:
        rv = db.get(FindingReview, task.finding_signature)
        review_status = rv.status if rv else "new"
    else:
        review_status = reviews.get(task.finding_signature, "new")
    return InspectionTaskOut(
        id=task.id, finding_signature=task.finding_signature,
        cluster_id_at_creation=task.cluster_id_at_creation,
        current_cluster_id=live.get(task.finding_signature),
        candidate_edge_id=task.candidate_edge_id, candidate_node_id=task.candidate_node_id,
        location_label=task.location_label, x=task.x, y=task.y,
        priority_score=task.priority_score, priority_label=task.priority_label,
        evidence_score=task.evidence_score, evidence_level=task.evidence_level,
        evidence_summary=task.evidence_summary, supporting_report_ids=list(task.supporting_report_ids or []),
        suggested_action=task.suggested_action, status=task.status,  # type: ignore[arg-type]
        team=task.team, notes=task.notes, review_status=review_status,  # type: ignore[arg-type]
        created_at=task.created_at, updated_at=task.updated_at,
    )


def list_tasks(db: Session) -> list[InspectionTaskOut]:
    tasks = list(db.scalars(select(InspectionTask).order_by(InspectionTask.created_at.desc(), InspectionTask.id.desc())))
    live = {f.signature: f.cluster_id for f in analysis_service.get_latest(db).clusters}
    reviews = {r.signature: r.status for r in db.scalars(select(FindingReview))}
    return [to_out(db, t, live, reviews) for t in tasks]


def create_task(db: Session, cluster_id: str, team: str | None, notes: str | None) -> InspectionTaskOut | None:
    finding = analysis_service.get_cluster(db, cluster_id)
    if finding is None:
        return None
    team = _check_team(team)
    existing = db.scalars(
        select(InspectionTask).where(
            InspectionTask.finding_signature == finding.signature,
            InspectionTask.status.not_in(CLOSED_STATUSES),
        )
    ).first()
    if existing is not None:
        raise TaskConflict(f"Finding {cluster_id} already has an open inspection task ({existing.id}).")

    label, x, y = _location(db, finding)
    now = utcnow()
    task = InspectionTask(
        id=_next_id(db), finding_signature=finding.signature, cluster_id_at_creation=finding.cluster_id,
        candidate_edge_id=finding.candidate_edge_id, candidate_node_id=finding.candidate_node_id,
        location_label=label, x=x, y=y,
        priority_score=finding.priority.score, priority_label=finding.priority.label,
        evidence_score=finding.evidence_score, evidence_level=finding.evidence_level,
        evidence_summary=evidence_summary(finding), supporting_report_ids=list(finding.report_ids),
        suggested_action=finding.recommended_action,
        status="assigned" if team else "open", team=team, notes=(notes or None),
        created_at=now, updated_at=now,
    )
    db.add(task)

    # Use the existing review store: an unreviewed finding now needs inspection. Never "verified".
    review = db.get(FindingReview, finding.signature)
    if review is None:
        db.add(FindingReview(signature=finding.signature, status="needs_inspection",
                             note=f"Inspection task {task.id} created.", updated_at=now))
    elif review.status == "new":
        review.status, review.updated_at = "needs_inspection", now
    db.commit()
    return to_out(db, task)


def get_task(db: Session, task_id: str) -> InspectionTaskOut | None:
    task = db.get(InspectionTask, task_id)
    return to_out(db, task) if task else None


def update_task(db: Session, task_id: str, patch: InspectionPatch) -> InspectionTaskOut | None:
    task = db.get(InspectionTask, task_id)
    if task is None:
        return None
    data = patch.model_dump(exclude_unset=True)
    if "team" in data:
        task.team = _check_team(data["team"])
        if task.team and task.status == "open" and "status" not in data:
            task.status = "assigned"
    if "status" in data and data["status"] is not None:
        task.status = data["status"]
    if "notes" in data:
        task.notes = data["notes"] or None
    task.updated_at = utcnow()
    db.commit()
    return to_out(db, task)
