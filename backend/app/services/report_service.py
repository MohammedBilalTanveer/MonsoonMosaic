"""Save, query and update reports. User-confirmed values always win over heuristic suggestions."""
from __future__ import annotations

import re
from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.network import DrainNode
from app.models.report import Report
from app.schemas.report import ReportCreate, ReportPatch
from app.services import extraction_service as ex


def gazetteer(db: Session) -> dict[str, tuple[float, float, str]]:
    """Synthetic node id -> (x, y, label), used for local landmark suggestions."""
    return {n.id: (n.x, n.y, n.label) for n in db.scalars(select(DrainNode))}


def next_report_id(db: Session) -> str:
    ids = db.scalars(select(Report.id)).all()
    nums = [int(m.group(1)) for i in ids if (m := re.fullmatch(r"R-(\d+)", i))]
    return f"R-{(max(nums) + 1 if nums else 1):03d}"


def create_report(db: Session, payload: ReportCreate) -> Report:
    suggestion = ex.extract_report(
        payload.raw_transcript, payload.language, payload.location_label or None, gazetteer(db)
    )
    category = payload.category or suggestion.category
    severity = payload.severity or suggestion.severity
    symptoms = payload.symptoms if payload.symptoms is not None else suggestion.symptoms
    overridden = (payload.category not in (None, suggestion.category)) or (
        payload.severity not in (None, suggestion.severity)
    )

    has_point = payload.x is not None and payload.y is not None
    if (payload.x is None) != (payload.y is None):
        raise ValueError("Provide both x and y, or neither")
    if has_point:
        loc_conf = {"gps": 0.9, "map_selection": 0.8}.get(payload.location_source, 0.6)
    else:
        loc_conf = 0.0

    now = utcnow()
    report = Report(
        id=next_report_id(db),
        raw_transcript=payload.raw_transcript,
        normalized_text=suggestion.normalized_text,
        language=payload.language,
        category=category,
        severity=severity,
        symptoms=list(symptoms),
        location_label=payload.location_label.strip(),
        x=payload.x,
        y=payload.y,
        location_source=payload.location_source,
        location_confidence=loc_conf,
        extraction_method="manual" if overridden else ex.EXTRACTION_METHOD,
        extraction_confidence=suggestion.confidence,
        status="new",
        created_at=now,
        updated_at=now,
    )
    db.add(report)
    db.commit()
    return report


def list_reports(
    db: Session,
    *,
    status: str | None = None,
    category: str | None = None,
    severity: int | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    search: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Report], int]:
    stmt = select(Report)
    if status:
        stmt = stmt.where(Report.status == status)
    if category:
        stmt = stmt.where(Report.category == category)
    if severity:
        stmt = stmt.where(Report.severity == severity)
    if since:
        stmt = stmt.where(Report.created_at >= since)
    if until:
        stmt = stmt.where(Report.created_at <= until)
    if search:
        like = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Report.raw_transcript).like(like),
                func.lower(Report.location_label).like(like),
                func.lower(Report.id).like(like),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Report.created_at.desc(), Report.id.desc()).limit(limit).offset(offset)
    ).all()
    return list(rows), total


def update_report(db: Session, report: Report, patch: ReportPatch) -> Report:
    data = patch.model_dump(exclude_unset=True)
    if ("x" in data) != ("y" in data):
        raise ValueError("Provide both x and y when changing the location")
    for key, value in data.items():
        setattr(report, key, value)
    if "x" in data and data["x"] is not None:
        report.location_source = "map_selection"
        report.location_confidence = max(report.location_confidence, 0.8)
    if "category" in data or "severity" in data:
        report.extraction_method = "manual"
    report.updated_at = utcnow()
    db.commit()
    return report
