import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Point the app at a throwaway SQLite file BEFORE importing it.
_TMP = tempfile.mkdtemp(prefix="monsoonmosaic-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TMP, 'test.db').as_posix()}"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services.clustering_service import ReportPoint  # noqa: E402

T0 = datetime(2026, 7, 1, 12, 0, tzinfo=timezone.utc)


def make_report(rid, x, y, hours=0.0, category="waterlogging", symptoms=("standing_water",),
                severity=3, loc_conf=0.8, ext_conf=0.7):
    return ReportPoint(
        id=rid, category=category, symptoms=frozenset(symptoms), severity=severity,
        created_at=T0 + timedelta(hours=hours), x=x, y=y,
        location_confidence=loc_conf, extraction_confidence=ext_conf,
    )


@pytest.fixture()
def client():
    with TestClient(app) as c:
        assert c.post("/api/demo/reset").status_code == 200
        yield c
