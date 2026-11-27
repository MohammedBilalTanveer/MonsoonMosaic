from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Category = Literal["waterlogging", "blocked_inlet", "overflow", "slow_drainage", "other"]
ReportStatus = Literal["new", "triaged", "needs_inspection", "verified", "rejected", "resolved"]
LocationSource = Literal["manual", "map_selection", "seeded", "gps"]
ExtractionMethod = Literal["local_rules", "manual", "optional_llm"]

# Synthetic map bounds (metres). Generous so a click slightly outside the network is accepted.
MAP_MIN, MAP_MAX = -200.0, 2000.0


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    raw_transcript: str
    normalized_text: str
    language: str
    category: Category
    severity: int
    symptoms: list[str]
    location_label: str
    x: float | None
    y: float | None
    location_source: LocationSource
    location_confidence: float
    extraction_method: ExtractionMethod
    extraction_confidence: float
    status: ReportStatus
    created_at: datetime
    updated_at: datetime
    review_note: str | None
    needs_review: bool
    has_location: bool


class ReportList(BaseModel):
    items: list[ReportOut]
    total: int
    limit: int
    offset: int


class ReportCreate(BaseModel):
    raw_transcript: str = Field(min_length=3, max_length=4000)
    language: str = Field(default="en-IN", max_length=16)
    category: Category | None = None
    severity: int | None = Field(default=None, ge=1, le=5)
    symptoms: list[str] | None = None
    location_label: str = Field(default="", max_length=160)
    x: float | None = Field(default=None, ge=MAP_MIN, le=MAP_MAX)
    y: float | None = Field(default=None, ge=MAP_MIN, le=MAP_MAX)
    location_source: LocationSource = "manual"

    @field_validator("raw_transcript")
    @classmethod
    def _strip(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("Transcript is too short")
        return value

    @field_validator("symptoms")
    @classmethod
    def _symptoms(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return [s.strip() for s in value if s.strip()][:12]


class ReportPatch(BaseModel):
    status: ReportStatus | None = None
    category: Category | None = None
    severity: int | None = Field(default=None, ge=1, le=5)
    location_label: str | None = Field(default=None, max_length=160)
    x: float | None = Field(default=None, ge=MAP_MIN, le=MAP_MAX)
    y: float | None = Field(default=None, ge=MAP_MIN, le=MAP_MAX)
    review_note: str | None = Field(default=None, max_length=2000)


class ExtractRequest(BaseModel):
    raw_transcript: str = Field(default="", max_length=4000)
    language: str = Field(default="en-IN", max_length=16)
    location_label: str | None = Field(default=None, max_length=160)


class LocationSuggestionOut(BaseModel):
    label: str
    node_id: str | None
    x: float | None
    y: float | None
    confidence: float
    source: Literal["phrase", "demo_landmark"]


class ExtractResponse(BaseModel):
    normalized_text: str
    category: Category
    severity: int
    symptoms: list[str]
    language: str
    method: ExtractionMethod
    confidence: float
    location_phrase: str | None
    location_suggestion: LocationSuggestionOut | None
    needs_confirmation: list[str]
    notes: list[str]
    disclaimer: str = (
        "Rule-based suggestion from local keyword matching (no AI model). "
        "Confidence is a review aid, not a probability. Please confirm or correct every field."
    )
