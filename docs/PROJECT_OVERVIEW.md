# MonsoonMosaic: Project Overview

*An in-depth description of what was built, what it is made of, and how it works. Written for someone who wants to understand, review or run the project.*

> **Important:** all data shown in the app is **simulated**. The reports, neighbourhoods, drainage nodes, pipe capacities and flows are synthetic. Findings are *unverified hypotheses* ("suspected bottleneck", "candidate inspection point"). Evidence scores are heuristic ranking aids, **not probabilities**. The app is not a flood forecast and not an emergency channel. A field inspection would be needed before treating any suspected cause as fact.

> **Update: product experience upgrade.** The app is now a dark *Urban Drainage Intelligence Command Centre*. On top of everything described below it adds: a **Command Centre** home (operational summary, large operational map with city blocks, landmarks, lake and canal, intelligence and activity panels); a **Monsoon Event Replay** (`/replay`) that replays stored synthetic reports step by step using read-only backend frames (`GET /api/scenarios/{id}/frames/{step}`) and ends in the 3D view and an inspection recommendation; an upgraded **3D underground network** (surface cutaway, role-coloured pipes, shafts, illustrative obstruction and ponding, separate upstream catchment and downstream path); an **investigation trail** on Pattern Discovery; a step-by-step **voice reporting** flow with follow-up questions and explicit confirmation; and an **inspection task** workflow (`/api/inspections`). Current automated tests: **68 backend (pytest) and 19 frontend (Vitest)**. See the README for the endpoint list and the two-minute demo path.

---

## 1. What is MonsoonMosaic?

During the monsoon, a city receives many small complaints: "water standing near the market", "drain overflowing outside the school", "inlet blocked by garbage". Each complaint on its own looks like a local nuisance. **MonsoonMosaic's idea is that these complaints, taken together and placed on the drainage network, can reveal a shared upstream or downstream cause** (for example one constrained pipe that backs water up into several streets).

The prototype does four things:

1. **Captures** a citizen-style report by voice or text.
2. **Structures** it automatically (category, severity, symptoms, location) in a way the user can edit.
3. **Connects** reports that are close in space, time and symptoms, then checks whether they share a downstream pipe on a directed drainage graph.
4. **Presents** the result as an evidence-backed inspection priority, in a dashboard, a 2D map and an interactive **3D** model of the (simulated) drainage network.

"Voice-first" does **not** mean voice-only. Typing always works, and the transcript is always editable and never auto-submitted.

---

## 2. Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend framework | **React 18 + TypeScript**, built with **Vite 5** | UI, routing, state |
| Styling | **Tailwind CSS 3** (+ a custom light design-token stylesheet) | Calm, accessible layout |
| Routing | **React Router 6** | Pages: Overview, Report, Reports, Patterns, Network, About |
| Icons | **lucide-react** | Icon + text status indicators |
| 3D | **Three.js**, **React Three Fiber** (`@react-three/fiber`), **Drei** (`@react-three/drei`) | Interactive drainage network scene |
| Frontend tests | **Vitest** | Unit tests for utilities |
| Backend framework | **Python 3.12 + FastAPI** (served by **Uvicorn**) | REST API |
| Validation / contract | **Pydantic v2** | Request/response schemas |
| ORM / database | **SQLAlchemy 2** + **SQLite** | Persistent storage (file in `./data`) |
| Graph analysis | **NetworkX** | Directed drainage graph, reachability, catchments |
| Backend tests | **pytest** + **httpx** (FastAPI test client) | Unit and API tests |
| Web server / proxy | **Nginx** | Serves the built frontend, proxies `/api` to the backend |
| Packaging | **Docker** + **Docker Compose** | One-command start |

**What is deliberately *not* used:** no external AI/LLM, no paid services, no API keys, no map-tile server, no authentication. The core app needs none of them. (The README mentions an optional AI explanation adapter; it is **not implemented** and is disabled by default.)

Approximate size: about 2,300 lines of backend Python, 400 lines of backend tests and 3,600 lines of frontend TypeScript/CSS.

---

## 3. How to run it

### Docker (recommended)

```bash
cd monsoonmosaic
docker compose up --build
```

| What | URL |
|---|---|
| App | http://localhost:3000 |
| API | http://localhost:8000 |
| Interactive API docs (Swagger) | http://localhost:8000/docs |

