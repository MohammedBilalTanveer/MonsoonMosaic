"""Inspection tasks created from findings.

A task is a SNAPSHOT of a finding at creation time (candidate, priority, evidence, supporting
reports) so it stays readable if the analysis changes later. The live verification decision is
still the finding review (``FindingReview``), keyed by the same signature. Creating, assigning or
completing a task never marks a suspected issue as verified.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UTCDateTime, utcnow

TASK_STATUSES = ("open", "assigned", "in_progress", "completed", "cancelled")
CLOSED_STATUSES = ("completed", "cancelled")


class InspectionTask(Base):
    __tablename__ = "inspection_tasks"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    finding_signature: Mapped[str] = mapped_column(String(64), index=True)
    cluster_id_at_creation: Mapped[str] = mapped_column(String(16))
    candidate_edge_id: Mapped[str | None] = mapped_column(String(16), nullable=True)
    candidate_node_id: Mapped[str | None] = mapped_column(String(16), nullable=True)
    location_label: Mapped[str] = mapped_column(String(160), default="")
    x: Mapped[float] = mapped_column(Float)
    y: Mapped[float] = mapped_column(Float)
    priority_score: Mapped[int] = mapped_column(Integer)
    priority_label: Mapped[str] = mapped_column(String(24))
    evidence_score: Mapped[int] = mapped_column(Integer)
    evidence_level: Mapped[str] = mapped_column(String(8))
    evidence_summary: Mapped[str] = mapped_column(Text)
    supporting_report_ids: Mapped[list] = mapped_column(JSON, default=list)
    suggested_action: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    team: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
