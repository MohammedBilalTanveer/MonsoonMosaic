from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.analysis import (
    AnalysisResult,
    AnalysisRunRequest,
    Finding,
    FindingReviewRequest,
)
from app.services import analysis_service

router = APIRouter(tags=["analysis"])


@router.post("/analysis/run", response_model=AnalysisResult)
def run_analysis(
    payload: AnalysisRunRequest | None = None, db: Session = Depends(get_db)
) -> AnalysisResult:
    return analysis_service.run_analysis(db, hours=payload.hours if payload else None)


@router.get("/analysis/latest", response_model=AnalysisResult)
def latest(db: Session = Depends(get_db)) -> AnalysisResult:
    return analysis_service.get_latest(db)


@router.get("/clusters", response_model=list[Finding])
def list_clusters(
    min_score: int = 0, with_candidate: bool = False, db: Session = Depends(get_db)
) -> list[Finding]:
    found = analysis_service.get_latest(db).clusters
    found = [f for f in found if f.evidence_score >= min_score]
    if with_candidate:
        found = [f for f in found if f.candidate_edge_id or f.candidate_node_id]
    return found


@router.get("/clusters/{cluster_id}", response_model=Finding)
def get_cluster(cluster_id: str, db: Session = Depends(get_db)) -> Finding:
    finding = analysis_service.get_cluster(db, cluster_id)
    if finding is None:
        raise HTTPException(404, f"Cluster {cluster_id} not found in the latest analysis")
    return finding


@router.patch("/clusters/{cluster_id}/review", response_model=Finding)
def review_cluster(
    cluster_id: str, payload: FindingReviewRequest, db: Session = Depends(get_db)
) -> Finding:
    finding = analysis_service.review_cluster(db, cluster_id, payload.status, payload.note)
    if finding is None:
        raise HTTPException(404, f"Cluster {cluster_id} not found in the latest analysis")
    return finding
