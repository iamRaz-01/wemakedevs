# Bandhan · Shaadi Seating Solver — Shift Handoff

**Last updated:** 2026-12-19 00:07 IST  
**Repo:** `https://github.com/preethz2567/wemakedevs` (`main` branch, prior commit `e6e56b4`)  
**Deadline context:** 53-hour hackathon, local-first (zero AWS credentials required locally), CDK-ready for AWS Lambda + HTTP API Gateway + DynamoDB.

---

## 1. What Is Done and Working

- **Planning & API Contract (`docs/PLAN.md`, `docs/API_CONTRACT.md`)**
  - Under-1-page architecture, single-table DynamoDB keys, CP-SAT formulation, explicit scope cuts, 3-minute demo script, and JSON schemas for all endpoints.
- **Mock Fixtures (`web/mock/`)**
  - `web/mock/event.json`: 400 guests, 45 tables (`capacity: 10`, `14` warm / `21` neutral / `10` draught, `14` wheelchair accessible), 2 heaters, 2 draught doors, 12 wheelchairs (`412` seat-units), `40` `noDraught`, `224` `warmthPreference=2`, conflict `G011` (`Chacha Ramesh Verma`) <-> `G015` (`Mama Suresh Kapoor`).
  - `web/mock/solved-plan.json` & `web/mock/late-rsvp-diff.json`: Validated baseline plan (`plan-001`) and 5-guest late-RSVP diff (`plan-002`, `396` unchanged, `+5` added, `4` moved).
- **Pure-Python Solver Package (`solver/`)**
  - `solver/shaadi_solver/{__init__.py,models.py,cp_sat_solver.py,explanations.py,generator.py}` + `solver/tests/test_constraints.py`.
  - Includes `solve_seating(request)`, `solve_json(payload)`, `generate_wedding_dataset(seed=42)`, and `resolve_with_changes(previous_plan, changes)` (supports late RSVPs, dropouts, new separation constraints, manual pins, heavy `move_penalty=500`, and structured `PlanDiff` + `new_score` + `score_delta`).
  - **12/12 `pytest` tests pass** (`24.70s` total; 400-guest initial solve in `8.64s`, 400-guest late-RSVP re-solve in `~5s` `< 10s`).
- **Local-First Backend & Lambda Handlers (`backend/`)**
  - **Lambda-style handlers (`backend/handlers/`):** `validate.py`, `solve.py`, `score.py`, `publish.py`, `rsvp.py`, `get_plan.py`, plus `events.py` (`health_handler`, `get_event_handler`, `pin_guest_handler`, `update_guest_rsvp_handler`, `reset_event_handler`) — every handler accepts `(event, context)` and returns API Gateway proxy responses with CORS headers.
  - **Unified Lambda container router & Dockerfile (`backend/lambda_router.py`, `backend/Dockerfile`, `.dockerignore`):** Python 3.12 Lambda container image bundling `/solver`, `/backend`, `boto3`, and `/web/mock` seeds.
  - **Repository interface (`backend/repositories/`):**
    - `InMemoryRepo` (`backend/repositories/in_memory.py`, default): Auto-seeds from `web/mock/event.json` + `solved-plan.json`, optionally persists to `LOCAL_STATE_PATH`, and **never imports or calls `boto3`**.
    - `DynamoDBRepo` (`backend/repositories/dynamodb.py`, activated only when `STORAGE_BACKEND=dynamodb`): Single-table design (`PK = EVENT#<eventId>`, `SK = META | GUEST#<guestId> | PLAN#<planId>`).
  - **FastAPI local dev server (`backend/local_server.py`):** Exposes all routes on `http://localhost:8000` by dispatching directly to `/backend/handlers/`.
  - **6/6 backend `pytest` tests pass** (`backend/tests/test_handlers.py`, `1.12s`), plus verified live HTTP round-trip on `http://127.0.0.1:8000` (including 5-guest Malhotra Late RSVP in `5.94s`).
