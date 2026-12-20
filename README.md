# Bandhan — Shaadi Seating Solver

**Bringing families together, one seat at a time.**

Bandhan is our intelligent seating planner for Indian winter weddings. We built it for AWS Winter Hacks to help wedding planners accommodate hundreds of guests, respect accessibility and social requirements, and respond to last-minute RSVPs without unnecessarily disturbing an existing seating arrangement.

[**Live Demo**](https://bandhan.amplify.app) · [How We Built It](#how-we-built-it) · [Run Locally](#run-locally)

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
- **Persist plans:** Store events, guest records and generated seating plans in DynamoDB.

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

Our backend is deployed in the Mumbai region (`ap-south-1`). The Lambda function uses a 2 GB memory allocation and a 30-second timeout. We kept the local and cloud implementations aligned through shared backend handlers and repository abstractions.

To protect the demo, we added runtime Bearer-token checks for state-changing requests, API Gateway rate limits, and seven-day CloudWatch log retention. No AWS credential or runtime Bearer token is embedded in the frontend build.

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

| Benchmark | Environment | Observed time |
| --- | --- | ---: |
| Initial 400-guest solve | Local backend | 8.77 s |
| Initial 400-guest solve | Lambda-compatible Docker container | 8.32 s |
| Initial 400-guest solve | Live AWS Lambda | 9.65 s |
| Late-RSVP re-optimization | Local backend | 4.95 s |

The live AWS solve returned a valid **FEASIBLE** plan with zero hard violations. We also verified live DynamoDB persistence, API health, rejection of unauthorized write requests and frontend-to-backend connectivity. These timings are individual benchmark observations, not latency guarantees.

Our regression checks included 12 passing solver tests, 7 passing backend tests, a successful frontend typecheck and production build, and successful CDK synthesis.

## Try the Live Demo

Visit [bandhan.amplify.app](https://bandhan.amplify.app).

1. Explore the hall floor plan, guest directory and constraint rules.
2. Select a guest to understand the reasons behind their seating assignment.
3. During an authorized demonstration, enter the runtime Bearer token and use **Re-Solve** to generate a plan.
4. Use **Late RSVP** to introduce five additional guests, then inspect the resulting changes.
5. Use **Reset** to restore the synthetic baseline event.

The public demo supports read-only exploration. Write operations require an authorized runtime token; we do not publish credentials or tokens in this repository.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.12, FastAPI, Pydantic |
| Optimization | Google OR-Tools CP-SAT |
| Persistence | DynamoDB, local in-memory repository |
| Cloud deployment | Docker, AWS Lambda, API Gateway, ECR, Amplify |
| Infrastructure and monitoring | AWS CDK, CloudFormation, CloudWatch |
| Testing | pytest, httpx, TypeScript type checking |

## Project Structure

```text
bandhan/
├── solver/      # Constraint model, optimizer, explanations, tests
├── backend/     # Local API, Lambda router, handlers, repositories
├── web/         # Interactive seating planner and API client
├── infra/       # AWS infrastructure definitions
├── docs/        # API contract and engineering notes
└── amplify.yml  # Frontend build configuration
```

For endpoint schemas and payload examples, see the [API contract](docs/API_CONTRACT.md).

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

Open [http://localhost:5173](http://localhost:5173). Use the local event data and solver without connecting to AWS.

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

The backend infrastructure is defined in [infra/lib/shaadi-stack.ts](infra/lib/shaadi-stack.ts). Our deployment uses an authenticated non-root AWS CLI profile, a running Docker Engine, CDK bootstrap, synthesis, IAM changeset review and CDK deployment. The Amplify frontend is built with the deployed API base URL and mock fallback disabled.

See [infra/](infra/) for the infrastructure configuration and [amplify.yml](amplify.yml) for frontend build settings.

For a manual Amplify deployment, build the frontend and upload a ZIP containing the contents of `web/dist/`, with `index.html` at the archive root.

Keep tokens and credentials outside source control. Review billing, IAM permissions and the generated CloudFormation changes before deployment. Destroying the backend stack can permanently delete its stored events, seating plans and logs.

## What We Learned and What's Next

Building Bandhan taught us that optimization quality is only one part of a practical product. We also needed to account for deployment portability, persistent state, authorization, observability and the way real planners interact with a changing plan.

Our current implementation is a hackathon prototype focused on a single synthetic wedding scenario. In the future, we would like to extend it with:

- Multi-event management and independent planner accounts.
- Per-user authentication and role-based permissions instead of a shared demo token.
- Configurable strict comfort requirements for guests who must avoid draughts.
- Improved cold-start performance and benchmarks for larger venues.
- Collaborative planning, concurrency controls and paginated event retrieval.

We deliberately distinguish comfort preferences from hard requirements, and we do not claim that our current solver always proves global optimality within its time limit.

## Our Team

| Team member | Contributions |
| --- | --- |
| **Preethi Durgaprasad** | Core constraint optimization engine, guest and venue modeling, application backend, interactive frontend and initial infrastructure scaffolding. |
| **Abdul Razak** | AWS deployment and integration, container verification, CDK deployment, API security and throttling, DynamoDB validation, CloudWatch monitoring and Amplify hosting. |

We collaborated to bring the local optimization prototype into a working AWS-hosted application for AWS Winter Hacks.

## Acknowledgements

We built Bandhan for **AWS Winter Hacks**, using Google OR-Tools, FastAPI, React and the AWS developer ecosystem.

No project license has been declared in the supplied repository documentation.
