from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.analysis import FindingStatus

TaskStatus = Literal["open", "assigned", "in_progress", "completed", "cancelled"]

# Demonstration crews. They are SIMULATED labels, not real municipal teams.
DEMO_TEAMS: tuple[str, ...] = (
    "Demo Crew North (simulated)",
    "Demo Crew Central (simulated)",
    "Demo Crew East (simulated)",
)


class InspectionTaskOut(BaseModel):
    id: str
    finding_signature: str
    cluster_id_at_creation: str
    current_cluster_id: str | None  # where this finding sits in the latest analysis, if anywhere
    candidate_edge_id: str | None
    candidate_node_id: str | None
    location_label: str
    x: float
    y: float
    priority_score: int
    priority_label: str
    evidence_score: int
    evidence_level: str
    evidence_summary: str
    supporting_report_ids: list[str]
    suggested_action: str
    status: TaskStatus
    team: str | None
    team_is_simulated: bool = True
    notes: str | None
    review_status: FindingStatus  # live finding verification (never set to verified by a task)
    created_at: datetime
    updated_at: datetime


class InspectionCreate(BaseModel):
    cluster_id: str = Field(min_length=1, max_length=16)
    team: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=2000)


class InspectionPatch(BaseModel):
    status: TaskStatus | None = None
    team: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=2000)


class InspectionMeta(BaseModel):
    statuses: list[str]
    teams: list[str]
    note: str = (
        "Teams are simulated demonstration labels. Completing a task records field work; it does "
        "not verify the finding. Set the finding's verification status separately."
    )
