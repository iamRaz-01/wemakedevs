# Shaadi Seating Solver — Shift Handoff

**Last updated:** 2026-12-18 23:06 IST  
**Repo:** `https://github.com/preethz2567/wemakedevs` (`main` branch, prior commit `f451e77`)  
**Deadline context:** 53-hour hackathon, 3-person shifts, local-first (no AWS creds needed locally).

---

## 1. What Is Done and Working

- **Planning & API Contract (`docs/PLAN.md`, `docs/API_CONTRACT.md`)**
  - Under-1-page architecture (`React + TS` -> `FastAPI + Mangum` -> `OR-Tools CP-SAT` + `In-Memory/JSON` locally / `DynamoDB` via CDK), single-table keys, CP-SAT formulation, hackathon cuts, 3-minute demo script, and exact JSON contracts for all 7 endpoints.
- **Mock Fixtures (`web/mock/`)**
  - `web/mock/event.json`: 400 guests, 45 tables (`capacity: 10`, `14` warm / `21` neutral / `10` draught, `14` wheelchair accessible), 2 heaters, 2 draught doors (`1200x800`), 12 wheelchairs (`412` seat-units), `40` `noDraught`, `224` `warmthPreference=2`, conflict `G011` (`Chacha Ramesh Verma`) <-> `G015` (`Mama Suresh Kapoor`).
  - `web/mock/solved-plan.json`: Valid `plan-001` (`400` guests, `0` violations, `0` split families, `G011` at `T03`, `G015` at `T07`, `95` warm satisfied, per-guest `explanation` strings).
  - `web/mock/late-rsvp-diff.json`: Valid `plan-002` adding 5-guest `FAM-099` Malhotra family (`G401` wheelchair elder, 6 seat-units) into `T04` by moving only `4` flexible friends (`FAM-062`) from `T04` -> `T28` (`396` unchanged, `405` guests, `418` seat-units, `0` violations).
- **Pure-Python Solver Package (`solver/`)**
  - `solver/pyproject.toml`, `solver/README.md`, `solver/shaadi_solver/{__init__.py,models.py,cp_sat_solver.py,explanations.py,generator.py}`, `solver/tests/test_constraints.py`.
  - `pytest` green: **8/8 tests pass** (`10.66s` total; 400-guest solve in `8.68s` `< 10s`).
  - Live `seed=42` solve verified: `78/78` multi-member families kept together, `24/25` elderly in `warm`, `0` elderly/cold-sensitive in `draughty`, grandparents in `T01`/`T02` warm accessible, feuding uncles separated at `T13`/`T14`.
- **React + TypeScript + Tailwind Web App (`web/`)**
  - Single data module `web/src/api.ts` (+ `web/src/types.ts`, `web/.env.example`) switching cleanly between `/web/mock/*.json` (`VITE_API_BASE_URL` unset or `VITE_USE_MOCK=true`) and a live REST base URL (`VITE_API_BASE_URL=http://localhost:8000`, `VITE_USE_MOCK=false`) with zero component edits.
  - Google Stitch Botanical Teal (`#005C55`), Warm Terracotta (`#8F4C30`), Cool Steel (`#1D5B85`) UI on `#F7FAF8` (`Space Grotesk` + `Geist` + `Space Mono`, Material Symbols Outlined) across all 6 screens:
    1. `web/src/components/FloorPlan.tsx`: 45-table hall layout coloured by zone (`warm`, `neutral`, `draughty`), wheelchair-accessible markers, stage/heaters/doors framing, zone/impacted filters, search, and clickable guest chips (`New`, `Moved`, `Wheelchair`, `Conflict`, `Pinned`).
    2. `web/src/components/GuestList.tsx`: Searchable/filterable 400+ guest table with 25-row pagination, inline RSVP selector (`confirmed`, `late_add`, `cancelled`), and manual table pin dropdown.
    3. `web/src/components/ConstraintsPanel.tsx`: Feuding uncles separation status + custom pair adder, wheelchair clearance compliance list, thermal/draught counts, and active pins list.
    4. `web/src/components/WhyHerePanel.tsx`: Sticky `"Why Here"` inspector with solver rationale, Late-RSVP `fromTableId -> toTableId` diff card, pin override, and family member chips.
    5. `web/src/components/ScoreCard.tsx`: Unified editorial live metric strip + calm Late-RSVP diff banner.
    6. `web/src/App.tsx`: Header actions (`Re-Solve`, `Late RSVP (+5 Family)`, `Reset`), tabs, and layout.
  - Verified `npm run typecheck` (`tsc --noEmit`) and `npm run build` (`vite build`) pass with `0` errors (`dist/` built in `4.61s`), with full `maroon`/`gold` Tailwind color scales and high-contrast white/light-gold text on all dark maroon surfaces plus smooth scroll-to-table focus.

