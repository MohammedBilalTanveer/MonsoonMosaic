from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UTCDateTime, utcnow

CATEGORIES = ("waterlogging", "blocked_inlet", "overflow", "slow_drainage", "other")
STATUSES = ("new", "triaged", "needs_inspection", "verified", "rejected", "resolved")
LOCATION_SOURCES = ("manual", "map_selection", "seeded", "gps")
EXTRACTION_METHODS = ("local_rules", "manual", "optional_llm")


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    raw_transcript: Mapped[str] = mapped_column(Text)
    normalized_text: Mapped[str] = mapped_column(Text, default="")
    language: Mapped[str] = mapped_column(String(16), default="en-IN")
    category: Mapped[str] = mapped_column(String(24), default="other", index=True)
    severity: Mapped[int] = mapped_column(Integer, default=2, index=True)
    symptoms: Mapped[list] = mapped_column(JSON, default=list)
    location_label: Mapped[str] = mapped_column(String(160), default="")
    x: Mapped[float | None] = mapped_column(Float, nullable=True)
    y: Mapped[float | None] = mapped_column(Float, nullable=True)
    location_source: Mapped[str] = mapped_column(String(16), default="manual")
    location_confidence: Mapped[float] = mapped_column(Float, default=0.0)
    extraction_method: Mapped[str] = mapped_column(String(16), default="local_rules")
    extraction_confidence: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(24), default="new", index=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    @property
    def has_location(self) -> bool:
        return self.x is not None and self.y is not None

    @property
    def needs_review(self) -> bool:
        return self.status == "new" and (
            self.extraction_confidence < 0.5 or not self.has_location
        )