No `.env` file is needed. The SQLite database is stored in `./data` (mounted into the container), so data **persists across restarts**. Demo data is seeded only once, on first start. `docker compose down` stops everything.

### Without Docker

```bash
# Terminal 1: backend (Python 3.12)
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2: frontend (Node 22)
cd frontend
npm install
npm run dev          # http://localhost:5173 (Vite proxies /api to :8000)
```

### Environment variables (all optional)

| Variable | Default | Meaning |
|---|---|---|
| `APP_ENV` | `development` | Environment label |
| `DATABASE_URL` | `sqlite:///./data/monsoonmosaic.db` (Docker: `sqlite:////app/data/monsoonmosaic.db`) | Database location |
| `LLM_PROVIDER` | `none` | Optional AI adapter switch (not implemented) |
| `LLM_API_KEY` | empty | Never required |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Allowed browser origins (backend) |

### Tests

```bash
cd backend && pytest -q           # 55 tests
cd frontend && npm test           # 7 tests
cd frontend && npm run build      # TypeScript check + production build
```

---

## 4. Architecture

```
 Browser
   |
   |  http://localhost:3000
   v
 +---------------------------+        /api/*        +-----------------------------+
 | Nginx (frontend container)| -------------------> | FastAPI (backend container) |
 |  - serves built React app |                      |  routes -> services -> models|
 |  - SPA fallback           |                      |  NetworkX graph analysis     |
 |  - proxies /api to :8000  |                      +--------------+--------------+
 +---------------------------+                                     |
                                                                   v
                                                      SQLite file  ./data/monsoonmosaic.db
```

### Backend layers

```
backend/app
  main.py            App factory, lifespan (create tables + seed once), CORS, error handlers
  core/              config.py (settings + tunable analysis parameters), database.py, seed.py
  models/            SQLAlchemy tables
  schemas/           Pydantic request/response models (the API contract)
  services/          All business logic (see below)
  api/routes/        Thin HTTP handlers that call services
```

The route files contain almost no logic. They validate input and call a service. All meaningful logic lives in `services/`, which is what the tests exercise.

### Frontend layers

```
frontend/src
  app/               App.tsx (routes), AppContext.tsx (shared state: selection, connection)
  pages/             One file per route
  components/        common, layout, dashboard, map, reporting, reports, patterns, network3d
  hooks/             useQuery (data fetching), useData, useSpeechRecognition, useRunAnalysis, usePageTitle
  services/          apiClient.ts (one fetch wrapper), api.ts (typed endpoint functions)
  types/api.ts       TypeScript mirror of the backend schemas
  utils/             formatters, map coordinate maths (+ tests)
  styles/index.css   Design tokens and Tailwind layers
```

**Single source of truth.** The 2D map, the findings and the 3D scene all consume the *same* `/api/network` and `/api/analysis` payloads. That is why a pipe called `P-04` is the same object everywhere: in a finding, on the map, in the 3D view and in the tables. No metric, count or availability value is hard-coded in the frontend.

---

## 5. The data model

SQLite tables (SQLAlchemy models in `backend/app/models/`):

| Table | What it stores |
|---|---|
| `Report` | A citizen report: transcript, language, category, severity, symptoms, location phrase, optional map point, snapped node, timestamps, review status |
| `DrainNode` | A junction/inlet/outfall on the synthetic network (IDs `J-01` to `J-17`) with map coordinates |
| `DrainEdge` | A directed pipe segment (IDs `P-01` to `P-16`): from-node, to-node, capacity, status |
| `AnalysisRun` | A cached analysis result, with a *stale* flag that turns on when new reports arrive |
| `FindingReview` | A reviewer's decision on a finding (Unreviewed, Needs inspection, Verified, Rejected, Resolved) plus a note |
| `AppMeta` | Small key/value record (for example "demo data already seeded") |

Timestamps are stored and returned as UTC through a custom SQLAlchemy type, so times are consistent between SQLite and API responses.

### The synthetic city (seed data)

On first start the app seeds, in `backend/app/core/seed.py`:

