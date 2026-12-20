# Bandhan — Shaadi Seating Solver

**Bringing families together, one seat at a time.**

Bandhan is our intelligent seating planner for Indian winter weddings. We built it for AWS Winter Hacks to help wedding planners accommodate hundreds of guests, respect accessibility and social requirements, and respond to last-minute RSVPs without unnecessarily disturbing an existing seating arrangement.

[**Live Demo**](https://bandhan.amplify.app) · [How We Built It](#how-we-built-it) · [CI/CD](#continuous-integration-and-deployment) · [Run Locally](#run-locally)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![OR-Tools](https://img.shields.io/badge/OR--Tools-CP--SAT-4285F4)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)
![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900)
![DynamoDB](https://img.shields.io/badge/Amazon-DynamoDB-4053D6)

## Why We Built Bandhan

Planning a wedding is already complicated. Deciding where hundreds of people should sit makes it even harder.

For a winter reception, seating is not simply a question of filling available chairs. Elderly guests may need protection from cold air, wheelchair users need accessible seating and additional space, families want to remain together, and certain guests need to be seated apart. Meanwhile, relatives may confirm their attendance at the last minute.

We wanted to solve the seating problem in a way that respects these human needs without forcing a planner to manually rearrange the entire venue whenever something changes.

Our demonstration models a synthetic 400-guest reception with 45 tables and 450 seat-units. Among these guests, 224 request warmth, but only 140 seat-units are available in the warm zone. It is this imbalance between demand, physical capacity, and individual preferences that makes intelligent optimization necessary.

## Our Solution

We built a constraint-based optimization system that converts guest requirements, venue capacity, and seating preferences into a mathematical model.

Rather than treating every preference equally, we separate requirements into two categories:

| Hard constraints — must be satisfied | Soft constraints — optimized where possible |
| --- | --- |
| Each active guest is assigned exactly one table | Keep families together |
| Tables must not exceed seat-unit capacity | Prioritize warmth for elderly and cold-sensitive guests |
| Wheelchair users must have compatible accessible seating | Minimize exposure to draughts |
| Explicit separation pairs must sit at different tables | Preserve existing assignments when plans change |
| Manual table pins must be respected | Reduce unnecessary movement during re-planning |

This distinction lets us enforce physical and social requirements strictly while making the best use of limited capacity. When the hard constraints conflict, Bandhan reports an infeasible plan instead of silently producing an invalid assignment.

## What Bandhan Can Do

- **Generate seating plans:** Optimize assignments for the entire reception in seconds.
- **Explore the venue:** View all 45 tables, thermal zones, accessibility indicators and seat utilization.
- **Understand each decision:** Inspect guest-specific seating rationale and overall constraint metrics.
- **Manage constraints:** Search guests, inspect families, set separation requirements and manually pin guests to tables.
- **Handle late RSVPs:** Re-optimize an existing plan with a strong preference for preserving previously assigned seats.
- **Track changes:** Compare plans to see which guests were added, removed, moved or left unchanged.
- **Persist & expire plans:** Store the shared default event (`shaadi-2026-winter`) in DynamoDB without expiration, and store user-created custom JSON events (`POST /api/events`) with a 24-hour DynamoDB TTL (`ttl`).
- **Export seating plans:** Export a monochrome A4 PDF packet (cover summary, monochrome hall floor map SVG, per-table setup cards, late-RSVP move checklist, and 3-column Unicode guest directory), a UTF-8 CSV roster with formula-injection protection, or the raw API seating plan JSON directly from loaded frontend state with zero extra API calls.

## How We Built It

### Constraint optimization with OR-Tools

We chose Google OR-Tools CP-SAT because guest-to-table allocation involves a large number of discrete decisions with interconnected constraints.

For each compatible guest-table pair, we define a binary decision variable:

```math
x_{g,t} \in \{0,1\}
```

A value of 1 means that guest g is assigned to table t. Each active guest must have exactly one assignment:

```math
\sum_{t \in T_g} x_{g,t}=1
```

For capacity, we count a standard guest as one seat-unit and a wheelchair guest as two:

```math
\sum_g s_g x_{g,t} \leq C_t
```

We also enforce accessibility, wheelchair limits, separation pairs and pinned assignments. Our objective rewards thermal comfort and stability while penalizing family splits and draught exposure.

A greedy initial assignment provides a starting point for CP-SAT. The solver searches for improved assignments within a bounded time budget. A **FEASIBLE** result satisfies every hard constraint; an **OPTIMAL** result additionally proves that no better objective value exists.

### Why minimal disruption matters

A good seating plan should remain useful even when the guest list changes. We therefore use the existing plan as a reference during re-optimization and reward guests who retain their previous table.

In our local late-RSVP demonstration, we added five members of the Malhotra family to a 400-person reception. The solver seated the additional guests without moving any of the original 400 guests or violating hard constraints. This is an observed result for our demonstration dataset, not a guarantee for every possible RSVP change.

### Explainability

We designed Bandhan to support the planner's judgment, not replace it. Our interface connects guest assignments with deterministic explanations, showing relevant factors such as accessibility, family cohesion and thermal zones.

## AWS Cloud Architecture

We wanted Bandhan to work beyond our local development machines. We deployed the optimization backend as a containerized Lambda function, connected it to DynamoDB, and hosted our React frontend on Amplify.

```mermaid
flowchart TD
    User["Wedding planner"]
    Hosting["AWS Amplify Hosting<br/>React + TypeScript"]
    API["Amazon API Gateway<br/>HTTP API"]
    Lambda["AWS Lambda<br/>Python + OR-Tools CP-SAT"]
    Database[("Amazon DynamoDB<br/>Events, guests and plans")]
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

Users load the frontend from Amplify and issue API requests directly from their browser to API Gateway. The dashed connections represent infrastructure provisioning and container deployment rather than user request traffic.

| AWS service | Why we chose it |
| --- | --- |
| AWS Amplify Hosting | Host the frontend over HTTPS without managing web servers. |
| Amazon API Gateway | Provide an HTTP entry point and route requests to our backend. |
| AWS Lambda | Run optimization on demand rather than maintaining an always-running compute instance. |
| Amazon DynamoDB | Persist event metadata, guests and seating plans with on-demand capacity. |
| Amazon ECR | Store our Python Linux container, including native OR-Tools dependencies. |
| AWS CDK and CloudFormation | Define and reproduce our backend infrastructure as code. |
| Amazon CloudWatch | Monitor execution and retain application logs. |

Our backend is deployed in the Mumbai region (`ap-south-1`) behind [https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com](https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com). The Lambda function uses a 2 GB memory allocation and a 30-second timeout, connected to a DynamoDB table with 24-hour Time to Live (`ttl`) enabled (`ENABLED`) on custom event items. We kept the local and cloud implementations aligned through shared backend handlers and repository abstractions.

The live application is open with **no application-level authentication or Bearer tokens** so judges and visitors can explore the shared demo (`shaadi-2026-winter`, restorable via **Reset demo**) or create isolated custom events from JSON (`POST /api/events`, expiring after 24 hours). Public demo safety relies on API Gateway throttling (`rateLimit: 5` RPS, `burstLimit: 10`), request size and count caps (`256 KB` max request body, `500` max guests / `60` max tables for custom events, `25` max guests on `/rsvp/late`), CP-SAT execution time limits (`10s` max), and seven-day CloudWatch log retention.

## Continuous Integration and Deployment

We wanted our team to be able to update Bandhan from GitHub without having to repeat the AWS CLI deployment process for every code change. We connected our production branch to Amplify Hosting for the frontend and built a separate GitHub Actions pipeline for the Python backend, OR-Tools solver and AWS infrastructure.

```mermaid
flowchart TD
    Git["GitHub — main branch"]
    Git --> Amplify["AWS Amplify Hosting"]
    Git -->|"Relevant backend changes"| Tests["Python regression tests + CDK synthesis"]
    Tests --> Plan["Plan role — GitHub OIDC"]
    Plan --> Assets["Publish assets to scoped S3 and ECR resources"]
    Assets --> Check["Prepare and validate CloudFormation change set"]
    Check -->|"No changes"| Skip["Skip deployment"]
    Check -->|"Guarded changes"| Stop["Block deployment"]
    Check -->|"Permitted changes"| Deploy["Deploy role — GitHub OIDC"]
    Deploy --> CFN["CloudFormation — restricted execution role"]
    CFN --> Health["Verify existing API URL and live health"]
```

### What triggers a deployment?

| Change in the repository | Deployment behavior |
| --- | --- |
| Frontend under `web/` | Amplify builds and hosts the React application from the connected production branch. |
| `backend/**` | GitHub Actions validates and deploys eligible backend updates. |
| `solver/**` | GitHub Actions validates and deploys eligible solver updates in the Lambda container. |
| `infra/**` | GitHub Actions synthesizes and validates infrastructure updates. |
| `web/mock/**` | GitHub Actions includes changes to the seed data used by the Lambda container. |
| `.github/workflows/deploy-backend.yml` | GitHub Actions validates the updated pipeline. |
| README-only or unrelated documentation changes | Do not trigger the backend pipeline. |

The backend workflow runs automatically on matching pushes to `main`. We also retain a manual `workflow_dispatch` trigger for maintenance and testing. See [deploy-backend.yml](.github/workflows/deploy-backend.yml) for the implementation and [GitHub Actions](https://github.com/iamRaz-01/wemakedevs/actions) for execution history.

### How we protect the deployment

We use GitHub OpenID Connect (OIDC) to obtain temporary AWS credentials rather than storing long-lived AWS access keys in GitHub. We separated cloud permissions into three roles:

| Role | Responsibility |
| --- | --- |
| GitHub planning role | Publish assets to the existing CDK staging resources, prepare and inspect change sets, and clean up unused scoped change sets. It cannot execute a change set. |
| GitHub production deployment role | Execute eligible, validated change sets for the existing stack from the `production` environment. It cannot create change sets or modify IAM roles. |
| CloudFormation execution role | Apply permitted changes to the existing application infrastructure under a scoped policy and permissions boundary. |

Our deployment safeguards include:

- Automatic tests and CDK synthesis before any deployment; concurrent deployments to the same branch are serialized.
- Main-only production deployment and least-privilege IAM roles with permissions boundaries.
- Automatic rejection of resource additions, removals, unexpected IAM changes and replacements. A narrowly scoped exception permits conditional replacement for changes exclusively to the CDK metadata Analytics property.
- CloudFormation termination protection and stack policies protecting the existing DynamoDB table, API Gateway and Lambda function against replacement or deletion during stack updates.
- DynamoDB `Retain` removal policy on stack deletion or resource replacement (without storing application-level authentication tokens in stack parameters).
- No-op updates skip deployment cleanly. After an executed update, the workflow checks that the API URL (`https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com`) is unchanged and that `/health` returns a healthy response backed by DynamoDB.

We keep production deployment automatic for permitted changes rather than requiring a separate reviewer. Changes outside the guardrails require a separately reviewed maintenance operation. These controls govern AWS infrastructure deployments via OIDC and scoped IAM; they are separate from public demo API access and do not replace per-user authentication.

### CI/CD validation

We verified push-triggered backend automation through [GitHub Actions run 50642791034](https://github.com/iamRaz-01/wemakedevs/actions/runs/50642791034) on `main`, where `Automated Tests & Local CDK Synthesis`, `Prepare & Validate CloudFormation Change Set (No Execute)`, and `Execute Approved Change Set & Smoke Test` all passed end-to-end via GitHub OIDC, executing the Lambda update and verifying `/health` against DynamoDB. Earlier runs also validated manual execution ([50626938505](https://github.com/iamRaz-01/wemakedevs/actions/runs/50626938505)) and automatic no-change skipping ([50627499680](https://github.com/iamRaz-01/wemakedevs/actions/runs/50627499680)).

## Results and Validation

We tested Bandhan locally, inside a Lambda-compatible Docker container, and on the deployed AWS backend.

| Metric | Observed result |
| --- | ---: |
| Baseline guests seated | 400 |
| Banquet tables | 45 |
| Seat-units occupied | 412 / 450 |
| Hard constraint violations | 0 |
| Families split in observed baseline solution | 0 |
| Wheelchair users seated at accessible tables | 12 |
| Guests protected from draught in observed baseline solution | 40 |
| Local late RSVP additions | 5 |
| Existing guests moved in local late-RSVP scenario | 0 |

| Benchmark | Environment | Observed result / time |
| --- | --- | ---: |
| Initial 400-guest solve | Local backend | `8.77 s` |
| Initial 400-guest solve | Lambda-compatible Docker container | `8.32 s` |
| Initial 400-guest solve | Live AWS Lambda (`shaadi-2026-winter`) | `9.65 s` |
| Isolated 400-guest custom solve (`POST /api/events` -> `/solve`) | Live AWS Lambda (production benchmark) | `8,541 ms` solver (`9.23 s` HTTP), `637 MB` peak RAM, `0` violations |
| Isolated 400-guest late RSVP (+12 family -> 412 guests) | Live AWS Lambda (production benchmark) | `8,558 ms` solver (`9.53 s` HTTP), `707 MB` peak RAM, `0` moved, `400` unchanged |
| Late-RSVP re-optimization (+5 Malhotra family) | Local backend | `4.95 s` (`0` moved) |

Live AWS production benchmarks returned **FEASIBLE** plans with zero hard-constraint violations, verified DynamoDB TTL (`ENABLED` on `ttl`, `24h` expiry written to custom event records), `0` CloudWatch errors, API health (`storage: "dynamodb"`), input validation caps, and live frontend-to-backend connectivity. These timings are individual benchmark observations, not latency guarantees.

Our regression checks included `12` passing solver tests, `14` passing backend tests (including DynamoDB/in-memory TTL persistence and expiration checks), `7` export unit/fixture tests (`web/tests/run-export-tests.mjs`), Playwright A4 print/download checks on live and fixture data, a successful frontend typecheck and production build, successful CDK synthesis, and validation of the deployment change-set guards.

## Try the Live Demo

Visit the hosted frontend at [bandhan.amplify.app](https://bandhan.amplify.app), connected directly to the live AWS backend at [https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com](https://jhxh7odwoh.execute-api.ap-south-1.amazonaws.com). (The Amplify frontend is hosted separately from the `ap-south-1` backend stack.)

1. Explore the hall floor plan, guest directory and constraint rules.
2. Select a guest to understand the reasons behind their seating assignment.
3. Click **Re-Solve** to generate a fresh seating plan (no login or Bearer token required).
4. Use **Late RSVP (+5 Malhotra Family)** or **Add late guests** (name, family, age, wheelchair, cold-sensitive, extra family count) to introduce late guests against any active event and inspect the resulting diff.
5. Click **Try your own data** to download the 20-guest / 4-table sample template, paste or upload custom wedding **JSON** (`POST /api/events`, shareable via `?event=<id>`, auto-expiring after 24 hours), solve it live, and inspect **Why Here?** explanations.
6. Click **Export** to download the printable A4 **PDF** seating packet, **CSV** guest roster, or raw **JSON** plan for the currently loaded event.
7. Click **Reset demo** to restore the shared baseline event.

### Seating Plan Exports

All three exports operate strictly on currently loaded browser state without modifying the plan or issuing extra API calls:

- **Download PDF (`window.print()`):** Formats an A4 monochrome print packet (`Bandhan - <event name> - seating plan - <yyyy-mm-dd>`) containing a Cover Page summary, monochrome Hall Floor Map SVG (`W` diagonal hatch, `N` outline, `D` dots, accessible markers, separated-pair lines), per-table setup cards, conditional **Guests to move** checklist when a diff is active, and a 3-column Unicode-sorted Guest Directory with `@page` footers (`Page X of Y`). In the browser print dialog, choose **Save as PDF** and turn off browser **Headers and footers**.
- **Download CSV (`bandhan-<event-id>-<yyyy-mm-dd>.csv`):** UTF-8 with BOM (`.csv` for Excel), columns `guest_id,name,family,role,table,zone,seat_units,wheelchair,notes`, RFC 4180 quoting, preserved Tamil/Devanagari/Latin scripts, and leading-quote neutralization against spreadsheet formula injection.
- **Download plan (JSON) (`bandhan-<event-id>-plan.json`):** Downloads the exact API `SeatingPlan` JSON object without altering schema or adding wrapper metadata.

### Custom Event Upload Limits & Template Format

`POST /api/events` accepts **JSON payloads only** (`tables`, `guests`, and optional `constraints`: `separate_pairs`, `keep_together`; CSV import is not currently supported). It enforces a `256 KB` max request body, `<= 500` guests, `<= 60` tables, structural integrity checks (missing fields, duplicates, unknown table/guest/family IDs), and pre-solve feasibility checks (seat-units vs. capacity, wheelchair slots vs. accessible tables, separation pairs sharing a mandatory `keep_together` family) before persisting a random `custom-<hex>` event with a 24-hour DynamoDB TTL. See [docs/API_CONTRACT.md](docs/API_CONTRACT.md) for the commented 20-guest / 4-table JSON template format.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.12, FastAPI, Pydantic |
| Optimization | Google OR-Tools CP-SAT |
| Persistence | DynamoDB, local in-memory repository |
| Cloud deployment | Docker, AWS Lambda, API Gateway, ECR, Amplify |
| Infrastructure and monitoring | AWS CDK, CloudFormation, CloudWatch |
| CI/CD and cloud identity | GitHub Actions, Amplify Hosting, GitHub OIDC, scoped AWS IAM roles |
| Testing | pytest, httpx, TypeScript type checking, change-set guard validation |

## Project Structure

```text
bandhan/
├── solver/      # Constraint model, optimizer, explanations, tests
├── backend/     # Local API, Lambda router, handlers, repositories
├── web/         # Interactive seating planner, API client, isolated export module (`src/export/`) and tests (`tests/`)
├── infra/       # AWS CDK, IAM policies and deployment setup scripts
├── .github/workflows/  # Backend CI/CD workflow
├── docs/        # API contract, writeup, demo script, and handoff notes
└── amplify.yml  # Frontend build configuration
```

For endpoint schemas and additional project docs, see the [API contract](docs/API_CONTRACT.md), [architecture plan](docs/PLAN.md), [project writeup](docs/WRITEUP.md), [3-minute demo script](docs/DEMO_SCRIPT.md), and [engineering handoff](docs/HANDOFF.md). Incremental re-solves run through `resolve_with_changes` with heavy move penalties (`move_penalty = 500`) to keep existing guests anchored.

## Run Locally

We support local development without AWS credentials. Install Python 3.12 and Node.js 20 or later; Docker is optional for testing the Lambda container image.

From the repository root, run the following in Windows PowerShell.

### 1. Install the Python packages

```powershell
py -3.12 -m venv solver\.venv
.\solver\.venv\Scripts\python.exe -m pip install -e ".\solver[dev]" -e ".\backend[dev]"
```

### 2. Start the backend

```powershell
cd backend
..\solver\.venv\Scripts\python.exe -m uvicorn local_server:app --reload --port 8000
```

### 3. Start the frontend

In a separate terminal, from the repository root:

```powershell
cd web
Copy-Item .env.example .env
npm ci
$env:VITE_API_BASE_URL="http://127.0.0.1:8000"
$env:VITE_USE_MOCK="false"
$env:VITE_ALLOW_MOCK_FALLBACK="false"
npm run dev -- --port 5173
```

Open [http://localhost:5173](http://localhost:5173). Use the local event data and solver without connecting to AWS (no auth required locally or on the public demo).

### 4. Run the tests

From the repository root:

```powershell
.\solver\.venv\Scripts\python.exe -m pytest solver/tests
.\solver\.venv\Scripts\python.exe -m pytest backend/tests
cd web
npm run typecheck
npm run build
```

## Deploying Our Backend to AWS

The backend infrastructure is defined in [infra/lib/shaadi-stack.ts](infra/lib/shaadi-stack.ts). For routine compatible updates to our existing AWS environment, merge or push the tested changes to `main` and monitor the [backend workflow](https://github.com/iamRaz-01/wemakedevs/actions). The Amplify frontend is built with the deployed API base URL and mock fallback disabled.

To run the backend workflow manually, open **Actions → Deploy Backend (AWS CDK) → Run workflow**, choose `main`, and inspect the test, change-set and deployment results.

Initial provisioning or separately approved infrastructure maintenance requires an authenticated non-root AWS CLI profile, Docker, CDK bootstrap and appropriate deployment permissions. The IAM policies and staged setup script are documented in [infra/iam/](infra/iam/) and [infra/scripts/](infra/scripts/); they are setup and maintenance resources, not a routine deployment command for our existing stack.

See [infra/](infra/) for infrastructure configuration and [amplify.yml](amplify.yml) for frontend build settings. For a manual Amplify deployment, build the frontend and upload a ZIP containing the contents of `web/dist/`, with `index.html` at the archive root.

We keep tokens and credentials outside source control. Review billing, IAM permissions and the generated CloudFormation changes before maintenance. Our current DynamoDB removal policy retains the table, and stack termination protection is enabled. Retention is not a backup: retained resources may continue to incur charges, and authorized deletion or other destructive operations may still cause data loss.

## What We Learned and What's Next

Building Bandhan taught us that optimization quality is only one part of a practical product. We also needed to account for deployment portability, persistent state, input caps, throttling, observability and the way real planners interact with a changing plan.

Our current implementation is a hackathon prototype with known public-demo trade-offs and boundaries:

- **Public, unauthenticated access:** Anyone can view or mutate the shared baseline demo (`shaadi-2026-winter` with last-writer-wins semantics) or invoke rate-limited endpoints up to API Gateway's `5` RPS / `10` burst threshold.
- **Unauthenticated custom event reads & 24h TTL:** Custom events (`custom-<hex>`) are isolated from the default event and auto-expire after 24 hours via DynamoDB TTL, but they rely on unguessable event IDs rather than private per-user access control, so sensitive personal guest data should not be uploaded.
- **JSON-only custom upload:** Custom events support `.json` file upload or JSON paste (CSV upload is not supported).
- **Scale and latency bounds:** Larger events, cold starts, concurrency controls, per-user accounts, and configurable strict draught constraints remain future enhancements.

We deliberately distinguish comfort preferences from hard requirements, and we do not claim that our current solver always proves global optimality within its time limit.

## Our Team

| Team member | Contributions |
| --- | --- |
| **Preethi Durgaprasad** | Core constraint optimization engine, guest and venue modeling, application backend, interactive frontend and initial infrastructure scaffolding. |
| **Abdul Razak** | AWS deployment and integration, container verification, CDK deployment, API security and throttling, DynamoDB validation, CloudWatch monitoring, Amplify hosting, GitHub Actions CI/CD, OIDC federation, least-privilege IAM and infrastructure protection. |

We collaborated to bring the local optimization prototype into a working AWS-hosted application for AWS Winter Hacks.

## Acknowledgements

We built Bandhan for **AWS Winter Hacks**, using Google OR-Tools, FastAPI, React and the AWS developer ecosystem.

No project license has been declared in the supplied repository documentation.
