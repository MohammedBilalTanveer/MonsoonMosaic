from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.schemas.dashboard import HealthOut
from app.services import demo_service

router = APIRouter(tags=["health"])

AI_MESSAGES = {
    "not_configured": "Optional AI explanation: not configured (core features use local rules).",
    "key_not_set": "Optional AI explanation: key not set",
    "configured": "Optional AI explanation: provider configured but unused by core features.",
}


@router.get("/health", response_model=HealthOut)
def health(db: Session = Depends(get_db)) -> HealthOut:
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except Exception:  # noqa: BLE001 - report, never leak internals
        database = "unavailable"
    status = settings.optional_ai_status
    return HealthOut(
        status="ok" if database == "ok" else "degraded",
        database=database,
        optional_ai=status,
        optional_ai_message=AI_MESSAGES[status],
        demo_data=demo_service.is_demo_seeded(db) if database == "ok" else False,
    )
