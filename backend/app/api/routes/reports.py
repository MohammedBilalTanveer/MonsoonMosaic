from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.report import Report
from app.schemas.report import (
    Category,
    ExtractRequest,
    ExtractResponse,
    LocationSuggestionOut,
    ReportCreate,
    ReportList,
    ReportOut,
    ReportPatch,
    ReportStatus,
)
from app.services import extraction_service as ex
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/extract", response_model=ExtractResponse)
def extract(payload: ExtractRequest, db: Session = Depends(get_db)) -> ExtractResponse:
    """Local rule-based suggestion for a transcript. Stores nothing."""
    result = ex.extract_report(
        payload.raw_transcript, payload.language, payload.location_label,
        report_service.gazetteer(db),
    )
    suggestion = result.location_suggestion
    return ExtractResponse(
        normalized_text=result.normalized_text, category=result.category,  # type: ignore[arg-type]
        severity=result.severity, symptoms=result.symptoms, language=result.language,
        method=result.method,  # type: ignore[arg-type]
        confidence=result.confidence, location_phrase=result.location_phrase,
        location_suggestion=(
            LocationSuggestionOut(
                label=suggestion.label, node_id=suggestion.node_id, x=suggestion.x,
                y=suggestion.y, confidence=suggestion.confidence,
                source=suggestion.source,  # type: ignore[arg-type]
            )
            if suggestion else None
        ),
        needs_confirmation=result.needs_confirmation, notes=result.notes,
    )


@router.get("", response_model=ReportList)
def list_reports(
    status: ReportStatus | None = None,
    category: Category | None = None,
    severity: int | None = Query(default=None, ge=1, le=5),
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = None,
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> ReportList:
    rows, total = report_service.list_reports(
        db, status=status, category=category, severity=severity, since=from_, until=to,
        search=search, limit=limit, offset=offset,
    )
    return ReportList(
        items=[ReportOut.model_validate(r) for r in rows], total=total, limit=limit, offset=offset
    )


@router.get("/{report_id}", response_model=ReportOut)
def get_report(report_id: str, db: Session = Depends(get_db)) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(404, f"Report {report_id} not found")
    return report


@router.post("", response_model=ReportOut, status_code=201)
def create_report(payload: ReportCreate, db: Session = Depends(get_db)) -> Report:
    try:
        return report_service.create_report(db, payload)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.patch("/{report_id}", response_model=ReportOut)
def patch_report(report_id: str, patch: ReportPatch, db: Session = Depends(get_db)) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(404, f"Report {report_id} not found")
    try:
        return report_service.update_report(db, report, patch)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
