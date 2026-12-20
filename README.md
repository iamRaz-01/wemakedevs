# Bandhan — Shaadi Seating Solver

**Constraint-based winter wedding seating optimization with minimal-disruption late-RSVP re-planning on serverless AWS.**

[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![OR-Tools CP-SAT](https://img.shields.io/badge/OR--Tools-CP--SAT-4285F4)](https://developers.google.com/optimization)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![AWS CDK](https://img.shields.io/badge/AWS%20CDK-2.170-FF9900?logo=amazonaws&logoColor=white)](https://aws.amazon.com/cdk/)
[![AWS Lambda](https://img.shields.io/badge/AWS%20Lambda-Container-FF9900?logo=awslambda&logoColor=white)](https://aws.amazon.com/lambda/)
[![Amazon DynamoDB](https://img.shields.io/badge/Amazon%20DynamoDB-Single--Table-4053D6?logo=amazondynamodb&logoColor=white)](https://aws.amazon.com/dynamodb/)

---

## 1. Project Overview

**Bandhan — Shaadi Seating Solver** is a full-stack constraint optimization application built for **AWS Winter Hacks**. It solves the combinatorial seating problem for a 400-guest Indian winter wedding reception across 45 banquet tables, balancing wheelchair accessibility, thermal comfort near patio heaters, draught avoidance, family cohesion, interpersonal separation constraints, and last-minute RSVP changes without reshuffling already-seated guests.

- **Live Demonstration:** [https://bandhan.amplify.app](https://bandhan.amplify.app) *(configured for manual AWS Amplify Hosting deployment)*
- **Target AWS Region:** `ap-south-1`
- **Local-First Architecture:** Runs end-to-end locally with zero AWS credentials via an in-memory repository seeded from mock JSON fixtures, while sharing the exact same Lambda handler functions for AWS production execution.

---

## 2. Problem Statement

Organizing seating for large Indian winter weddings presents simultaneous logistical, physical, and social constraints that break down under manual spreadsheet allocation:

- **Limited Warm-Zone Capacity:** In an outdoor or semi-open winter banquet hall, guests overwhelmingly prefer tables near patio heaters. In the baseline 400-guest dataset, 224 guests express high warmth preference (`warmthPreference = 2`), while only 14 tables (140 seat-units) sit in the `warm` zone.
- **Elderly Comfort and Draught Exposure:** Grandparents and cold-sensitive elders must be prioritized for warm tables and kept away from `draughty` tables near entrance and service doors.
- **Wheelchair Accessibility:** Wheelchair users require tables marked `wheelchairAccessible` with enforced `maxWheelchairs` limits (up to 2 per accessible table) and 2 seat-units per wheelchair guest to account for aisle clearance.
- **Family Cohesion:** Multi-member families should remain seated together at the same table rather than split across the hall.
- **Guest Separation Requirements:** Known interpersonal conflicts (for example, `G011` and `G015` in the baseline event) must never share a table.
- **Late RSVPs and Minimal Disruption:** Last-minute family additions, cancellations, or new separation requests routinely arrive hours before the reception. Re-solving from scratch often reshuffles dozens or hundreds of previously notified guests; a practical planner must absorb changes into buffer capacity with minimal movement.

Manual allocation cannot guarantee zero hard-constraint violations at 400-guest scale or compute minimal-diff re-assignments in seconds.

---

## 3. Proposed Solution

Bandhan models wedding seating as an integer linear constraint-satisfaction and optimization problem using **Google OR-Tools CP-SAT** (`solver/shaadi_solver/cp_sat_solver.py`).

### Hard Constraints (Strictly Enforced)

1. **Single Table Assignment:** Every active guest (`rsvpStatus` in `{"confirmed", "late_add"}`) is assigned to exactly one compatible table. Cancelled or pending guests are excluded.
2. **Table Capacity in Seat-Units:** Total seat-units at each table cannot exceed `table.capacity` (`seat_units = 2` if `needs_wheelchair` else `1`).
3. **Wheelchair Accessibility & Per-Table Caps:** Guests with `needs_wheelchair = True` can only be assigned to tables where `wheelchair_accessible = True`, `capacity >= 2`, and `max_wheelchairs >= 1`, and the number of wheelchair guests at a table cannot exceed `effective_max_wheelchairs`.
4. **Separation Pairs:** For every `(u, v)` in `constraints.separate_pairs`, guests `u` and `v` cannot be assigned to the same table.
5. **Manual Pins:** Any guest with `pinned_table_id` set is locked exclusively to that table.

Before invoking CP-SAT, `_diagnose_preflight` performs fast pre-flight feasibility checks (total seat-units vs. capacity, wheelchair demand vs. accessible slots, invalid pins, and conflicting pins on separated pairs) and returns structured conflict explanations (`422 INFEASIBLE_PLAN`) if impossible.

### Soft Constraints & Objective Terms (Integer Maximization)

- **Warmth & Draught Comfort:**
  - Elderly (`age >= 65` by default) at `warm` table: `+50` (`elderly_warm_bonus`)
  - Cold-sensitive at `warm` table: `+40` (`cold_sensitive_warm_bonus`)
  - Elderly at `draughty` table: `-150` (`elderly_draughty_penalty`)
  - Cold-sensitive at `draughty` table: `-120` (`cold_sensitive_draughty_penalty`)
  - Other guests at `draughty` table: `-5` (`default_draughty_penalty`)
- **Family Cohesion:**
  - Each extra table occupied by a multi-member family incurs `-200` (`family_split_penalty`), doubled (`keep_together_multiplier = 2`, i.e., `-400`) for families in `constraints.keep_together`.
- **Stability Penalty / Retention Bonus (Re-Optimization):**
  - When `previous_plan` is supplied (initial re-solve or late RSVP), keeping an existing guest at their prior table awards `+100` (`stability_keep_bonus`), or `+500` in `resolve_with_changes` (unless overridden by `weights`).

---

## 4. Core Features

- **Automated CP-SAT Seating Optimization:** Seats 400 guests across 45 tables with zero hard violations, seeded with a greedy feasible warm-start hint (`_build_greedy_hint`).
- **Interactive 2D Hall Floor Plan:** Displays all 45 tables grouped/positioned with thermal zones (`warm`, `neutral`, `draughty`), patio heaters, draught doors, seat-unit utilization, wheelchair badges, and diff overlays (`web/src/components/FloorPlan.tsx`).
- **Guest Management & Filtering:** Searchable, filterable guest directory with RSVP status updates and table assignment inspection (`web/src/components/GuestList.tsx`).
- **Accessibility & Warmth-Aware Allocation:** Reserves wheelchair-accessible slots and prioritizes elders/cold-sensitive guests for warm tables.
- **Family Grouping & Guest Separation:** Preserves family units and allows adding live separation constraints (`web/src/components/ConstraintsPanel.tsx`).
- **Manual Seating Overrides:** Pin or unpin individual guests to specific tables and re-solve around those locks.
- **Late-RSVP Re-Optimization & Diff View:** Simulates adding the 5-guest Malhotra family (`G401`–`G405`, including 1 wheelchair user) and computes a structured diff (`added`, `removed`, `moved`, `unchanged`, `scoreDelta`).
- **Seating Rationale & Explainability:** Deterministic plain-English per-guest explanations (`solver/shaadi_solver/explanations.py`, `web/src/components/WhyHerePanel.tsx`) and overall scorecard metrics (`web/src/components/ScoreCard.tsx`).
- **Single-Table DynamoDB & Local Persistence:** Stores event metadata, guests, and plans in DynamoDB when `STORAGE_BACKEND=dynamodb`, or in `InMemoryRepo` locally.
- **Runtime Bearer-Token Protection:** Protects state-changing `POST`/`PATCH`/`PUT`/`DELETE` endpoints via a runtime `Authorization: Bearer <token>` input in the UI header.

---

## 5. System Architecture

The diagram below separates **runtime request flow** (solid arrows) from **infrastructure & container deployment flow** (dashed arrows):

```mermaid
flowchart TB
  subgraph Client["Client & Hosting"]
    User["Wedding Planner Browser"]
    Amplify["AWS Amplify Hosting (Static React + TS)"]
  end

  subgraph AWS_Runtime["AWS Serverless Runtime (ap-south-1)"]
    APIGW["Amazon API Gateway HTTP API v2 (CORS + Throttle 5 rps / 10 burst)"]
    Lambda["AWS Lambda Container (Python 3.12, 2048 MB, 30s timeout)"]
    Router["backend/lambda_router.py (Bearer Auth + Route Dispatch)"]
    Solver["OR-Tools CP-SAT Engine (shaadi_solver)"]
    DDB[("Amazon DynamoDB Single-Table PK/SK")]
    CW["Amazon CloudWatch Logs (7-day retention)"]
  end

  subgraph Deploy_Pipeline["Deployment & IaC Pipeline"]
    Dev["Developer Workstation + Docker Engine"]
    CDK["AWS CDK (infra/lib/shaadi-stack.ts)"]
    CFN["AWS CloudFormation"]
    ECR["Amazon ECR Container Registry"]
  end

  User -->|"HTTPS Static Assets"| Amplify
  User -->|"HTTPS JSON + Bearer Token (Mutations)"| APIGW
  APIGW -->|"AWS_PROXY v2.0"| Lambda
  Lambda --> Router
  Router --> Solver
  Router -->|"STORAGE_BACKEND=dynamodb"| DDB
  Lambda -.->|"Structured Logs"| CW

  Dev -.->|"cdk synth / cdk deploy"| CDK
  CDK -.->|"Push Image Asset"| ECR
  CDK -.->|"Provision Stack"| CFN
  CFN -.->|"Deploy"| APIGW & Lambda & DDB & CW
  ECR -.->|"Container Image"| Lambda
```

---

## 6. Optimization Engine

### Decision Variables

For each active guest $g \in G_{\text{active}}$ and each compatible table $t \in T_g$ (filtered by wheelchair accessibility, `capacity >= 2`, `max_wheelchairs >= 1`, and `pinned_table_id` if present):

$$x_{g,t} \in \{0, 1\}$$

where $x_{g,t} = 1$ indicates guest $g$ is seated at table $t$. For multi-member families $f \in F_{\ge 2}$ and each table $t$, an auxiliary boolean indicator $u_{f,t} \in \{0, 1\}$ tracks whether family $f$ occupies table $t$.

### Hard Constraints

1. **Exactly one table per active guest:**
   $$\sum_{t \in T_g} x_{g,t} = 1 \quad \forall g \in G_{\text{active}}$$
2. **Seat-unit capacity per table** ($s_g = 2$ for wheelchair guests, $1$ otherwise):
   $$\sum_{g : t \in T_g} s_g \, x_{g,t} \le C_t \quad \forall t \in T$$
3. **Wheelchair limit per accessible table:**
   $$\sum_{g \in G_{\text{wc}} : t \in T_g} x_{g,t} \le W_t \quad \forall t \in T_{\text{accessible}}$$
4. **Separation pairs:**
   $$x_{u,t} + x_{v,t} \le 1 \quad \forall (u, v) \in P_{\text{sep}}, \; \forall t \in T_u \cap T_v$$
5. **Family occupancy linking** (for $m \in f$ with $t \in T_m$):
   $$x_{m,t} \le u_{f,t}, \qquad u_{f,t} \le \sum_{m \in f : t \in T_m} x_{m,t}$$

### Objective Function

CP-SAT maximizes the integer linear objective:

$$\max \sum_{g \in G_{\text{active}}} \sum_{t \in T_g} c_{g,t} \, x_{g,t} \;-\; \sum_{f \in F_{\ge 2}} p_f \sum_{t \in T} u_{f,t}$$

where:
- $c_{g,t}$ combines thermal comfort bonuses (`+50` elderly warm, `+40` cold-sensitive warm), draught penalties (`-150` elderly draughty, `-120` cold-sensitive draughty, `-5` default draughty), and stability retention (`+100` default or `+500` in `resolve_with_changes` when $t = \text{prev}(g)$).
- $p_f = 200$ (`family_split_penalty`), or $400$ when $f \in \text{keep\_together}$.

### Termination & Solver Statuses

- **Search Parameters:** `max_time_in_seconds = request.timeout_seconds` (default `8.0s`, capped at `10.0s`) and `num_search_workers = 8`.
- **`OPTIMAL`:** CP-SAT proved no higher-objective solution exists within the time budget (common on small/medium instances).
- **`FEASIBLE`:** CP-SAT found a valid solution satisfying all hard constraints (typically seeded/improved from `_build_greedy_hint`), and reached the `8.0s` time limit while exploring symmetric table permutations.
- **`INFEASIBLE`:** Either `_diagnose_preflight` or CP-SAT proved no assignment satisfies all hard constraints.

---

## 7. Technologies Used

| Category | Technology | Purpose |
| --- | --- | --- |
| **Frontend** | React `18.3`, TypeScript `5.6`, Vite `6.0`, Tailwind CSS `3.4`, `lucide-react` | Interactive 2D floor plan, guest filtering, diff view, runtime Bearer-token UI |
| **Backend** | Python `3.12`, FastAPI `>=0.115`, Uvicorn `>=0.30`, Pydantic `>=2.7` | Local ASGI dev server and unified Lambda proxy handler dispatch |
| **Optimization** | Google OR-Tools CP-SAT (`>=9.10,<10.0`) | Integer constraint-satisfaction and weighted seating optimization |
| **Database** | Amazon DynamoDB (`PAY_PER_REQUEST`), `InMemoryRepo` (local) | Single-table persistence (`PK`/`SK`) in AWS; zero-credential JSON seed locally |
| **Containerization** | Docker (`public.ecr.aws/lambda/python:3.12`) | Packages `/solver`, `/backend`, `ortools`, `boto3`, `pydantic`, and seed JSON |
| **Cloud Infrastructure** | AWS CDK (`aws-cdk-lib ^2.170.0`), CloudFormation, API Gateway HTTP API v2, AWS Lambda, Amazon ECR, AWS Amplify Hosting | Infrastructure as Code, serverless compute, routing, container registry, static hosting |
| **Security** | Runtime Bearer token (`hmac.compare_digest`), API Gateway throttling, IAM least-privilege table grants, `NoEcho` CDK parameter | Protects mutation routes, limits burst concurrency, avoids hardcoded secrets |
| **Testing & Monitoring** | `pytest`, `httpx`, TypeScript (`tsc --noEmit`), Amazon CloudWatch Logs | Automated solver/handler unit tests, type checking, 7-day log retention |

---

## 8. AWS Infrastructure

All backend cloud resources are defined in [infra/lib/shaadi-stack.ts](infra/lib/shaadi-stack.ts) and deployed to **`ap-south-1`**:

- **Why Serverless Architecture:** Wedding planning traffic is bursty and intermittent. API Gateway HTTP API v2 + Lambda + on-demand DynamoDB eliminates idle EC2/RDS costs while scaling automatically within account limits.
- **Why Container-Image Lambda (`DockerImageFunction`):** `ortools` and its native C++ shared libraries exceed the standard Lambda ZIP deployment size limit. A `linux/amd64` container image (`2048 MB` memory, `30s` timeout) packages `shaadi_solver`, `backend`, `boto3`, and baseline seed files cleanly.
- **Why Single-Table DynamoDB:** `ShaadiSeatingTable` (`PK = EVENT#<eventId>`, `SK = META | GUEST#<guestId> | PLAN#<planId>`) with `PAY_PER_REQUEST` billing supports fast single-partition event queries (`402` items) with zero provisioned capacity overhead.
- **API Gateway Routing & Throttling:** `ShaadiHttpApi` exposes 14 RESTful paths (15 routes) over `$default` stage with `ThrottlingRateLimit: 5` req/s and `ThrottlingBurstLimit: 10`, matching the account's `10` concurrent Lambda execution quota.
- **CloudWatch Log Retention:** `SolverLambdaLogGroup` enforces `RetentionInDays: 7` to control log storage costs.
- **Amplify Hosting & Cost Efficiency:** Static React build (`~77 KB` gzipped) is packaged via [amplify.yml](amplify.yml) or manual ZIP upload for low-cost CDN hosting. Under light/demo traffic in `ap-south-1`, DynamoDB, Lambda, and API Gateway fit largely within AWS Free Tier limits, with ECR container image storage above 500 MB as the primary nominal cost (< \$1/month).

---

## 9. Application Workflow

```mermaid
sequenceDiagram
  actor Planner as Wedding Planner (React UI)
  participant APIGW as API Gateway HTTP API
  participant Router as Lambda Router (Auth + Dispatch)
  participant Solver as OR-Tools CP-SAT
  participant DDB as DynamoDB / InMemoryRepo

  Planner->>APIGW: GET /api/events/shaadi-2026-winter
  APIGW->>Router: Proxy GET event
  Router->>DDB: Query PK = EVENT#shaadi-2026-winter
  DDB-->>Router: Event + 400 Guests (auto-seeds on first access)
  Router-->>Planner: 200 OK (Event + latestPlanId)

  Planner->>APIGW: POST /api/events/shaadi-2026-winter/solve (Bearer Token)
  APIGW->>Router: Proxy POST solve
  Router->>Router: Verify Authorization Bearer Token
  Router->>Solver: _diagnose_preflight() + solve_seating()
  Solver-->>Router: SolveResult (FEASIBLE/OPTIMAL, explanations)
  Router->>DDB: Save PLAN#plan-002 & update META.latestPlanId
  Router-->>Planner: 200 OK (SeatingPlan JSON)

  Planner->>APIGW: POST /api/events/shaadi-2026-winter/rsvp/late (Bearer Token)
  APIGW->>Router: Proxy POST rsvp/late (+5 Malhotra Family)
  Router->>DDB: Load Event + Base Plan
  Router->>Solver: resolve_with_changes(snapshot, changes)
  Solver-->>Router: ResolveResult + PlanDiff (minimal moves)
  Router->>DDB: Persist updated guests & new plan
  Router-->>Planner: 200 OK (newPlan + diff)
```

---

## 10. Performance and Validation

### Automated Test Suites (Verified Locally)

| Suite | Command | Scope | Result |
| --- | --- | --- | --- |
| **Solver Unit & Constraint Tests** | `.\.venv\Scripts\pytest.exe -v` (in `solver/`) | Hard capacity, wheelchair clearance, separation pairs, thermal comfort, 400-guest solve & late-RSVP diff | **12 passed** (`22.20s` latest run) |
| **Backend Handler & Auth Tests** | `..\solver\.venv\Scripts\pytest.exe -v` (in `backend/`) | `InMemoryRepo` (zero `boto3` import), validation, solve/score/publish, late RSVP, FastAPI, Bearer auth | **7 passed** (`1.86s` latest run) |
| **Frontend Typecheck & Build** | `npm run typecheck && npm run build` (in `web/`) | TypeScript strict check + Vite production bundle | **0 errors** (`25.39s` latest run) |
| **CDK Synthesis** | `npm run build && npx cdk synth --no-lookups` (in `infra/`) | CloudFormation template & IAM generation | **Passed** |

### Baseline & Live AWS Benchmarks

| Environment | Workload | Key Verified Metrics | Observed Timing |
| --- | --- | --- | --- |
| **Local Python (`pytest`)** | 400-guest initial solve (`45` tables, `450` seat-units, `412` used) | `0` hard violations, `12` wheelchairs seated, `40` `noDraught` protected | `~8.64s`–`8.77s` |
| **Local Python (`pytest`)** | 400-guest + 5-guest Malhotra late RSVP (`resolve_with_changes`) | `0` hard violations, `5` added, `0` existing guests moved (`400` unchanged) | `< 10s` (`~5s` solver; `5.94s` local HTTP round-trip) |
| **Live AWS Lambda (`ap-south-1`)** | `GET /health` (warm) | `storage: "dynamodb"` | `1.74–2.76 ms` Lambda (`138.9 ms` E2E) |
| **Live AWS Lambda (`ap-south-1`)** | `GET /api/events/shaadi-2026-winter` (auto-seed 402 DDB items) | `45` tables, `400` guests, `1` plan persisted | `530.41 ms` Lambda (`914.4 ms` E2E) |
| **Live AWS Lambda (`ap-south-1`)** | `POST /api/events/shaadi-2026-winter/solve` (unauthenticated) | Rejected with `401 UNAUTHORIZED` | `1.54 ms` Lambda (`173.0 ms` E2E) |
| **Live AWS Lambda (`ap-south-1`)** | `POST /api/events/shaadi-2026-winter/solve` (authenticated) | `400` guests seated, `0` hard violations, `FEASIBLE` | `9,645 ms` solver execution *(user-reported live test)* |

> **Cold-Start Observation:** On the very first container invocation in AWS Lambda, the 10-second `INIT` phase timed out (`INIT_REPORT Init Duration: 9999.70 ms Status: timeout`) while importing `ortools`, `pydantic`, and `boto3`, then completed on the invoke phase (`1269.03 ms`, `190 MB` peak memory out of `2048 MB`). Subsequent warm invocations ran in `1.5–530 ms`.

---

## 11. API Reference

All routes are defined in [backend/lambda_router.py](backend/lambda_router.py) and [backend/local_server.py](backend/local_server.py).

- **Authentication:** `GET` and `OPTIONS` routes are public. All `POST`, `PATCH`, `PUT`, and `DELETE` routes require `Authorization: Bearer <token>` when `API_AUTH_TOKEN` is configured (or fail closed with `401` in `dynamodb` mode if unset).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns service health, active storage (`memory` or `dynamodb`), and solver engine |
| `POST` | `/api/validate` | Bearer | Validates an inline event/plan payload without persisting |
| `GET` | `/api/events/{eventId}` | Public | Fetches event metadata, venue layout, tables, and guests (auto-seeds default demo event) |
| `POST` | `/api/events/{eventId}/validate` | Bearer | Validates stored event or provided plan for hard/soft constraint violations |
| `POST` | `/api/events/{eventId}/solve` | Bearer | Runs CP-SAT optimization and persists the resulting plan |
| `GET` | `/api/events/{eventId}/score` | Public | Scores the latest stored plan (`score_breakdown`) |
| `POST` | `/api/events/{eventId}/score` | Bearer | Scores a submitted plan or stored event |
| `POST` | `/api/events/{eventId}/publish` | Bearer | Marks a plan as published (`planId` in body or latest) |
| `POST` | `/api/events/{eventId}/plans/{planId}/publish` | Bearer | Marks a specific `planId` as published |
| `POST` | `/api/events/{eventId}/rsvp` | Bearer | Applies RSVP additions, dropouts, or new separation pairs with minimal-disruption re-solve |
| `POST` | `/api/events/{eventId}/rsvp/late` | Bearer | Alias for `/rsvp` used by the frontend late-RSVP workflow |
| `GET` | `/api/events/{eventId}/plans/{planId}` | Public | Retrieves a stored plan (`planId`, `latest`, or `published`) |
| `PATCH` | `/api/events/{eventId}/guests/{guestId}/pin` | Bearer | Pins or unpins a guest (`{"pinnedTableId": "T05" \| null}`) |
| `PATCH` | `/api/events/{eventId}/guests/{guestId}/rsvp` | Bearer | Updates a guest's `rsvpStatus` (`confirmed` \| `late_add` \| `cancelled`) |
| `POST` | `/api/events/{eventId}/reset` | Bearer | Resets the demo event back to the 400-guest baseline seed |

### Example Request & Responses

**`POST /api/events/shaadi-2026-winter/solve`**
```json
{
  "timeoutMs": 8000
}
```

**`200 OK` (truncated)**
```json
{
  "planId": "plan-002",
  "eventId": "shaadi-2026-winter",
  "solverStatus": "FEASIBLE",
  "solveTimeMs": 8640,
  "metrics": {
    "totalGuests": 400,
    "totalSeatUnitsUsed": 412,
    "totalCapacity": 450,
    "hardViolations": 0,
    "familiesSplit": 0,
    "warmRequestsTotal": 224,
    "warmRequestsSatisfied": 95,
    "noDraughtProtected": 40,
    "wheelchairsSeated": 12
  }
}
```

**Error Responses:**
- `400 INVALID_JSON` / `INVALID_RSVP_STATUS` / `MISSING_GUEST_ID`
- `401 UNAUTHORIZED`: `{"error": "UNAUTHORIZED", "message": "Valid Bearer token required for state-changing requests."}`
- `404 EVENT_NOT_FOUND` / `PLAN_NOT_FOUND` / `NOT_FOUND`
- `422 INFEASIBLE_PLAN`: `{"error": "INFEASIBLE_PLAN", "message": "...", "conflicts": [{"code": "CONSTRAINT_CONFLICT", "detail": "..."}]}`

---

## 12. Repository Structure

```text
.
├── amplify.yml                        # AWS Amplify Hosting build spec (appRoot: web)
├── backend/
│   ├── Dockerfile                     # Python 3.12 Lambda container image definition
│   ├── lambda_router.py               # API Gateway v1/v2 router + Bearer auth guard
│   ├── local_server.py                # FastAPI local dev server wrapping handlers
│   ├── pyproject.toml                 # Backend dependencies & pytest config
│   ├── handlers/                      # Route handlers (events, solve, rsvp, validate, score, publish, get_plan)
│   ├── repositories/                  # Repository abstraction (InMemoryRepo, DynamoDBRepo)
│   ├── shared/                        # API schema adapters & HTTP helpers
│   └── tests/test_handlers.py         # Backend handler, FastAPI & auth tests
├── docs/
│   ├── API_CONTRACT.md                # Endpoint payload schemas
│   ├── HANDOFF.md                     # Engineering shift handoff notes
│   └── PLAN.md                        # Initial hackathon architecture & demo plan
├── infra/
│   ├── bin/infra.ts                   # CDK app entrypoint
│   ├── cdk.json                       # CDK context & ts-node command
│   ├── package.json                   # CDK TypeScript dependencies
│   └── lib/shaadi-stack.ts            # DynamoDB, Lambda, CloudWatch Logs, API Gateway stack
├── solver/
│   ├── pyproject.toml                 # Pure-Python solver package & OR-Tools dependency
│   ├── shaadi_solver/
│   │   ├── cp_sat_solver.py           # OR-Tools CP-SAT model, greedy hint & resolve_with_changes
│   │   ├── explanations.py            # Deterministic plain-English rationale & score breakdown
│   │   ├── generator.py               # Deterministic 400-guest synthetic dataset generator
│   │   └── models.py                  # Pydantic v2 domain models & weights
│   └── tests/test_constraints.py      # Solver constraint & performance tests
└── web/
    ├── .env.example                   # Frontend environment variable template
    ├── index.html                     # HTML entry point & Bandhan branding
    ├── package.json                   # React, Vite, Tailwind dependencies
    ├── mock/                          # Offline synthetic fixtures (event, solved-plan, late-rsvp-diff)
    ├── public/favicon.svg             # Bandhan lotus crest icon
    └── src/
        ├── api.ts                     # Single API client + runtime sessionStorage Bearer token
        ├── App.tsx                    # Main workspace, header controls & token input
        ├── types.ts                   # TypeScript domain types
        └── components/                # FloorPlan, GuestList, ConstraintsPanel, ScoreCard, WhyHerePanel
```

---

## 13. Local Development Setup

### Prerequisites
- Python `3.12+`
- Node.js `20+` (verified on `v24.13.1`)
- Docker Desktop (optional, for container build verification)

### 1. Install Solver & Backend (Windows PowerShell)

```powershell
cd solver
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"

cd ..\backend
..\solver\.venv\Scripts\pip.exe install -e ".[dev]"
```

### 2. Run Solver & Backend Tests

```powershell
# Solver tests (12 tests)
cd solver
.\.venv\Scripts\pytest.exe -v

# Backend handler & auth tests (7 tests)
cd ..\backend
..\solver\.venv\Scripts\pytest.exe -v
```

### 3. Start Local Backend (`http://localhost:8000`)

```powershell
cd backend
..\solver\.venv\Scripts\uvicorn.exe local_server:app --reload --port 8000
```

### 4. Configure & Start Frontend (`http://localhost:5173`)

```powershell
cd web
Copy-Item .env.example .env
npm ci
npm run typecheck
npm run dev -- --port 5173
```

### 5. Local Docker Image Build Verification

```powershell
docker build -f backend/Dockerfile -t shaadi-solver-lambda .
```

---

## 14. AWS Deployment Guide

### Prerequisites
- AWS CLI v2 configured with a **non-root IAM deployment profile** (e.g., `--profile <your-profile>`) with MFA and a billing budget configured.
- Docker Engine running (`linux/amd64` / `x86_64` target).

### 1. Bootstrap & Synthesize CDK (`ap-south-1`)

```powershell
cd infra
npm ci
npm run build
$env:AWS_REGION="ap-south-1"
npx cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1 --profile <AWS_PROFILE>
npx cdk synth --no-lookups
npx cdk diff --profile <AWS_PROFILE>
```

### 2. Deploy Stack with Runtime Bearer Token

Pass your chosen runtime Bearer token via the `NoEcho` CloudFormation parameter (never commit or hardcode it):

```powershell
npx cdk deploy --profile <AWS_PROFILE> --parameters ApiAuthToken=<YOUR_RUNTIME_BEARER_TOKEN>
```

Approve the IAM changeset prompt (`y`) when prompted. Record the `ApiUrl`, `DynamoTableName`, and `SolverLambdaName` outputs.

### 3. Verify Live Endpoints

```powershell
# Public health check (confirm storage: "dynamodb")
Invoke-RestMethod -Uri "https://<API_ID>.execute-api.ap-south-1.amazonaws.com/health"

# Verify unauthenticated mutation is blocked (expects 401)
Invoke-WebRequest -Method Post -Uri "https://<API_ID>.execute-api.ap-south-1.amazonaws.com/api/events/shaadi-2026-winter/solve" -Body "{}" -ContentType "application/json"
```

### 4. Build & Package Frontend for AWS Amplify Hosting

Configure `web/.env` (never include the Bearer token):

```env
VITE_API_BASE_URL=https://<API_ID>.execute-api.ap-south-1.amazonaws.com
VITE_USE_MOCK=false
VITE_ALLOW_MOCK_FALLBACK=false
VITE_EVENT_ID=shaadi-2026-winter
```

Build and package `web/dist` so `index.html` is at the ZIP root, then upload via **AWS Amplify -> Deploy without Git provider** (or connect Git using `amplify.yml` and set the same `VITE_*` variables in Amplify Environment Variables):

```powershell
cd web
npm run typecheck
npm run build
Compress-Archive -Path .\dist\* -DestinationPath ..\bandhan-frontend-dist.zip -Force
```

### 5. Cleanup Warning

> **Warning:** `ShaadiSeatingTable` and `SolverLambdaLogGroup` are configured with `RemovalPolicy.DESTROY`. Running `npx cdk destroy --profile <AWS_PROFILE>` will permanently delete the DynamoDB table, all stored events/plans, and CloudWatch logs.

---

## 15. Security and Operational Considerations

- **Runtime Bearer-Token Auth:** `backend/lambda_router.py` protects `POST`, `PATCH`, `PUT`, and `DELETE` endpoints with constant-time comparison (`hmac.compare_digest`) against `API_AUTH_TOKEN`, failing closed (`401`) if `STORAGE_BACKEND=dynamodb` and `API_AUTH_TOKEN` is empty.
- **Public Read Endpoints:** `GET /health`, `GET /api/events/{eventId}`, `GET /api/events/{eventId}/score`, and `GET /api/events/{eventId}/plans/{planId}` are unauthenticated to allow immediate read-only demo inspection.
- **API Throttling:** API Gateway `$default` stage enforces `5` req/s sustained and `10` burst to protect the account's `10` concurrent Lambda limit.
- **IAM & Secrets:** `ShaadiSolverLambda` receives scoped CRUD/Query/Scan/Stream permissions on `ShaadiSeatingTable` only. `ApiAuthToken` uses `NoEcho: true` in CloudFormation and is stored client-side in `sessionStorage` only.
- **CloudWatch Monitoring:** 7-day log retention is enforced via `SolverLambdaLogGroup`.
- **Known Prototype Limitations:** This hackathon prototype uses a single shared Bearer token (no per-user RBAC, token rotation, or Cognito/JWT), permissive CORS (`AllowOrigins: ["*"]`), and no WAF. Production deployments should adopt Amazon Cognito or OIDC JWT authorizers, restrict CORS origins, store secrets in AWS Secrets Manager, and enable CloudWatch alarms.

---

## 16. Limitations and Future Enhancements

- **Lambda Cold-Start Init Latency:** Importing `ortools` inside a cold container caused a `9999.70 ms` init-phase timeout on first invocation before succeeding on invoke (`1269.03 ms`). *Enhancement:* Use SnapStart/Provisioned Concurrency or `relative_gap_limit = 0.02` in CP-SAT to reduce solve times.
- **Strict vs. Soft Draught Avoidance:** Elderly/cold-sensitive draught avoidance uses strong soft penalties (`-150` / `-120`) rather than hard table filtering (`cp_sat_solver.py`). *Enhancement:* Add an optional strict hard-filter flag for `noDraught`.
- **DynamoDB Query Pagination:** `DynamoDBRepo.get_event` issues a single `query` call; while 402 items fit well under DynamoDB's 1 MB page limit, larger events (>1 MB) would require `LastEvaluatedKey` pagination.
- **Single-Event Scope & Multi-User Collaboration:** Currently centered on a single wedding event without real-time WebSocket updates or optimistic locking across concurrent planners.
- **Local vs. Cloud Auth Parity:** `backend/local_server.py` leaves `API_AUTH_TOKEN` unset by default for frictionless local testing.

---

## 17. Team Contributions

Based on the repository's Git commit history and verified workspace implementation:

- **Application, Solver & Initial UI/CDK Scaffolding:** Git commits (`222a733` through `e909171`) authored by **Preethi Durgaprasad** cover the OR-Tools CP-SAT solver, deterministic generator and explanations, FastAPI local server, Lambda handlers, repository adapters (`InMemoryRepo` / `DynamoDBRepo`), React + TypeScript UI, and initial CDK stack.
- **Deployment Hardening, Security & Cloud Integration:** Subsequent uncommitted working-tree enhancements implemented API Gateway throttling (`5 rps` / `10` burst), 7-day CloudWatch log retention, runtime Bearer-token authentication in `backend/lambda_router.py` and `web/src/api.ts`/`App.tsx`, `amplify.yml`, and AWS `ap-south-1` deployment verification.

---

## 18. License and Acknowledgements

- **License:** No `LICENSE` file is currently present in this repository. All rights remain with the repository authors until an explicit license is added.
- **Acknowledgements:** Built for **AWS Winter Hacks** using [Google OR-Tools CP-SAT](https://developers.google.com/optimization), [FastAPI](https://fastapi.tiangolo.com/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [lucide-react](https://lucide.dev/), and [AWS CDK](https://aws.amazon.com/cdk/).