- **React + TypeScript + Tailwind Web App (`web/`)**
  - Branded **Bandhan · Shaadi Seating Solver** with custom lotus/banquet SVG crest (`web/public/favicon.svg`, `web/index.html`) and Google Stitch Botanical Teal / Warm Terracotta / Cool Steel palette (`Space Grotesk` + `Geist` + `Space Mono`, crisp inline `lucide-react` SVG icons).
  - Single data layer `web/src/api.ts` defaults to `http://localhost:8000` (configurable via `VITE_API_BASE_URL`) with automatic fallback to `/web/mock/*.json` when the backend is unreachable (and `VITE_USE_MOCK=true` to force mock mode).
  - `npm run typecheck` and `npm run build` pass (`0` errors, `3.30s`).
- **TypeScript AWS CDK App (`infra/`)**
  - `infra/bin/infra.ts`, `infra/lib/shaadi-stack.ts`, `infra/package.json`, `infra/tsconfig.json`, `infra/cdk.json`.
  - Defines `ShaadiSeatingTable` (DynamoDB `PK`/`SK`), `ShaadiSolverLambda` (`DockerImageFunction`, 2048 MB, 30s timeout, `STORAGE_BACKEND=dynamodb`), and `ShaadiHttpApi` (API Gateway HTTP API v2 with CORS and all routes).
  - `npm run build` (`tsc`) and `npx cdk synth --no-lookups` pass cleanly with zero AWS credentials.

---

## 2. What Is Half-Done or Known Limitations (Exact Files)

1. **`DynamoDBRepo` Live AWS Test (`backend/repositories/dynamodb.py`):**
   - Synthesized cleanly in CDK and never imported locally, **but not yet tested against a live AWS DynamoDB table** (requires AWS credentials + `cdk deploy`).
2. **Docker Image Build Verification (`backend/Dockerfile`):**
   - `cdk synth` validates the template and exclusions cleanly without building the image; running `docker build -f backend/Dockerfile -t shaadi-solver-lambda .` (and `cdk deploy`) requires Docker Desktop running and AWS credentials configured.
3. **Strict `noDraught` vs Soft Penalty (`solver/shaadi_solver/cp_sat_solver.py`):**
   - `cold_sensitive` / elderly in `draughty` tables currently uses strong soft penalties (`-120` / `-150`), which keeps `0` elders in draughty zones on the 400-guest seed, rather than a hard constraint filter.
4. **Solver Optimality Proof Time (`solver/shaadi_solver/cp_sat_solver.py`):**
   - 400-guest solve completes `< 10s` (`8.64s` initial, `~5s` incremental re-solve), hitting the `8.0s` cap while proving optimality across symmetric tables. Setting `relative_gap_limit = 0.02` is an easy speedup if desired.
5. **Live Browser E2E Verification (`web/`):**
   - Frontend build (`vite build`) and live backend HTTP checks (`http://localhost:8000`) passed; a human click-through in Chrome (`http://localhost:5173`) is recommended before the demo.

---

## 3. Commands to Run Tests and the App

### How to Switch `web/src/api.ts` Between Live Backend and Mock Fixtures
All frontend reads and mutations go solely through `web/src/api.ts`:
- **Default (Live Backend at `http://localhost:8000` with automatic mock fallback):** No `.env` needed — `web/src/api.ts` defaults to `VITE_API_BASE_URL=http://localhost:8000` and falls back to `/web/mock/*.json` if port `8000` is unreachable.
- **Custom Live / AWS API Gateway URL:** Copy `web/.env.example` to `web/.env`:
  ```env
  VITE_API_BASE_URL=https://<api-id>.execute-api.<region>.amazonaws.com
  VITE_USE_MOCK=false
  VITE_ALLOW_MOCK_FALLBACK=false
  VITE_EVENT_ID=shaadi-2026-winter
  ```
- **Force Offline Mock Mode:** Set `VITE_USE_MOCK=true` in `web/.env`.

