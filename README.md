# MonsoonMosaic

> **Every Voice Reveals a Hidden Signal.**
> A voice-first civic drainage intelligence prototype. Everyday reports of waterlogging, overflowing drains and blocked inlets are turned into editable structured reports, connected by a deterministic graph analysis, and shown as evidence-backed inspection priorities, including an interactive 3D view of a **simulated** drainage network.

Primary theme: **Public infrastructure and civic services.**

> **All data in the demo is SIMULATED** (reports, neighbourhoods, drainage nodes, capacities, flows). Findings are *unverified hypotheses* ("suspected bottleneck", "candidate inspection point"). Evidence scores are heuristic ranking aids, not probabilities. A field inspection is required before treating any suspected cause as fact. This is not an emergency channel and not a flood forecast.

## Run it

```bash
docker compose up --build
```

| What | URL |
|---|---|
| App | http://localhost:3000 |
| API | http://localhost:8000 |
| API docs | http://localhost:8000/docs |

No `.env` file, API key or paid service is needed. The SQLite database lives in `./data` and persists across restarts; demo data is seeded once on first start. `docker compose down` stops everything.

### Local development (without Docker)

```bash
# backend (Python 3.12)
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000     # DB defaults to ./data/monsoonmosaic.db

# frontend (Node 22), in another terminal; Vite proxies /api to localhost:8000
cd frontend
npm install
npm run dev                                   # http://localhost:5173
```

### Tests

```bash
cd backend && pytest -q          # extraction, clustering, graph/bottleneck, priority, API
cd frontend && npm test          # utilities (formatters, map maths, API error handling)
cd frontend && npm run build     # type-check + production build
```

## What it does

1. **Report (voice-first, not voice-only)**: the large transcript field is focused on arrival so text typed by **Wispr Flow** or any OS dictation lands in it. A browser microphone button appears only where `SpeechRecognition` exists and asks for the mic only after a click. Typing always works. The transcript is editable and never auto-submitted. Language hint: English / ಕನ್ನಡ / हिन्दी / Other.
2. **Extraction** (local rules, no AI): category, severity (transparent point system), symptoms, location phrase and a match confidence, all editable. Keyword dictionaries are isolated in `backend/app/services/keywords.py`. A demo landmark list can *suggest* a point on the synthetic map; the user must confirm it. No GPS is collected.
3. **Hidden Pattern Discovery** (`backend/app/services/`):
   - snap each located report to the nearest drainage node within 150 m (never to a distant node);
   - link reports within 350 m, 6 h and with compatible categories/symptoms; connected components of that similarity graph are clusters; isolated, unlocated and unmatched reports are kept and listed;
   - on the **directed** NetworkX graph, find downstream segments reachable from at least two report nodes within 3 hops, rank them, and report the upstream catchment (where water could back up) separately from the downstream path;
   - score evidence 0-100 from six visible components (coverage 30, spatial 20, temporal 15, symptoms 15, network plausibility 10, data quality 10); a cluster with no shared network element is capped at *Low*;
   - rank inspection priority with a separate, visible rule (severity, count, recency, evidence, catchment served);
   - generate the explanation text deterministically from the output.
4. **Dashboard**: KPIs, recent feed, charts, filters (time, category, severity, status, search), local SVG schematic map (pan/zoom/reset, no tile server), "what the system noticed".
5. **Pattern discovery page**: every finding lists its report IDs, why they were linked, the candidate segment, score breakdown, priority factors and a verification control (Unreviewed / Needs inspection / Verified / Rejected / Resolved + note).
6. **Drainage network**: React Three Fiber scene with directed pipes, animated flow particles (stalling at a suspected blockage), catchment highlighting, report markers, toggles, pause, camera focus/reset, plus a 2D schematic and tables with the same IDs. Selection details live outside the canvas. If WebGL is unavailable the 2D/tables are shown.

## Architecture

```
backend/app   FastAPI. api/routes (thin) -> services (logic) -> models (SQLAlchemy/SQLite)
              services: extraction, report, clustering, network, bottleneck, priority,
                        analysis (orchestration), dashboard, demo
frontend/src  React + Vite + TypeScript + Tailwind; React Router; R3F + drei for 3D (lazy-loaded)
              one API client; one fetch hook with global invalidation (no duplicate copies of data)
```

Map, findings and 3D scene all consume the same `/api/network` and `/api/analysis` payloads, so node and pipe IDs are identical everywhere. Tunable prototype parameters are in `backend/app/core/config.py`; score weights in `bottleneck_service.py`; priority rule in `priority_service.py`.

Key endpoints: `GET /api/health`, `GET /api/dashboard/summary`, `GET|POST /api/reports`, `PATCH /api/reports/{id}`, `POST /api/reports/extract`, `POST /api/analysis/run`, `GET /api/analysis/latest`, `GET /api/clusters[/{id}]`, `PATCH /api/clusters/{id}/review`, `GET /api/network[/nodes/{id}|/edges/{id}]`, `POST /api/demo/reset` (prototype-only utility).

## Honest limits

- Wispr Flow works as OS-level dictation into the focused field. There is **no** Wispr Flow SDK/API integration here.
- Browser speech recognition varies by browser and language and may need a network connection; it is optional.
- The optional LLM adapter is not implemented; it is disabled by default and the UI says `Optional AI explanation: not configured` / `key not set`. No external AI call is ever made.
- Clustering thresholds and score weights are prototype parameters, not validated against real data.
- The 3D scene illustrates a synthetic graph; it is not hydraulic modelling.
- Review decisions are keyed to a finding signature (candidate + earliest report); a major change in a cluster's membership can start a fresh, unreviewed finding.
- No authentication, rate limiting or moderation (out of scope for the prototype).
