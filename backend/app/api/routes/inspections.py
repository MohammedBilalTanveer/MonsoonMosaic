from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.inspection import TASK_STATUSES
from app.schemas.inspection import (
    DEMO_TEAMS,
    InspectionCreate,
    InspectionMeta,
    InspectionPatch,
    InspectionTaskOut,
)
from app.services import inspection_service as svc

router = APIRouter(prefix="/inspections", tags=["inspections"])


@router.get("/meta", response_model=InspectionMeta)
def meta() -> InspectionMeta:
    return InspectionMeta(statuses=list(TASK_STATUSES), teams=list(DEMO_TEAMS))


@router.get("", response_model=list[InspectionTaskOut])
def list_tasks(db: Session = Depends(get_db)) -> list[InspectionTaskOut]:
    return svc.list_tasks(db)


@router.post("", response_model=InspectionTaskOut, status_code=201)
def create_task(payload: InspectionCreate, db: Session = Depends(get_db)) -> InspectionTaskOut:
    try:
        task = svc.create_task(db, payload.cluster_id, payload.team, payload.notes)
    except svc.TaskConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except svc.UnknownTeam as exc:
        raise HTTPException(422, str(exc)) from exc
    if task is None:
        raise HTTPException(404, f"Cluster {payload.cluster_id} not found in the latest analysis")
    return task


@router.get("/{task_id}", response_model=InspectionTaskOut)
def get_task(task_id: str, db: Session = Depends(get_db)) -> InspectionTaskOut:
    task = svc.get_task(db, task_id)
    if task is None:
        raise HTTPException(404, f"Inspection task {task_id} not found")
    return task


@router.patch("/{task_id}", response_model=InspectionTaskOut)
def update_task(task_id: str, payload: InspectionPatch, db: Session = Depends(get_db)) -> InspectionTaskOut:
    try:
        task = svc.update_task(db, task_id, payload)
    except svc.UnknownTeam as exc:
        raise HTTPException(422, str(exc)) from exc
    if task is None:
        raise HTTPException(404, f"Inspection task {task_id} not found")
    return task
