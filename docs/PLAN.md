# Shaadi Seating Solver — 53-Hour Hackathon Plan

**Goal:** Seat 400 winter-wedding guests under hard comfort/accessibility/conflict constraints when everyone wants warm tables, then minimally re-solve on last-minute RSVPs. **Public live demo: no auth, throttled (`rateLimit: 5`, `burstLimit: 10`), input-capped (`256 KB` max request body, `25` max guests on `/rsvp/late`), shared demo state (with a `Reset demo` button) — zero AWS creds needed locally.**

## 1. Architecture

```mermaid
flowchart LR
  UI["React + TS (Vite)<br/>2D Venue Map, Explanations & Diff"] -->|"HTTP JSON (or /web/mock/*)"| GW["API Gateway / Local Uvicorn"]
  GW --> API["FastAPI + Mangum<br/>Python 3.12 Lambda"]
  API --> SOLVER["OR-Tools CP-SAT<br/>Warmth + Stability Solver"]
  API -->|"AWS mode"| DDB[("DynamoDB<br/>Single-Table")]
  API -->|"Local mode"| MEM[("In-Memory + JSON Seed")]
  CDK["AWS CDK (Python)"] -.->|"Deploys"| GW & API & DDB
```

- **Public Demo Guardrails:** Open API with no auth; protected by API Gateway throttling (`5 req/s`, `burstLimit: 10`), request caps (`256 KB` body max, `25` guests max on `/rsvp/late`, clear `400` JSON errors), and a shared demo state with one-click `Reset demo`.
- **3-Shift Split:** Shift A = Python CP-SAT solver + FastAPI; Shift B = React 2D venue map + explanation/diff UI; Shift C = Local/DynamoDB repo adapter + CDK stack + end-to-end demo polish.
- **Explicit Cuts:** No login/Cognito, no multi-event CRUD, no drag-seat-index-within-table, no PDF export.

## 2. Data Model (Single-Table DynamoDB / Local JSON)

| Entity | Key (`PK` / `SK`) | Core Fields |
| --- | --- | --- |
| **Event & Venue** | `EVENT#<id>` / `META` | `venue` (`heaters[]`, `doors[]`, `stage`), `tables[45]` (`capacity=10`, `x,y`, `zone`, `warmthScore`, `draughtRisk`, `wheelchairAccessible`, `maxWheelchairs=2`) |
| **Guest** | `EVENT#<id>` / `GUEST#<id>` | `familyId`, `role` (`grandparent`..`child`), `wheelchair`, `seatUnits` (`2` if wheelchair else `1`), `noDraught`, `warmthPreference` (`0..2`), `avoidGuestIds[]`, `pinnedTableId` |
| **Seating Plan** | `EVENT#<id>` / `PLAN#<id>` | `solverStatus`, `solveTimeMs`, `metrics`, `tableSummaries[]`, `assignments[]` (with human-readable `explanation`), `diff` |

## 3. Solver Approach (OR-Tools CP-SAT)

Binary decision variable `x[g, t] ∈ {0, 1}` for active guest `g` at table `t` (400 × 45 = 18k vars, solves in **< 1s** with 3s cap).
- **Hard Constraints:**
  1. Each guest seated at exactly 1 table: `Σ_t x[g, t] = 1`.
  2. Table capacity in seat-units: `Σ_g seatUnits[g] · x[g, t] ≤ 10` (wheelchair = `2` units; 450 total units leaves ~38-unit buffer).
  3. Wheelchairs only at `wheelchairAccessible` tables (`max 2` per table).
  4. `noDraught` guests (grandparents/fragile elders) forbidden where `draughtRisk = true`.
  5. `avoidGuestIds` pairs (e.g., Uncle Ramesh & Uncle Suresh) cannot share a table: `x[u1, t] + x[u2, t] ≤ 1`.
  6. Manual `pinnedTableId` locked: `x[g, pin] = 1`.
- **Weighted Objective (Maximize):**
  - **Family cohesion (`+100`):** Keep `familyId` members at the same table.
  - **Warmth allocation (`+25` / `+40` grandparent bonus):** Resolve warm-table contention by prioritizing `grandparent`/`elder` + `warmthPreference=2` at high `warmthScore` tables; deterministic template generates each guest's plain-English `explanation`.
  - **Minimal-disruption re-solve (`-80` per moved guest):** On `POST /rsvp/late`, penalize `x[g, t] != prev_table[g]` so new families slot into buffer space with only a tiny ripple diff.

## 4. 3-Minute Demo Script

1. **Problem Setup (0:30):** Open 2D venue map (`400` guests, `45` tables, 2 glowing north heaters, 2 cold south doors). Highlight `224` guests wanting warm tables (`140` warm seats) + Uncle Ramesh vs Uncle Suresh conflict + `12` wheelchairs.
2. **Initial Solve (0:45):** Click **Solve Seating**. Show 0 hard violations in `<1s`, grandparents tucked near heaters, wheelchairs on wide-aisle tables, and conflicting uncles separated. Click a neutral-table guest to read the explanation (*"Warm seats prioritized for elders; seated with full family"*).
3. **Last-Minute RSVP Shock (1:15):** Click **Simulate Late RSVP (+5 family, 1 wheelchair)**. Trigger re-solve and toggle **Diff Overlay**: `396` guests stay put, only `4` flexible friends shift one table over to open a warm accessible spot, with before/after table badges.
4. **Cloud Readiness (0:30):** Show `cdk synth` / local-vs-DynamoDB switch to prove production path.