---

## 2. What Is Half-Done or Not Started (Exact Files)

1. **Backend API & Storage Adapter (`api/` — NOT CREATED YET):**
   - No FastAPI + Mangum service exists yet for the 7 endpoints in `docs/API_CONTRACT.md` or local/DynamoDB repository switching.
2. **Schema & Endpoint Gaps Between `web/src/api.ts` + `docs/API_CONTRACT.md` and `solver/shaadi_solver/models.py`:**
   - **Field translation:** `web/mock/*.json` / `web/src/types.ts` uses camelCase (`guestId`, `familyId`, `wheelchair`, `noDraught`, `warmthPreference`, `seatUnits`, `avoidGuestIds`, `pinnedTableId`, `tableId`, `draughtRisk`, `wheelchairAccessible`, `zone: "draught"`), whereas `solver/shaadi_solver/models.py` uses snake_case (`id`, `family_id`, `age`, `needs_wheelchair`, `cold_sensitive`, `rsvp_status`, `pinned_table_id`, `wheelchair_accessible`, `zone: "draughty"`, and `constraints.separate_pairs`). The `/api` adapter must translate between them.
   - **Live-mode mutations in `web/src/api.ts`:** `updateGuestRsvpStatus` (for re-confirming/changing RSVP status) and `addSeparationConstraint` work locally in mock mode, but in live mode fall back to `/rsvp/late` (for cancellations) or `/solve` because dedicated `PATCH /api/events/{id}/guests/{guestId}/rsvp` and `POST /api/events/{id}/constraints` endpoints are not yet defined in `docs/API_CONTRACT.md` or `/api`.
   - **Mock-mode `solveSeatingPlan`:** In `web/src/api.ts`, `recomputeMockPlanFromState` handles pins and RSVP cancellations locally without running CP-SAT (so adding new constraints or pinning to an overfull table increments `hardViolations` rather than re-optimizing). Switching `VITE_API_BASE_URL` to the real FastAPI backend enables full CP-SAT re-solving.
   - **Strict `noDraught` vs soft penalty:** `solver/shaadi_solver/cp_sat_solver.py` uses heavy soft penalties (`-120` / `-150`) for `cold_sensitive`/elderly in `draughty` tables, while `docs/PLAN.md` specifies `noDraught` as a hard exclusion. Add a hard-exclusion option in `cp_sat_solver.py` if strict enforcement is desired.
3. **Solver Optimality Gap (`solver/shaadi_solver/cp_sat_solver.py`):**
   - Full 400-guest solve passes `< 10s` (`8.68s`) as `FEASIBLE` (`2325` objective, `0` split families, `0` draughty elders), hitting the `8.0s` timeout trying to prove optimality across symmetric tables. Adding `relative_gap_limit` or table symmetry breaking will drop solve time to `< 2s`.
4. **AWS CDK Infrastructure (`infra/` — NOT CREATED YET):**
   - No CDK stack exists yet for DynamoDB + Lambda + HTTP API Gateway.

---

## 3. Commands to Run Tests and the App

### How to Switch `web/src/api.ts` to a Live Backend URL
All frontend reads and mutations go exclusively through `web/src/api.ts` (zero components import `/web/mock/*.json` directly). To flip from mock fixtures to a live FastAPI or AWS API Gateway backend **without touching any React component**:
1. Copy `web/.env.example` to `web/.env`:
   ```env
   VITE_API_BASE_URL=http://localhost:8000
   VITE_USE_MOCK=false
   VITE_EVENT_ID=shaadi-2026-winter
   ```
   *(For AWS API Gateway, set `VITE_API_BASE_URL=https://<api-id>.execute-api.<region>.amazonaws.com` with no trailing slash.)*
2. Restart `npm run dev` (or rebuild `npm run build`). When `VITE_USE_MOCK` is `"false"` and `VITE_API_BASE_URL` is non-empty, `USE_MOCK_DATA` in `web/src/api.ts` automatically evaluates to `false` and routes `bootstrapEvent`, `solveSeatingPlan`, `triggerLateRsvp`, `pinGuestToTable`, `updateGuestRsvpStatus`, `addSeparationConstraint`, and `resetDemoEvent` over `fetch` to `API_BASE_URL`.

