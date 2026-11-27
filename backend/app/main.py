"""MonsoonMosaic API entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import analysis, dashboard, demo, health, inspections, network, reports, scenarios
from app.core.config import settings
from app.core.database import SessionLocal, init_db
from app.services import demo_service

log = logging.getLogger("monsoonmosaic")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        if demo_service.seed_if_empty(db):
            log.info("Seeded SYNTHETIC demo data")
    yield


app = FastAPI(
    title="MonsoonMosaic API",
    version="1.0.0",
    description=(
        "Voice-first civic drainage intelligence prototype. All network and report data in the "
        "demo is SIMULATED. Findings are unverified hypotheses that need field inspection."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (health, reports, dashboard, network, analysis, scenarios, inspections, demo):
    app.include_router(module.router, prefix="/api")


@app.exception_handler(RequestValidationError)
async def validation_handler(_req: Request, exc: RequestValidationError) -> JSONResponse:
    messages = [
        f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": "; ".join(messages)})


@app.exception_handler(Exception)
async def unhandled(_req: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})