### 1. Run Backend Local Server (`http://localhost:8000`)
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\backend
..\solver\.venv\Scripts\uvicorn.exe local_server:app --reload --port 8000
```

### 2. Run Frontend Web App (`http://localhost:5173`)
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\web
npm run dev
```
*(If Chrome tab shows an old cached title like `"Kural App"`, unregister any stale Service Worker in DevTools -> Application -> Service Workers and hard-refresh `Ctrl + Shift + R`.)*

### 3. Run All Tests & Checks
```powershell
# Solver tests (12 tests, includes <10s 400-guest checks)
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\solver
.\.venv\Scripts\pytest.exe -v --durations=0

# Backend handler + FastAPI + InMemoryRepo tests (6 tests)
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\backend
..\solver\.venv\Scripts\pytest.exe -v

# Frontend typecheck + production build
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\web
npm run typecheck
npm run build

# CDK TypeScript build + CloudFormation synth (no AWS creds needed)
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\infra
npm run build
npx cdk synth --no-lookups
```

---

## 4. Decisions Made and Why

1. **Same Lambda handlers invoked by FastAPI locally (`backend/local_server.py` -> `backend/handlers/`):** Guarantees zero business-logic drift between local dev (`http://localhost:8000`) and AWS Lambda (`backend/lambda_router.py`).
2. **Repository pattern (`InMemoryRepo` default vs `DynamoDBRepo` via `STORAGE_BACKEND=dynamodb`):** `boto3` is lazy-imported inside `DynamoDBRepo` so local runs and tests never require AWS SDK calls or credentials.
3. **Container-image Lambda (`backend/Dockerfile` + `DockerImageFunction`):** `ortools` + dependencies exceed standard Lambda zip size limits; container image packages `/solver`, `/backend`, and `/web/mock` cleanly.
4. **Heavy `move_penalty=500` in `resolve_with_changes` + greedy warm-start hint:** Keeps `~396–400` existing guests anchored on late RSVPs or new separation constraints while explaining every move/addition in plain English.
5. **Google Stitch Botanical Teal & Terracotta UI + inline `lucide-react` SVGs (`web/`):** Replaced external Material Symbol font ligatures with inline SVGs so icons render crisply offline and online, and wired all screens to `web/src/api.ts` with automatic mock fallback.

---

## 5. Next Person's Task List (In Order)

1. **Full Live Demo Walkthrough Locally:**
   - Start `backend` (`http://localhost:8000`) and `web` (`http://localhost:5173`).
   - Confirm header badge reads `Live API (http://localhost:8000)` and click through **Hall Floor Plan**, **Guest List**, **Constraints & Rules**, **Why Here?**, **Pin Override**, **Late RSVP (+5 Malhotra Family)**, and **Reset**.
2. **Deploy to AWS (When Ready for Cloud Demo):**
   - Start Docker Desktop, configure AWS credentials (`aws configure`), bootstrap CDK (`npx cdk bootstrap` in `/infra`), and deploy (`npx cdk deploy` in `/infra`).
   - Copy the `ApiUrl` output into `web/.env` as `VITE_API_BASE_URL=<ApiUrl>` and smoke-test `/health`, `/api/events/shaadi-2026-winter`, and `/rsvp/late` against DynamoDB.
3. **Optional Solver Speed Polish:**
   - Add `solver.parameters.relative_gap_limit = 0.02` in `solver/shaadi_solver/cp_sat_solver.py` if you want sub-2-second initial 400-guest solves.

---

## 6. Manual Steps Still Pending

- **Chrome click-through** on `http://localhost:5173` connected to `http://localhost:8000` (hard-refresh `Ctrl + Shift + R` and unregister any stale Service Worker if an old tab title persists).
- **Verify GitHub remote** (`https://github.com/preethz2567/wemakedevs`) shows the latest commit.
- **AWS account login + Docker Desktop** before running `cdk deploy` in `/infra` (do not commit `.env` secrets).
