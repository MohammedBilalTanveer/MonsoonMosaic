from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.scenario import ScenarioFrame, ScenarioOut
from app.services import scenario_service as svc

router = APIRouter(prefix="/scenarios", tags=["replay"])


@router.get("", response_model=list[ScenarioOut])
def list_scenarios(db: Session = Depends(get_db)) -> list[ScenarioOut]:
    return svc.list_scenarios(db)


@router.get("/{scenario_id}/frames/{step}", response_model=ScenarioFrame)
def get_frame(
    scenario_id: str,
    step: int,
    analyse: bool = Query(default=False, description="Run Hidden Pattern Discovery on the arrived reports"),
    db: Session = Depends(get_db),
) -> ScenarioFrame:
    """Read-only replay frame: the first ``step`` scenario reports, optionally analysed."""
    if step < 0:
        raise HTTPException(422, "step must be zero or positive")
    try:
        return svc.frame(db, scenario_id, step, analyse)
    except svc.ScenarioNotFound as exc:
        raise HTTPException(404, f"Unknown scenario {scenario_id}") from exc
    except svc.ScenarioUnavailable as exc:
        raise HTTPException(409, str(exc)) from exc
