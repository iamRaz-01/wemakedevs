# Shaadi Seating Solver — Shift Handoff

**Last updated:** 2026-12-18 21:56 IST  
**Repo:** `https://github.com/preethz2567/wemakedevs` (`main` branch, base commit `24fe477`)  
**Deadline context:** 53-hour hackathon, 3-person shifts, local-first (no AWS creds needed locally).

---

## 1. What Is Done and Working

- **Planning & Architecture (`docs/PLAN.md`)**
  - Under-1-page plan with Mermaid architecture (`React + TS` -> `FastAPI + Mangum` -> `OR-Tools CP-SAT` + `In-Memory/JSON` locally / `DynamoDB` via CDK), single-table DynamoDB keys, CP-SAT formulation, explicit scope cuts (no auth, no multi-event CRUD, no seat-index drag, no PDF export), and 3-minute demo script.
- **API Contract (`docs/API_CONTRACT.md`)**
  - Complete JSON request/response schemas and error payloads for all 7 endpoints:
    `GET /health`, `GET /api/events/{eventId}`, `POST /api/events/{eventId}/solve`, `POST /api/events/{eventId}/rsvp/late`, `PATCH /api/events/{eventId}/guests/{guestId}/pin`, `GET /api/events/{eventId}/plans/{planId}`, `POST /api/events/{eventId}/reset`.
- **Frontend Mock Fixtures (`web/mock/`)**
  - `web/mock/event.json`: 400 guests, 45 tables (`capacity: 10`, `14` warm / `21` neutral / `10` draught, `14` wheelchair accessible), 2 heaters, 2 draught doors (`1200x800`), 12 wheelchairs (`412` seat-units), `40` `noDraught`, `224` `warmthPreference=2`, mutual conflict `G011` (`Chacha Ramesh Verma`) <-> `G015` (`Mama Suresh Kapoor`).
  - `web/mock/solved-plan.json`: Valid `plan-001` (`400` guests, `0` hard violations, `0` split families, `G011` at `T03`, `G015` at `T07`, `95` high-warmth satisfied, per-guest `explanation` strings).
  - `web/mock/late-rsvp-diff.json`: Valid `plan-002` adding 5-guest `FAM-099` Malhotra family (`G401` wheelchair elder, 6 seat-units) into `T04` by moving only `4` flexible friends (`FAM-062`) from `T04` -> `T28` (`396` unchanged, `405` total guests, `418` seat-units, `0` violations).
- **Pure-Python Solver Package (`solver/`)**
  - `solver/pyproject.toml` & `solver/README.md`: Python `>=3.12`, `ortools>=9.10,<10.0`, `pydantic>=2.7,<3.0`, `pytest>=8.0,<9.0` (zero AWS dependencies).
  - `solver/shaadi_solver/models.py`: Pydantic v2 models (`Guest`, `Table`, `SolverConstraints`, `SolverWeights`, `SolveRequest`, `GuestAssignment`, `TableAssignmentSummary`, `ScoreBreakdown`, `SolveResult`).
  - `solver/shaadi_solver/cp_sat_solver.py`: `solve_seating(request)` with preflight infeasibility checks (`_diagnose_preflight`), greedy warm-start hint (`_build_greedy_hint`), CP-SAT hard constraints (1 table per active guest, seat-unit capacity where wheelchair=`2`, wheelchair only at `wheelchair_accessible=True` with `>= 2` spare capacity & `<= effective_max_wheelchairs`, `separate_pairs`, `pinned_table_id`) and weighted soft constraints (elderly/cold-sensitive in `warm` and away from `draughty`, family cohesion via `fam_used` vars, minimal-disruption `previous_plan` stability).
  - `solver/shaadi_solver/explanations.py`: `build_guest_explanation` + `build_score_breakdown`.
  - `solver/shaadi_solver/generator.py`: `generate_wedding_dataset(seed=42)` producing 400 Indian-wedding guests in families of `3–8`, `25` elderly (`age >= 65`), `6` wheelchair users, `46` tables (`capacity=10`), and `("G011", "G015")` in `separate_pairs`.
  - `solver/shaadi_solver/__init__.py`: Exports models, `solve_seating`, `solve_json`, `generate_wedding_dataset`.
  - `solver/tests/test_constraints.py`: 8 passing tests (`pytest` green in `10.66s`, 400-guest solve in `8.68s`, live `seed=42` solve gave `78/78` families together, `24/25` elderly in `warm`, `0` elderly/cold-sensitive in `draughty`, all 4 grandparents in `T01`/`T02` warm, uncles separated at `T13`/`T14`).
