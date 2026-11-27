from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.schemas.analysis import AnalysisResult, ReportMatch
from app.schemas.report import ReportOut


class ScenarioOut(BaseModel):
    id: str
    title: str
    area: str
    summary: str
    report_ids: list[str]
    total_steps: int
    available: bool
    synthetic: bool = True


class ScenarioFrame(BaseModel):
    """One replay frame, computed from stored reports. Read-only: nothing is persisted."""

    scenario: ScenarioOut
    step: int
    total_steps: int
    analysed: bool
    reports: list[ReportOut]
    next_report_id: str | None
    matches: list[ReportMatch]
    analysis: AnalysisResult | None
    live_cluster_ids: dict[str, str]  # replay finding signature -> cluster id in the stored analysis
    simulated_time: datetime | None
    persisted: bool = False
    note: str = (
        "Replay of stored SIMULATED reports. Findings are computed live by the same analysis service "
        "and are not saved. Evidence scores are heuristic ranking aids, not probabilities."
    )
