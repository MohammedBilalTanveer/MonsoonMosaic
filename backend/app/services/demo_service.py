"""Seed and reset the bundled SYNTHETIC demo dataset. Touches only this app's own tables."""
from __future__ import annotations

import math
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core import seed
from app.core.database import utcnow
from app.models.cluster import AnalysisRun, AppMeta, FindingReview
from app.models.inspection import InspectionTask
from app.models.network import DrainEdge, DrainNode
from app.models.report import Report
from app.services import analysis_service
from app.services import extraction_service as ex

SEED_FLAG = "demo_seeded"


def is_demo_seeded(db: Session) -> bool:
    return db.get(AppMeta, SEED_FLAG) is not None


def _insert(db: Session) -> None:
    now = utcnow()
    node_pos = {n.id: (n.x, n.y) for n in seed.NODES}
    for n in seed.NODES:
        db.add(DrainNode(
            id=n.id, label=n.label, x=n.x, y=n.y, z=round(n.elevation_m - 10.0, 2),
            node_type=n.node_type, elevation_m=n.elevation_m, capacity_lps=n.capacity_lps,
            sample_flow_lps=n.sample_flow_lps, condition=n.condition, catchment=n.catchment,
        ))
    db.flush()
    for e in seed.EDGES:
        (x1, y1), (x2, y2) = node_pos[e.from_id], node_pos[e.to_id]
        db.add(DrainEdge(
            id=e.id, from_node_id=e.from_id, to_node_id=e.to_id,
            length_m=round(math.hypot(x2 - x1, y2 - y1), 1), capacity_lps=e.capacity_lps,
            sample_flow_lps=e.sample_flow_lps, condition=e.condition,
        ))
    for r in seed.REPORTS:
        extracted = ex.extract_report(r.text, r.language)
        created = now - timedelta(hours=r.hours_ago)
        db.add(Report(
            id=r.id, raw_transcript=r.text, normalized_text=extracted.normalized_text,
            language=r.language, category=r.category, severity=r.severity,
            symptoms=list(r.symptoms), location_label=r.label, x=r.x, y=r.y,
            location_source="seeded" if r.x is not None else "manual",
            location_confidence=r.location_confidence,
            extraction_method="local_rules", extraction_confidence=extracted.confidence,
            status=r.status, created_at=created, updated_at=created,
        ))
    db.merge(AppMeta(key=SEED_FLAG, value="true"))
    db.commit()
    analysis_service.run_analysis(db)


def seed_if_empty(db: Session) -> bool:
    """Seed once. A normal restart never duplicates the sample reports."""
    if is_demo_seeded(db):
        return False
    if db.scalar(select(Report.id).limit(1)) is not None:
        return False  # user data already present; do not mix demo records into it
    _insert(db)
    return True


def reset_demo(db: Session) -> None:
    """Restore the bundled synthetic scenario (replaces this app's own report/network rows)."""
    for model in (InspectionTask, FindingReview, AnalysisRun, Report, DrainEdge, DrainNode, AppMeta):
        db.execute(delete(model))
    db.commit()
    _insert(db)
