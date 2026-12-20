# Bandhan · Shaadi Seating Solver — Project Writeup

## Problem
Seating 400 guests at a North Indian winter reception creates a tight multi-constraint puzzle: elderly relatives need warmth away from draughty doors, wheelchair users need accessible tables with 2 seat-units, feuding relatives cannot share a table, and families want to sit together. Worse, late RSVPs routinely arrive hours before the event—breaking manual spreadsheets when warm tables are scarce (224 requests for 140 warm seat-units in our hall fixture).

## Approach
We built **Bandhan**, combining a Google OR-Tools CP-SAT engine (`solver/`), a portable Python 3.12 API (`backend/`), an AWS CDK stack (`infra/`), and a React + TypeScript planner (`web/`). Hard constraints—table capacities, wheelchair accessibility (`effective_max_wheelchairs`), manual table pins, and `separate_pairs`—are strictly enforced, while warmth comfort, draught penalties, family cohesion, and plan stability are modeled as weighted soft objectives alongside preflight conflict checks and plain-English `"Why here?"` explanations.

## What Is Technically Interesting
1. **Minimal-disruption re-solving (`resolve_with_changes`):** Instead of scrambling the hall when families RSVP late or drop out, we add stability rewards and heavy move penalties (`move_penalty = 500`), returning a structured `PlanDiff` explaining every table move.
2. **Zero-drift local-to-AWS architecture:** FastAPI invokes the exact same API Gateway proxy handlers (`backend/handlers/`) as the Lambda container router (`backend/lambda_router.py`), switching from `InMemoryRepo` to single-table `DynamoDBRepo` only when `STORAGE_BACKEND=dynamodb`, with no auth required for the throttled, input-capped shared demo.

## Results
On the seeded 400-guest scenario, the standalone 400-guest solve finished in 8.82s (`11/12` solver tests passing; one 400-guest re-solve baseline hit CP-SAT's 8.0s limit as `UNKNOWN` in `9.37s`), while all `7/7` backend tests passed in `1.71s`. In the validated `+5` Malhotra late-RSVP fixture, `396` guests stay anchored and `4` shift tables.

## What We Would Build Next
Tune `relative_gap_limit` and warm-start acceptance for sub-2s reliability under the 8s cap, add multi-event planner accounts with per-user auth, and add a strict `noDraught` hard-rule toggle.
