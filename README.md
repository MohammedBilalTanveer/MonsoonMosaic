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
cd backend && pytest -q          # 68 tests: extraction, clustering, graph/bottleneck, priority, API, replay, inspections
cd frontend && npm test          # 19 tests: replay state machine, network paths, formatters, map maths, API errors
cd frontend && npm run build     # type-check + production build
```

## Demo in two minutes

1. Open http://localhost:3000. The **Command Centre** shows the operational map, emerging patterns and activity.
2. Press **Start Demo Scenario**. The **Monsoon Event Replay** brings in the stored Market Quarter reports one by one, runs Hidden Pattern Discovery on them, links them into a cluster, reveals candidate pipe **P-04**, then switches to the **3D underground view** (candidate, upstream catchment and downstream path shown separately) and ends with an inspection recommendation. Play / pause / resume / step / replay / scenario / speed controls; keyboard: Space, ← →, R.
3. **Create inspection task** at the end of the replay (or from Pattern Discovery), assign a *simulated* crew and record field notes on the **Inspections** page.
4. Record the verification decision on the finding in **Pattern Discovery**. Tasks never verify a finding automatically.
5. Submit your own report on **Voice Report** (mic, Wispr Flow dictation or typing) and see it persisted.

The replay is not an animation: each frame is `GET /api/scenarios/{id}/frames/{step}` computed by the backend from stored reports with the same analysis service, and nothing is written during a replay. A finding is only shown once the analysis stage has produced it.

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
4. **Command Centre** (dark operations UI): top command bar (simulation status, synthetic-data label, live API status, last analysis), operational summary computed by `/api/dashboard/summary`, a large operational map (streets, synthetic city blocks, landmarks, lake and canal, pipes with flow direction, reports, cluster areas, candidate-restriction marker, upstream catchment vs downstream path, inspection area, layer menu), an intelligence panel (patterns, evidence, priority, report counts, analysis time) and an activity panel (new reports, clusters, awaiting verification, review and inspection decisions).
5. **Monsoon Event Replay** (see above): Market Quarter and School Road scenarios defined in `backend/app/services/scenario_service.py` as lists of stored synthetic report IDs.
6. **Pattern Discovery**: an investigation trail Report → Cluster → Candidate → Network path → Inspection, then for each finding: supporting reports with location, matched node and time offset (open any report on the map or in 3D), a timestamp strip, a category/symptom similarity matrix, linked pairs, the candidate and evidence breakdown, each report node's route to the candidate (J-01 → P-01 → J-04 → P-04), upstream catchment vs downstream path, priority factors, task status and the verification control. Unclustered reports are listed with the reason.
7. **3D underground network**: surface layer (city blocks, roads, lake, canal, landmarks) as a translucent cutaway over the directed pipe network; pipes coloured by role, inlet grates and manhole shafts to street level, flow particles that stall at an illustrative obstruction in the candidate pipe, illustrative ponding above affected inlets (labelled, not a prediction), toggles for surface / underground / reports / catchment / downstream / flow, pause, focus, reset and a finding selector. Selection is shared with every other view. WebGL failure falls back to the 2D map.
8. **Inspection tasks**: candidate location (pipe midpoint), pipe, priority, supporting reports, evidence summary, suggested action, status, optional simulated crew, notes and timestamps. Creating a task moves an unreviewed finding to *Needs inspection*; nothing ever sets *Verified* except a person.

## Architecture

```
backend/app   FastAPI. api/routes (thin) -> services (logic) -> models (SQLAlchemy/SQLite)
              services: extraction, report, clustering, network, bottleneck, priority,
                        analysis (orchestration), dashboard, demo
frontend/src  React + Vite + TypeScript + Tailwind; React Router; R3F + drei for 3D (lazy-loaded)
              one API client; one fetch hook with global invalidation (no duplicate copies of data)
```

Map, findings and 3D scene all consume the same `/api/network` and `/api/analysis` payloads, so node and pipe IDs are identical everywhere. Tunable prototype parameters are in `backend/app/core/config.py`; score weights in `bottleneck_service.py`; priority rule in `priority_service.py`.

Key endpoints: `GET /api/health`, `GET /api/dashboard/summary`, `GET|POST /api/reports`, `PATCH /api/reports/{id}`, `POST /api/reports/extract`, `POST /api/analysis/run`, `GET /api/analysis/latest`, `GET /api/clusters[/{id}]`, `PATCH /api/clusters/{id}/review`, `GET /api/network[/nodes/{id}|/edges/{id}]` (also returns synthetic `blocks`, `landmarks` and `water`), `GET /api/scenarios`, `GET /api/scenarios/{id}/frames/{step}?analyse=true` (read-only replay frames), `GET|POST /api/inspections`, `GET|PATCH /api/inspections/{id}`, `GET /api/inspections/meta`, `POST /api/demo/reset` (prototype-only utility).

## Honest limits

- Wispr Flow works as OS-level dictation into the focused field. There is **no** Wispr Flow SDK/API integration here.
- Browser speech recognition varies by browser and language and may need a network connection; it is optional.
- The optional LLM adapter is not implemented; it is disabled by default and the UI says `Optional AI explanation: not configured` / `key not set`. No external AI call is ever made.
- Clustering thresholds and score weights are prototype parameters, not validated against real data.
- The 3D scene illustrates a synthetic graph; it is not hydraulic modelling.
- Review decisions are keyed to a finding signature (candidate + earliest report); a major change in a cluster's membership can start a fresh, unreviewed finding.
- No authentication, rate limiting or moderation (out of scope for the prototype). The "Demo operator" in the command bar is a label, not a login.
- Inspection crews are simulated labels. The 3D obstruction and ponding are illustrative visuals, not observations.
- Frontend tests cover logic (replay state machine, network paths), not rendered components; there are no browser end-to-end tests.