- **Git hygiene:** `.gitignore` excludes `solver/.venv/`, `__pycache__/`, `.pytest_cache/`, `node_modules/`, `dist/`.

---

## 2. What Is Half-Done or Not Started (Exact Files)

1. **Backend API & Storage Adapter (`api/` — NOT CREATED YET):**
   - No FastAPI + Mangum app exists yet. All 7 endpoints in `docs/API_CONTRACT.md` need implementation, plus `STORAGE_MODE=local` (in-memory/JSON seeded from `web/mock/event.json`) and `STORAGE_MODE=dynamodb` (`boto3` single-table repository).
2. **Schema Bridge Between `docs/API_CONTRACT.md` (`web/mock/`) and `solver/` (`solver/shaadi_solver/models.py`):**
   - `web/mock/event.json` / `API_CONTRACT.md` uses camelCase (`guestId`, `familyId`, `wheelchair`, `noDraught`, `warmthPreference`, `seatUnits`, `avoidGuestIds`, `pinnedTableId`, `tableId`, `draughtRisk`, `wheelchairAccessible`, `zone: "draught"`).
   - `solver/shaadi_solver/models.py` uses snake_case (`id`, `family_id`, `age`, `needs_wheelchair`, `cold_sensitive`, `rsvp_status`, `pinned_table_id`, `wheelchair_accessible`, `zone: "draughty"`, and `constraints.separate_pairs` instead of per-guest `avoidGuestIds`). `Table.normalize_zone` already maps `"draught"` -> `"draughty"`, **but the API layer must translate guest/table/constraint fields between `API_CONTRACT.md` and `SolveRequest`/`SolveResult`**.
   - Note on `noDraught` vs `cold_sensitive`: `solver/shaadi_solver/cp_sat_solver.py` treats `cold_sensitive` / elderly in `draughty` as a strong soft penalty (`-120` / `-150`), whereas `docs/PLAN.md` describes `noDraught` as a hard exclusion on `draughtRisk=true` tables. Add an optional hard-constraint filter in `cp_sat_solver.py` (or in the API adapter when `noDraught=True`) if strict hard exclusion is desired.
3. **Solver Optimality Proof vs Timeout (`solver/shaadi_solver/cp_sat_solver.py`):**
   - `test_seeded_400_guest_generator_and_solve_under_10s` passes (`8.68s`) and finds a strong `FEASIBLE` solution (`2325` objective, `0` split families, `0` draughty elders), **but hits the `8.0s` timeout** before proving `OPTIMAL` due to symmetry across identical tables. Works reliably under `<10s`, though adding `relative_gap_limit` or table symmetry-breaking would drop solve time to `<1–2s` for snappier live demos.
4. **React + TypeScript Frontend (`web/src/`, `web/package.json` — NOT CREATED YET):**
   - Only `web/mock/*.json` exists; no Vite/React app has been scaffolded yet.
5. **AWS CDK Infrastructure (`infra/` — NOT CREATED YET):**
   - No CDK app exists yet for DynamoDB + Lambda + HTTP API Gateway.

---

## 3. Commands to Run Tests and Verify Fixtures

### Run the Solver Test Suite (from repo root)
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\solver
.\.venv\Scripts\pytest.exe -v --durations=0
```
*(Expected: `8 passed` in ~10–11s; `test_seeded_400_guest_generator_and_solve_under_10s` under `10s`.)*

### Run a Live 400-Guest Solve & Inspect Output
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\solver
.\.venv\Scripts\python.exe -c "from shaadi_solver import generate_wedding_dataset, solve_seating; res = solve_seating(generate_wedding_dataset(seed=42)); print(res.status, res.score_breakdown.model_dump_json(indent=2))"
```

