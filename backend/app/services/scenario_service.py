"""Monsoon Event Replay: replays stored SYNTHETIC scenario reports in arrival order.

Each frame is computed on request from the reports stored in the database:

* ``step`` = how many scenario reports have "arrived" (ordered by their stored ``created_at``);
* the reports are snapped to the drainage network with the same snapping rule as the analysis;
* with ``analyse=True`` the real Hidden Pattern Discovery (``analysis_service.compute_analysis``)
  runs on exactly those reports.

Frames are read-only: nothing is written to the database, so a replay never changes the stored
analysis, the reviews or the reports. The scenario definitions below only list which stored report
IDs belong to each scenario; every score shown during a replay is computed by the backend.
"""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import utcnow
from app.models.report import Report
from app.schemas.analysis import ReportMatch
from app.schemas.report import ReportOut
from app.schemas.scenario import ScenarioFrame, ScenarioOut
from app.services import analysis_service
from app.services import network_service as ns


@dataclass(frozen=True)
class Scenario:
    id: str
    title: str
    area: str
    summary: str
    report_ids: tuple[str, ...]


# Synthetic scenarios built from the seeded demo reports (see app/core/seed.py).
# Each includes one earlier "context" report outside the time window, to show exclusion honestly.
SCENARIOS: dict[str, Scenario] = {
    "market_quarter": Scenario(
        id="market_quarter",
        title="Market Quarter evening downpour",
        area="Market Quarter (synthetic)",
        summary=(
            "Six independent voice reports around the market arrive over a few hours, plus one "
            "earlier report from the previous day."
        ),
        report_ids=("R-017", "R-001", "R-002", "R-003", "R-004", "R-005", "R-006"),
    ),
    "school_road": Scenario(
        id="school_road",
        title="School Road inlet overflows",
        area="School Road (synthetic)",
        summary=(
            "Three overflow reports near the school arrive within a few hours, plus an older "
            "Kannada report from the same road two days earlier."
        ),
        report_ids=("R-018", "R-008", "R-009", "R-010"),
    ),
}


class ScenarioNotFound(KeyError):
    pass


class ScenarioUnavailable(RuntimeError):
    """Some scenario reports are missing from the database (e.g. demo data was never seeded)."""


def _load(db: Session, scenario: Scenario) -> list[Report]:
    rows = list(db.scalars(select(Report).where(Report.id.in_(scenario.report_ids))))
    if len(rows) != len(scenario.report_ids):
        missing = sorted(set(scenario.report_ids) - {r.id for r in rows})
        raise ScenarioUnavailable(
            f"Scenario reports not found: {', '.join(missing)}. Restore the demo data to replay it."
        )
    return sorted(rows, key=lambda r: (r.created_at, r.id))


def _out(db: Session, scenario: Scenario) -> ScenarioOut:
    available = len(db.scalars(select(Report.id).where(Report.id.in_(scenario.report_ids))).all())
    return ScenarioOut(
        id=scenario.id, title=scenario.title, area=scenario.area, summary=scenario.summary,
        report_ids=list(scenario.report_ids), total_steps=len(scenario.report_ids),
        available=available == len(scenario.report_ids),
    )


def list_scenarios(db: Session) -> list[ScenarioOut]:
    return [_out(db, s) for s in SCENARIOS.values()]


def frame(db: Session, scenario_id: str, step: int, analyse: bool) -> ScenarioFrame:
    scenario = SCENARIOS.get(scenario_id)
    if scenario is None:
        raise ScenarioNotFound(scenario_id)
    ordered = _load(db, scenario)
    step = max(0, min(step, len(ordered)))
    visible = ordered[:step]

    node_rows, edge_rows = ns.load_network(db)
    nodes = [ns.to_node_info(n) for n in node_rows]
    edges = [ns.to_edge_info(e) for e in edge_rows]
    params = settings.analysis

    matches: list[ReportMatch] = []
    for r in visible:
        if r.x is None or r.y is None:
            matches.append(ReportMatch(report_id=r.id, node_id=None, snap_distance_m=None, status="no_location"))
            continue
        node_id, dist = ns.snap_to_node(r.x, r.y, nodes, params.snap_threshold_m)
        matches.append(ReportMatch(
            report_id=r.id, node_id=node_id, snap_distance_m=dist,
            status="matched" if node_id else "unmatched_to_network",
        ))

    analysis = None
    live_ids: dict[str, str] = {}
    if analyse and visible:
        considered = [r for r in visible if r.status != "rejected"]  # same exclusion as a real run
        analysis = analysis_service.compute_analysis(considered, nodes, edges, params, utcnow())
        analysis.summary.reports_excluded = len(visible) - len(considered)  # type: ignore[union-attr]
        # Link replay findings to the stored analysis (same signature), so the UI can open the
        # real finding and create an inspection task from it.
        latest = analysis_service.get_latest(db, run_if_missing=False)  # never triggers a stored run
        by_sig = {f.signature: f for f in latest.clusters}
        for f in analysis.clusters:
            live = by_sig.get(f.signature)
            if live is not None:
                live_ids[f.signature] = live.cluster_id
                f.verification_status = live.verification_status
                f.review_note = live.review_note
                f.reviewed_at = live.reviewed_at

    return ScenarioFrame(
        scenario=_out(db, scenario), step=step, total_steps=len(ordered), analysed=analysis is not None,
        reports=[ReportOut.model_validate(r) for r in visible],
        next_report_id=ordered[step].id if step < len(ordered) else None,
        matches=matches, analysis=analysis, live_cluster_ids=live_ids,
        simulated_time=visible[-1].created_at if visible else None,
    )