- **17 drainage nodes** (`J-01`…`J-17`), with `J-17` as the outfall.
- **16 directed pipes** (`P-01`…`P-16`), pointing from upstream to downstream. `P-04` is marked `suspected_blocked` and `P-08` is `constrained`.
- Road lines and named demo landmarks (used to *suggest* a location from a place name).
- **18 demo reports** (`R-001`…`R-018`) designed to exercise every code path:
  - **Scenario 1:** 6 "Market Quarter" reports that all feed into pipe **P-04**.
  - **Scenario 2:** 3 "School Road" overflow reports that share pipe **P-09**.
  - Isolated reports, a report outside the time window, one that cannot be matched to the network, one with no location, and reports written in **Hindi** and **Kannada**.

---

## 6. The core pipeline, step by step

### Step 1: Report capture (frontend)

The **Report** page has a large transcript box that receives focus when the page opens. Because of that, **Wispr Flow** (or Windows/macOS dictation) can type straight into it. This is OS-level dictation into a focused field. There is **no** Wispr Flow SDK or API integration, and the app does not claim one.

If the browser supports `SpeechRecognition`, a microphone button appears. It asks for the microphone only *after a click*, and it is feature-detected, so it simply does not appear where unsupported. Typing always works. The user picks a language hint (English / ಕನ್ನಡ / हिन्दी / Other).

### Step 2: Extraction (backend, no AI)

`POST /api/reports/extract` runs `extraction_service.py` over the transcript. It is entirely **local, deterministic rules**:

- **Normalisation** of the text.
- **Symptoms** detected with regular expressions and keyword dictionaries (for example standing water, overflow, blocked inlet, slow drainage), in English, Hindi and Kannada. The dictionaries live in `keywords.py`.
- **Category** inferred from rule matches.
- **Severity (1 to 5)** from a transparent **point system**. The response lists the *reasons*, for example "no drainage symptom recognised; default severity 2" or "minor wording caps severity at 2".
- **Location phrase** extraction, plus an optional **landmark suggestion** from a demo landmark list.
- A **confidence** value and a list of fields that still need the user's input.

The result fills an **editable form**. The user can correct everything and can choose the location by clicking the map (a *pick mode*). No GPS is collected.

### Step 3: Submit and store

`POST /api/reports` saves the report in SQLite. The saved cached analysis is marked **stale**, and the UI shows a "stale" badge until analysis is re-run.

### Step 4: Hidden Pattern Discovery (backend)

`POST /api/analysis/run` runs the algorithm (`analysis_service.py` coordinates the pieces):

1. **Snap to network.** Each located report is attached to the nearest drainage node, but **only within 150 m**. Beyond that it is left unmatched and listed, never forced onto a distant node.
2. **Cluster reports** (`clustering_service.py`). Two reports are linked if they are within **350 m**, within **6 hours** of each other, and have compatible category/symptoms. The **connected components** of that similarity graph are the clusters. Reports that fit no cluster (isolated, no location, unmatched, outside the time window) are **kept and listed with the reason**, not discarded.
3. **Find candidate bottlenecks** (`bottleneck_service.py`, `network_service.py`). On the **directed NetworkX graph** (edges point upstream to downstream), find pipe segments reachable from **at least two distinct report nodes within 3 hops**. These are ranked as candidates. The **upstream catchment** (where water could back up) is reported *separately* from the **downstream path**.
4. **Score the evidence (0 to 100)** from six visible components:

   | Component | Max points |
   |---|---|
   | Report coverage (how many distinct nodes support it) | 30 |
   | Spatial closeness | 20 |
   | Time closeness | 15 |
   | Symptom consistency | 15 |
   | Network plausibility | 10 |
   | Data quality | 10 |

   Bands: **Low** 0 to 39, **Medium** 40 to 69, **High** 70 to 100. A cluster with **no shared network element is capped at Low**.
5. **Rank inspection priority** (`priority_service.py`) with a *separate*, visible rule: severity 35, report count 20, recency 20, evidence 15, catchment served 10. Evidence and priority are intentionally different: "how sure are we" versus "what should be inspected first".
6. **Generate the explanation text** deterministically from the output, so the same inputs always give the same sentences.
7. **Cache** the result as an `AnalysisRun`.

**Demo result.** With the seed data the app finds pipe **P-04** (6 reports, evidence 86, "Urgent review") and pipe **P-09** (3 reports, evidence 72).

### Step 5: Human review

Each finding has a verification control: **Unreviewed / Needs inspection / Verified / Rejected / Resolved**, plus a free-text note, saved through `PATCH /api/clusters/{id}/review`. Reviews are keyed by a *signature* (candidate pipe + earliest report ID), so a decision survives re-running the analysis. A large change in a cluster's membership can start a fresh, unreviewed finding. This is noted as a limit.

