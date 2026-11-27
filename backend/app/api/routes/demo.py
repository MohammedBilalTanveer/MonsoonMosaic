from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.report import Report
from app.services import demo_service

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/reset")
def reset(db: Session = Depends(get_db)) -> dict:
    """Prototype-only utility: restore the bundled SYNTHETIC scenario. Not a production endpoint."""
    demo_service.reset_demo(db)
    count = db.scalar(select(func.count()).select_from(Report)) or 0
    return {"status": "reset", "reports": count, "data_label": "SIMULATED DEMO DATA"}