### Verify Mock Fixtures Consistency (`web/mock/*.json`)
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs
node -e "const e=require('./web/mock/event.json'), p=require('./web/mock/solved-plan.json'), d=require('./web/mock/late-rsvp-diff.json'); console.log({guests:e.guests.length, tables:e.tables.length, assignments:p.assignments.length, metrics:p.metrics, diff:d.diff.summary})"
```

### Run the Web App / API Server
- **Not runnable yet:** `/api` and `/web` app code have not been scaffolded yet (see Task List below). Once created:
  - Backend local server target: `uvicorn api.main:app --reload --port 8000`
  - Frontend local server target: `cd web && npm run dev` (or `pnpm dev`)

---

## 4. Decisions Made and Why

1. **FastAPI + Mangum locally with In-Memory/JSON store (`STORAGE_MODE=local`), DynamoDB in AWS:** Zero AWS credentials or Docker needed locally; same FastAPI app deploys cleanly to Lambda.
2. **OR-Tools CP-SAT with `2` seat-units per wheelchair + `45–46` table capacity buffer:** Guarantees wheelchair clearance (`wheelchair_accessible=True` and spare space) and leaves ~38–54 spare seat-units so late-RSVP families fit without violating capacity.
3. **Greedy warm-start hint (`_build_greedy_hint`) + tuned weights in `cp_sat_solver.py` / `models.py`:** Without the hint, pure CP-SAT split `38/78` families and put `5` elderly in draughty zones at the `8s` timeout; with the hint + tuned weights (`family_split_penalty=200`, `elderly_draughty_penalty=150`), `78/78` families stay together and `0` elders sit in draughty zones.
4. **Minimal-disruption re-solve (`stability_keep_bonus=100` + `AddHint`):** Late RSVPs anchor to `previous_plan` so only a handful of flexible guests shift rather than scrambling all 400 seats.
5. **Hackathon cuts:** No Cognito/login, no multi-event CRUD, no seat-number ordering inside a round table, no PDF export.

---

## 5. Next Person's Task List (In Order)

1. **Build `/api` (FastAPI + Mangum + Local/DynamoDB Store):**
   - Create `api/main.py`, `api/adapter.py` (map `docs/API_CONTRACT.md` camelCase <-> `shaadi_solver` snake_case, and enforce `noDraught` hard rule if needed), `api/store.py` (`LocalMemoryStore` seeded from `web/mock/event.json` + `DynamoStore` via `boto3`), and `api/requirements.txt` (referencing `../solver` + `fastapi` + `mangum` + `uvicorn`).
   - Implement all 7 endpoints from `docs/API_CONTRACT.md` and add CORS for `http://localhost:5173`.
   - Test all endpoints locally with `uvicorn api.main:app --port 8000` (zero AWS creds).
2. **Build `/web` (React + TypeScript + Vite Frontend):**
   - Scaffold `web/` with Vite React-TS (`npm create vite@latest` or manual `package.json`, keeping `web/mock/*.json` intact).
   - Build 3 core views from `docs/PLAN.md`:
     1) **2D Venue Map (`1200x800` SVG):** Stage, glowing north heaters (`H1`, `H2`), south cold doors (`D1`, `D2`), 45 clickable tables colored by zone/occupancy/wheelchair badge.
     2) **Table & Guest Inspector Drawer:** Per-guest `"why here"` `explanation`, conflict badges (`G011` vs `G015`), pin/unpin toggle (`PATCH /pin`).
     3) **Solve & Late-RSVP Diff Overlay:** **Solve Seating** button, **Simulate Late RSVP (+5 Malhotra family, 1 wheelchair)** button, **Reset** button, and highlighted before/after badges on impacted tables (`T04`, `T28`).
   - Support mock-mode fallback directly from `web/mock/*.json` when `VITE_USE_MOCK=true`, then wire to `http://localhost:8000`.
3. **Speed Up 400-Guest CP-SAT Solve (Optional Polish, `<2s`):**
   - In `solver/shaadi_solver/cp_sat_solver.py`, set `solver.parameters.relative_gap_limit = 0.02` or break symmetry across identical tables so `test_seeded_400_guest_generator_and_solve_under_10s` finishes in `<2s` instead of waiting for the `8s` cap. Re-run `pytest -v`.
4. **Add `/infra` (AWS CDK Python Stack):**
   - Create `infra/` deploying DynamoDB single-table (`PK`/`SK`), Python 3.12 Lambda (container image recommended because `ortools` + dependencies exceed standard zip comfort, or Lambda layer), and HTTP API Gateway pointing to `api.main.handler`.
   - Verify `cdk synth` succeeds locally before deploying.

---

## 6. Manual Steps Still Pending

- **Verify GitHub remote:** Confirm all commits (including this `HANDOFF.md`) are visible on `https://github.com/preethz2567/wemakedevs`.
- **On Shift B/C machines:** Create `solver/.venv` and install with `pip install --default-timeout=180 --retries 10 -e ".[dev]"` if on a slow network (`ortools` wheel is ~24 MB).
- **AWS Deployment (when ready):** Run `aws configure` / `cdk bootstrap` / `cdk deploy` in `/infra` (only needed at the end; all local dev & demo works without AWS credentials).
- **Live Demo Rehearsal:** Walk through the 4-step, 3-minute script in `docs/PLAN.md` end-to-end and confirm `POST /api/events/shaadi-2026-winter/reset` cleanly restores the 400-guest seed.