---

## 7. The website: pages and features

| Route | Page | What it shows |
|---|---|---|
| `/` | **Overview** | KPI tiles, recent reports feed, charts, filters (time, category, severity, status, search), a 2D schematic map, "what the system noticed" |
| `/report` | **Report** | Voice-first transcript box, extraction results, editable fields, map location picker, submit |
| `/reports` | **Reports** | Filterable table of all reports and a detail panel |
| `/patterns` | **Patterns** | The findings: report IDs, why they were linked, the candidate pipe, score breakdown, priority factors, verification control, "unclustered reports and why" |
| `/network` | **Network** | 3D scene, 2D schematic and tables, all sharing the same IDs |
| `/about` | **About** | What the app is, data/limits disclosure, status of optional AI, optional demo reset |

### The 2D schematic map
A hand-built **SVG** (no map tiles, no external map service). It supports pan, zoom and reset, draws pipes with direction, highlights the catchment of a selected finding, shows report markers, and has a *pick mode* for choosing a report location. Coordinates are converted with helper functions in `utils/mapCoordinates.ts`, which are unit tested.

### The 3D drainage network
Built with **React Three Fiber** and **Drei**:

- Pipes and nodes drawn in 3D with direction.
- **Animated flow particles** (instanced for performance) moving along each pipe. On a blocked pipe the particles **stall**, to illustrate a suspected blockage.
- Catchment highlighting, report markers, layer toggles, a pause button, and camera **focus** and **reset** controls.
- **Click selection** of nodes and pipes. The details appear in a panel *outside* the canvas, so they stay accessible.
- The 3D code is **lazy-loaded** (separate bundle chunk), wrapped in an **error boundary**, and falls back to the 2D map and tables if WebGL is unavailable.
- The scene illustrates a synthetic graph. It is **not hydraulic modelling**.

### Shared behaviour and polish
- One API client and one fetch hook (`useQuery`) with **global invalidation**: after a report is submitted or analysis is run, all views refresh from the backend, so there are no duplicate copies of data.
- Loading, empty and error states for every data view.
- Status is always shown as **icon + text**, not colour alone.
- Page titles update per route.
- A visible banner, a "simulated" tag in the top bar and a sidebar note make clear that the data is simulated and the findings are unverified.

---

## 8. API reference

All routes are under `/api`. Interactive docs at `/docs`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check (used by Docker) |
| GET | `/dashboard/summary` | KPIs and aggregates for the Overview |
| POST | `/reports/extract` | Run local extraction on a transcript (does not save) |
| GET | `/reports` | List reports with filters |
| GET | `/reports/{id}` | One report |
| POST | `/reports` | Save a new report |
| PATCH | `/reports/{id}` | Edit a report |
| POST | `/analysis/run` | Run Hidden Pattern Discovery |
| GET | `/analysis/latest` | Latest cached analysis, with a stale flag |
| GET | `/clusters` | List findings |
| GET | `/clusters/{id}` | One finding with full evidence |
| PATCH | `/clusters/{id}/review` | Save a verification decision and note |
| GET | `/network` | Whole synthetic network (nodes, pipes, roads) |
| GET | `/network/nodes/{id}` | One node and its details |
| GET | `/network/edges/{id}` | One pipe and its details |
| POST | `/demo/reset` | Restore the demo data (prototype-only utility) |

Errors (validation and unexpected) are returned in a consistent JSON shape by handlers in `main.py`.

---

## 9. Docker and deployment details

- **Backend image:** `python:3.12-slim`, installs `requirements.txt`, runs Uvicorn on `0.0.0.0:8000`, includes a **healthcheck** that calls `/api/health`.
- **Frontend image:** a **multi-stage** build. Stage 1 runs `npm ci` and `npm run build` on Node. Stage 2 copies the build into **Nginx**, which listens on port **3000**.
- **Nginx config:** serves static files with caching for hashed assets, gzip, a **single-page-app fallback** to `index.html` for client routes, and proxies `/api/` to `backend:8000`. It resolves the backend at request time, so Nginx still starts if the backend is briefly down.
- **docker-compose.yml:** two services. The frontend waits for the backend to be **healthy** before starting. `./data` is mounted into the backend for the SQLite file. `restart: unless-stopped` on both.
- **SQLite note:** WAL mode was deliberately *not* used, because it behaves poorly on Docker bind mounts. The default rollback journal is used.
- `.dockerignore` files keep `node_modules`, build output and local databases out of the images. `.gitignore` keeps `.env`, databases and build output out of the repository.