### Run the Web App (Mock Mode Ready Now)
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\web
npm run dev
```
Open `http://localhost:5173`.

### Typecheck & Build Web App
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\web
npm run typecheck
npm run build
```

### Run the Solver Test Suite
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\solver
.\.venv\Scripts\pytest.exe -v --durations=0
```

### Verify Mock Fixtures Consistency
```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs
node -e "const e=require('./web/mock/event.json'), p=require('./web/mock/solved-plan.json'), d=require('./web/mock/late-rsvp-diff.json'); console.log({guests:e.guests.length, tables:e.tables.length, assignments:p.assignments.length, metrics:p.metrics, diff:d.diff.summary})"
```

---

## 4. Decisions Made and Why

1. **Single `web/src/api.ts` boundary:** Zero components import `/web/mock/*.json`; flipping `VITE_API_BASE_URL` switches the entire UI from mocks to live FastAPI/API Gateway without touching components.
2. **Google Stitch Botanical Teal & Terracotta UI (`web/src/`):** Ported from `web/code.html` with high-contrast Material-inspired surface tokens (`#005C55`, `#8F4C30`, `#1D5B85`, `#F7FAF8`), `Space Grotesk` + `Geist` + `Space Mono` typography, 25-row Guest List pagination, collapsible Late-RSVP diff banner, and all state wired exclusively through `web/src/api.ts`.
3. **FastAPI + Mangum locally with In-Memory/JSON (`STORAGE_MODE=local`), DynamoDB in AWS:** Zero AWS credentials or Docker required for local development.
4. **OR-Tools CP-SAT with `2` seat-units per wheelchair + greedy warm-start hint (`_build_greedy_hint`):** Prevented 38 split families and 5 draughty elders at the 8s cap, achieving `78/78` families together and `0` draughty elders.
5. **Minimal-disruption re-solve (`stability_keep_bonus=100` + `AddHint`):** Late RSVPs keep `~396` guests stationary so only a small ripple of flexible guests moves.

---

## 5. Next Person's Task List (In Order)

1. **Build `/api` (FastAPI + Mangum + Adapter + Local/DynamoDB Store):**
   - Create `api/main.py`, `api/adapter.py` (camelCase <-> snake_case bridge between `API_CONTRACT.md` and `shaadi_solver`), `api/store.py` (`LocalMemoryStore` seeded from `web/mock/event.json` + `DynamoStore`), and `api/requirements.txt` (`../solver`, `fastapi`, `mangum`, `uvicorn`, `boto3`).
   - Implement the 7 endpoints from `docs/API_CONTRACT.md` (plus optional `PATCH /rsvp` and `POST /constraints` to support live edits from `GuestList` and `ConstraintsPanel`) with CORS enabled for `http://localhost:5173`.
2. **Connect `/web` to `/api` Locally:**
   - Run `uvicorn api.main:app --reload --port 8000` and `cd web && npm run dev` with `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=http://localhost:8000`.
   - Test **Re-Solve**, **Late RSVP (+5 Family)**, **Pin Override**, **RSVP Status**, and **Reset** end-to-end.
3. **Optional Solver Speed Polish:**
   - Set `solver.parameters.relative_gap_limit = 0.02` (or add symmetry breaking) in `solver/shaadi_solver/cp_sat_solver.py` and re-run `pytest -v` to drop 400-guest solve time under `2s`.
4. **Add `/infra` (AWS CDK Python Stack):**
   - Provision DynamoDB single-table (`PK`/`SK`), Python 3.12 Lambda (container image recommended for `ortools`), and HTTP API Gateway; verify `cdk synth`.

---

## 6. Manual Steps Still Pending

- **Browser smoke check of `/web` (visual click-through):** Vite dev server is already running on `http://localhost:5173` (Chrome remote debugging was not active for automated DevTools inspection). Open `http://localhost:5173` in your browser and verify all 6 screens (**Floor Plan**, **Guest List**, **Constraints**, **Why Here**, **Score Card**, and **Late RSVP (+5 Family)** -> **Reset**) by eye.
- **Verify GitHub push:** Confirm latest commit is visible on `https://github.com/preethz2567/wemakedevs`.
- **On fresh machines:** When installing `/solver`, use `pip install --default-timeout=180 --retries 10 -e ".[dev]"` if on a slow network (`ortools` wheel is ~24 MB).
- **AWS Deployment (final stage):** Configure AWS credentials and run `cdk bootstrap` + `cdk deploy` in `/infra`.
