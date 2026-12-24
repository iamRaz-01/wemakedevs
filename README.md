# ⌘ Bandhan

> बंधन · */ban·dhan/*  
> *noun : A sacred bond, tie, or joyful union bringing families together.*

Bandhan (Shaadi Seating Solver) is a constraint-based seating planner built for Indian winter weddings. Designed for AWS Winter Hacks, it seats 400+ guests across complex venue constraints—protecting elders from cold draughts, reserving wheelchair-accessible spaces, keeping specific relatives apart, and absorbing last-minute RSVPs with minimal disruption to an already-published floor plan.

[**Live Demo**](https://bandhan.amplify.app)  · [**Video Demo**](https://youtu.be/ZvotAg8iMvA?si=USz-7R0XKiQBDbc2) · [Constraint Engine](#-constraint-engine--explainability) · [Architecture](#-architecture--technical-stack) · [CI/CD](#-continuous-integration-and-deployment) · [Benchmarks](#-results--validation) · [Run Locally](#-run-locally)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![OR-Tools](https://img.shields.io/badge/OR--Tools-CP--SAT-4285F4)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)
![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900)
![DynamoDB](https://img.shields.io/badge/Amazon-DynamoDB-4053D6)

---

## ⌘ Why We Built Bandhan

Planning a wedding reception is hard enough without spending days shuffling 400 names across spreadsheets whenever one family cancels or lands unexpectedly.

For a winter reception, seating is not a generic bin-packing exercise: elderly relatives need warm spots away from entrance doors, wheelchair guests require accessible tables with extra seat-units, multi-generational families expect to sit together, and feuding relatives must never share a table.

Our baseline reception models **400 guests across 45 tables (450 seat-units)**—where **224 guests request warm seating**, yet only **140 warm seat-units** exist near the heaters and Mandap. Bandhan balances these competing needs deterministically in under 10 seconds, explains every seat choice in plain language, and freezes existing assignments as strongly as possible when late RSVPs arrive.

---

## ⌘ Constraint Engine & Explainability

Rather than flattening preferences into ad-hoc heuristics, Bandhan compiles guest attributes, venue zones, and social constraints into a Google OR-Tools **CP-SAT** integer program:

| Hard Constraints *(Must Hold)* | Soft Constraints *(Weighted Comfort Trade-offs)* |
| --- | --- |
| Every active guest is seated at exactly one table | Keep families grouped together |
| Table occupancy stays within seat-unit capacity | Place elders & cold-sensitive guests in warm zones |
| Wheelchair guests seat only at accessible tables (`2` units each) | Keep vulnerable guests away from draughty door zones |
| Explicit separation pairs never share a table | Preserve previous table assignments during re-solves |
| Manual table pins are strictly respected | Minimize unnecessary guest movement after late RSVPs |

### Mathematical Model

For each compatible guest-table pair `(g, t)`, we define a binary assignment variable `x_{g,t} ∈ {0, 1}`:

```math
\sum_{t \in T_g} x_{g,t} = 1 \qquad \text{(every active guest has one table)}
```

```math
\sum_{g} s_g \, x_{g,t} \leq C_t \qquad \text{(standard guest } s_g = 1,\ \text{wheelchair guest } s_g = 2\text{)}
```

When hard constraints cannot all be satisfied (for example, wheelchair demand exceeding accessible seats or a separation pair locked inside the same mandatory family), Bandhan runs pre-solve feasibility checks and returns human-readable conflict diagnostics (`422` / `400`) instead of silently dropping rules.

### Incremental Re-Solve & Plain-Language Rationale

- **Minimal disruption (`resolve_with_changes`):** When late guests arrive or cancel, existing guests carry a heavy move penalty (`move_penalty = 500`) so CP-SAT seats newcomers into spare capacity before disturbing settled tables, then emits an explicit move diff (`added`, `moved`, `unchanged`).
- **Transparent "Why here?":** Selecting any guest displays a deterministic explanation citing accessibility room, family cohesion, warmth zone, or draught avoidance—never opaque solver scores.

---

## ⌘ Architecture & Technical Stack

Bandhan is built on a decoupled architecture that runs 100% locally with zero AWS credentials and deploys cleanly to serverless AWS:

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS (`src/export/` print & serialization engine) |
| **Backend API** | Python 3.12, FastAPI (local), AWS Lambda container (`lambda_router.py`) |
| **Solver Core** | Pure Python + Google OR-Tools CP-SAT (`shaadi_solver`) |
| **Persistence** | Local `InMemoryRepo` (JSON-backed) · Amazon DynamoDB (single-table + 24h TTL) |
| **Cloud & Infra** | AWS CDK (TypeScript), Amazon API Gateway (HTTP API), ECR, Amplify, CloudWatch |
| **CI/CD & Auth** | GitHub Actions, GitHub OIDC, least-privilege scoped IAM roles |

```mermaid
flowchart TD
    User["Wedding Planner"]
    Hosting["AWS Amplify Hosting<br/>React + TypeScript"]
    API["Amazon API Gateway<br/>HTTP API (Throttled)"]
    Lambda["AWS Lambda<br/>Python 3.12 + OR-Tools CP-SAT"]
    Database[("Amazon DynamoDB<br/>Events, Guests & Plans + 24h TTL")]
    Logs["Amazon CloudWatch"]
    CDK["AWS CDK / CloudFormation"]
    ECR["Amazon ECR"]

    User --> Hosting
    User -->|"HTTPS API requests"| API
    API --> Lambda
    Lambda <--> Database
    Lambda --> Logs
    CDK -.-> API
    CDK -.-> Lambda
    CDK -.-> Database
    CDK -.-> Logs
    CDK -.->|"Container asset"| ECR
    ECR -.->|"Deployment image"| Lambda
```

### Live AWS Deployment Notes

- **API Endpoint (`ap-south-1`):** `https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com`
- **Lambda Compute:** Container image (`2 GB` memory, `30s` timeout), bounded CP-SAT solve (`10s` max).
- **Public Demo Guardrails:** Open with **no Bearer tokens or login** so judges can test immediately, protected by API Gateway throttling (`rateLimit: 5` RPS, `burstLimit: 10`), payload size caps (`256 KB`), guest/table upload limits (`<= 500` guests, `<= 60` tables, `<= 25` guests per `/rsvp/late`), and 7-day CloudWatch log retention.

---

## ⌘ Features & Interactive Workspace

1. **Welcome Splash & Interactive Hall Map:** Opens with an invitation splash (**Enter the hall**), then presents all **45 round banquet tables** colored by thermal zone (**Warm apricot**, **Neutral sand**, **Draughty sage**), wheelchair accessibility badges, a live **kept apart** arc between separated uncles, and a clickable table drawer.
2. **Guest Book (400) & Rules & Comfort:** Search guests/families, update RSVP status, manually pin a guest to any table, or add separation pairs on the fly.
3. **Why here? Inspector:** Explains the exact seating trade-off for the selected guest and lists where their family sits.
4. **Late RSVP Simulation:** Trigger **Mausi's family just landed** (`+5` guests), **+12 guests preset**, or **Add late guests...** to watch the solver absorb arrivals and draw arrows showing who (if anyone) moved.
5. **Try Your Own Data (`POST /api/events`):** Paste or upload custom wedding JSON (supports both `camelCase` and `snake_case` fields, includes an inline **Format guide**, **Format JSON** pretty-printer, downloadable 20-guest sample template, and line/column syntax + indexed rule diagnostics). Custom events get a shareable `?event=<id>` URL and auto-expire after **24 hours** via DynamoDB TTL.
6. **Zero-Backend Exports (`Export`):**
   - **Download PDF (`window.print()`):** A4 monochrome setup packet with cover summary, monochrome hall floor map SVG (`W` diagonal hatch, `N` outline, `D` dots), per-table setup cards, conditional move checklist, and a 3-column Unicode guest directory with `Page X of Y` footers.
   - **Download CSV:** UTF-8 with BOM (`bandhan-<event-id>-<yyyy-mm-dd>.csv`), RFC 4180 escaping, Tamil/Devanagari/Latin preservation, and spreadsheet formula-injection neutralization.
   - **Download plan (JSON):** Exact `SeatingPlan` API payload for the currently loaded event.
7. **Reset Baseline:** **Start over** restores the shared baseline `shaadi-2026-winter` reception cleanly.

---

## ⌘ Continuous Integration and Deployment

Frontend pushes to `main` build automatically via **AWS Amplify Hosting**. Backend, solver, and infrastructure changes flow through [deploy-backend.yml](.github/workflows/deploy-backend.yml) using keyless **GitHub OIDC** federation and three split IAM roles:

```mermaid
flowchart TD
    Git["GitHub — main branch"]
    Git --> Amplify["AWS Amplify Hosting (web/)"]
    Git -->|"backend/ · solver/ · infra/ · web/mock/"| Tests["Python Regression Tests + CDK Synth"]
    Tests --> Plan["Plan Role (GitHub OIDC)"]
    Plan --> Assets["Publish Assets to Scoped S3 & ECR"]
    Assets --> Check["Prepare & Validate CloudFormation Change Set"]
    Check -->|"No changes"| Skip["Skip Deployment"]
    Check -->|"Guarded resource changes"| Stop["Block Deployment"]
    Check -->|"Permitted updates"| Deploy["Deploy Role (GitHub OIDC)"]
    Deploy --> CFN["CloudFormation Restricted Execution Role"]
    CFN --> Health["Smoke Check /health (DynamoDB)"]
```

- **Deployment Safety:** Least-privilege IAM permissions boundaries, termination protection, stack policies guarding DynamoDB/API Gateway/Lambda from replacement or deletion, `Retain` removal policy on DynamoDB, and automatic skipping on no-op or README-only pushes.
- **CI/CD Verification:** Verified push-triggered automation in [GitHub Actions run 50642791034](https://github.com/iamRaz-01/wemakedevs/actions/runs/50642791034) (`Tests + CDK Synth`, `Validate Change Set`, and `Execute & Smoke Test` all passed end-to-end).

---

## ⌘ Results & Validation

### Baseline Reception Snapshot (`shaadi-2026-winter`)

| Metric | Observed Result |
| --- | ---: |
| Active guests seated | `400` |
| Banquet tables | `45` |
| Seat-units occupied | `412 / 450` |
| Hard constraint violations | `0` |
| Families split | `0` |
| Wheelchair users seated at accessible tables | `12` |
| Elderly / vulnerable guests shielded from draughts | `40` |
| Late RSVP (`+5` Malhotra family) existing guests moved | `0` |

### Solver Latency Benchmarks

| Scenario | Environment | Observed Time / Footprint |
| --- | --- | ---: |
| Initial 400-guest solve | Local backend | `8.77 s` |
| Initial 400-guest solve | Lambda Docker container | `8.32 s` |
| Initial 400-guest solve | Live AWS Lambda (`shaadi-2026-winter`) | `9.65 s` |
| Custom 400-guest solve (`POST /api/events` → `/solve`) | Live AWS Lambda (production benchmark) | `8,541 ms` solver (`9.23 s` HTTP), `637 MB` peak RAM, `0` violations |
| Custom 400-guest late RSVP (`+12` family → `412` guests) | Live AWS Lambda (production benchmark) | `8,558 ms` solver (`9.53 s` HTTP), `707 MB` peak RAM, `0` moved |
| Late-RSVP re-solve (`+5` Malhotra family) | Local backend | `4.95 s` (`0` moved) |

---

## ⌘ Project Structure

```text
bandhan/
├── solver/                 # Pure Python CP-SAT model, seeded generator, rationale & pytest suite
├── backend/                # Lambda handlers, lambda_router, FastAPI local server, repositories
├── web/                    # React + TypeScript UI, api.ts, custom data validator, isolated src/export/
├── infra/                  # AWS CDK stack (TypeScript), scoped IAM policies & OIDC setup scripts
├── .github/workflows/      # OIDC-authenticated backend CI/CD workflow
├── docs/                   # API_CONTRACT.md, PLAN.md, WRITEUP.md, DEMO_SCRIPT.md, HANDOFF.md
└── amplify.yml             # Amplify Hosting build spec
```

For full schemas and engineering docs, see [docs/API_CONTRACT.md](docs/API_CONTRACT.md), [docs/PLAN.md](docs/PLAN.md), [docs/WRITEUP.md](docs/WRITEUP.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), and [docs/HANDOFF.md](docs/HANDOFF.md).

---

## ⌘ Run Locally

Local development requires **Python 3.12** and **Node.js 20+**—no AWS credentials needed. Commands below are for Windows PowerShell from the repository root:

### 1. Install Python dependencies

```powershell
py -3.12 -m venv solver\.venv
.\solver\.venv\Scripts\python.exe -m pip install -e ".\solver[dev]" -e ".\backend[dev]"
```

### 2. Start the backend server (`http://127.0.0.1:8000`)

```powershell
cd backend
..\solver\.venv\Scripts\python.exe -m uvicorn local_server:app --reload --port 8000
```

### 3. Start the frontend (`http://localhost:5173`)

```powershell
cd web
Copy-Item .env.example .env
npm ci
$env:VITE_API_BASE_URL="http://127.0.0.1:8000"
$env:VITE_USE_MOCK="false"
$env:VITE_ALLOW_MOCK_FALLBACK="false"
npm run dev -- --port 5173
```

### 4. Run verification tests & build

```powershell
.\solver\.venv\Scripts\python.exe -m pytest solver/tests
.\solver\.venv\Scripts\python.exe -m pytest backend/tests
node web/tests/run-export-tests.mjs
npm --prefix web run build
```

*(Note: for CDK deployment/AWS instructions, see [infra/lib/shaadi-stack.ts](infra/lib/shaadi-stack.ts), [infra/iam/](infra/iam/), and [deploy-backend.yml](.github/workflows/deploy-backend.yml).)*

---

## ⌘ Known Boundaries & What's Next

- **Shared unauthenticated demo:** `shaadi-2026-winter` uses last-writer-wins shared state so judges can explore freely; custom events (`custom-<hex>`) are isolated via unguessable IDs and expire in 24 hours, so avoid uploading sensitive real guest data.
- **JSON-only custom upload:** Custom uploads currently accept `.json` (paste or file upload); CSV import, multi-user authentication, strict configurable draught hard-mode, and multi-hall scaling are planned next enhancements.

---

## ⌘ Our Team

| Team Member | Contributions |
| --- | --- |
| **Preethi Durgaprasad** | Core CP-SAT optimization solver, guest & venue modeling, Python backend & validation, interactive React frontend, custom data UX, and initial CDK scaffolding. |
| **Abdul Razak** | AWS serverless deployment & containerization, CDK & API Gateway throttling, DynamoDB TTL persistence, CloudWatch observability, Amplify Hosting, A4 PDF/CSV/JSON export engine, GitHub Actions CI/CD, OIDC & least-privilege IAM. |

Built for **AWS Winter Hacks** with Google OR-Tools, FastAPI, React, and AWS.