---

## 10. Testing and verification

### Automated tests: 62 total

| Suite | Tests | Covers |
|---|---|---|
| `test_extraction.py` | 13 | Symptom, category and severity rules in three languages, location phrases |
| `test_clustering.py` | 10 | Distance/time/symptom linking, connected components, isolated and out-of-window reports |
| `test_network_analysis.py` | 9 | Snapping, directed reachability, catchments, candidate edges, scoring, low cap |
| `test_priority.py` | 5 | Priority rule and ordering |
| `test_api.py` | 18 | Endpoints end to end against a temporary database |
| Frontend (Vitest) | 7 | Formatters, map maths, API error handling |

**Results from the last run:** pytest **55 passed**, vitest **7 passed**, `npm run build` (TypeScript check + Vite production build) **succeeded**.

### Manual checks that were done
- Docker build and start: both containers reached *healthy*.
- The proxy at `localhost:3000/api/...`, `localhost:8000/docs`, and an SPA deep link (`/patterns`) all worked.
- **Persistence:** a report added after seeding survived a container restart and a full `down` then `up --build`. The count stayed at 19 (18 seeded + 1), with **no duplicate seed rows**.
- In a browser: Overview KPIs and map, the Patterns page with its full evidence trail, 3D rendering with node/pipe selection, and the complete report flow (type, extract, accept a suggested landmark, submit, see the stale badge).

---

## 11. Honest limits (what is *not* done or *not* verified)

- **Clean clone not tested:** the Docker run was done from the working folder, not from a fresh GitHub clone.
- **Real dictation not tested:** Wispr Flow and a real microphone with browser speech recognition were not tried with actual speech. Typing and the extraction path were tested.
- **Optional AI adapter not implemented:** it is off by default and the UI says so. No external AI call is ever made.
- **No end-to-end browser tests** (for example Playwright) and **no CI pipeline**.
- **WebGL-unavailable fallback** exists in code but was not exercised in a browser without WebGL.
- **Linters** (ruff and ESLint) were not set up or run.
- **No authentication, rate limiting or moderation.** These are out of scope for the prototype.
- **Parameters are not validated against real data.** The distances, time window and score weights are prototype settings (`core/config.py` and `bottleneck_service.py`).
- **Not hydraulic modelling.** The 3D flow is illustrative.
- **Pitch deck and demo video** are not included.

---

## 12. Where to look in the code

| If you want to see... | Open |
|---|---|
| The tunable thresholds | `backend/app/core/config.py` |
| The synthetic city and demo reports | `backend/app/core/seed.py` |
| How text becomes structured data | `backend/app/services/extraction_service.py`, `keywords.py` |
| How reports are grouped | `backend/app/services/clustering_service.py` |
| Graph building, snapping, reachability | `backend/app/services/network_service.py` |
| Bottleneck search and evidence score | `backend/app/services/bottleneck_service.py` |
| The inspection-priority rule | `backend/app/services/priority_service.py` |
| Orchestration, caching, review | `backend/app/services/analysis_service.py` |
| The report screen | `frontend/src/pages/ReportPage.tsx`, `components/reporting/` |
| The findings screen | `frontend/src/pages/PatternsPage.tsx`, `components/patterns/` |
| The 3D scene | `frontend/src/components/network3d/` |
| The 2D map | `frontend/src/components/map/SchematicMap.tsx` |
| Container setup | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf` |

---

## 13. Glossary

- **Node / junction:** a point in the drainage network (inlet, manhole, outfall).
- **Edge / pipe segment:** a directed connection from one node to the next, pointing downstream.
- **Outfall:** the final node where water leaves the network.
- **Catchment (upstream):** the set of nodes that drain *into* a given pipe, meaning places where water could back up if it is constrained.
- **Cluster:** a group of reports linked by closeness in space, time and symptoms.
- **Candidate bottleneck:** a pipe reachable (downstream) from at least two distinct report locations, suggested as a place to inspect.
- **Evidence score:** a 0 to 100 heuristic of how well the data supports a hypothesis. It is *not* a probability.
- **Inspection priority:** a separate ranking of what to look at first.
