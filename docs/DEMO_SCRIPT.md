# Bandhan · Shaadi Seating Solver — 3-Minute Demo Script

**Total runtime:** 3:00  
**Setup before recording:**
- Backend running locally (`http://127.0.0.1:8000`) or connected to the deployed AWS API Gateway (`VITE_API_BASE_URL`) — open demo with **no auth**, **throttled** at API Gateway, **input-capped**, and backed by a **shared demo state**.
- Web app open at **Bandhan · Shaadi Seating Solver** (`Aarav & Meera Winter Reception · 2026-12-20`) with `400` seeded guests and `45` banquet tables loaded (`web/mock/event.json` / live `/api/events/shaadi-2026-winter`).

---

## 0:00 – 0:30 · The Real-World Constraint Crunch (Hook & KPI Strip)
**Screen:** Initial view — Top Header + 6-Card KPI Strip + **Hall Floor Plan** tab.

> "Winter weddings in North India have a deceptively hard operations problem. Here we have **400 guests** across **45 tables** (`450` seat-units) for *Aarav & Meera's Winter Reception*. Look at the top KPI bar: **224 guests requested warm seats** near the Mandap and patio heaters, **but only 140 warm seat-units exist**. Meanwhile, **12 guests use wheelchairs** requiring accessible tables with 2 seat-units each, **40 cold-sensitive elders** must stay away from draughty doors, families want to sit together, and two feuding uncles cannot share a table. **Bandhan** solves this live using Google OR-Tools CP-SAT."

**Point to:** `Warm Requests Satisfied`, `Wheelchairs Seated`, `Draught Shielded`, and `Hard Violations & Splits` (`0 violations`).

---

## 0:30 – 1:15 · Spatial Hall View & Transparent "Why Here?" Explanations
**Screen:** **Hall Floor Plan** tab -> click zone filter chips (`Warm Zone`, `Draughty`, `Wheelchair Accessible`) -> click `Dadi Kamala Sharma` (`G001`) at `T02`.

> "In the **Hall Floor Plan**, tables are laid out with physical landmarks: **Patio Heater North-West**, **Mandap / Stage (North)**, **Patio Heater North-East**, and the colder **South Aisle** near entrance doors.
>
> Clicking **Dadi Kamala Sharma** at `T02` opens the **Why Here?** inspector on the right. Instead of an opaque assignment, planners see exact badges—`Wheelchair (2 units)`, `No Draught`, `Warm Request`—and a plain-English **Solver Rationale** confirming she is seated at wheelchair-accessible Table 2 together with all members of `FAM-001`.
>
> If a host needs to lock someone manually, **Manual Pin Override** lets them pin a guest to a table and re-solve around that choice."

---

## 1:15 – 1:50 · Hard Rules, Conflict Pairs & Live RSVP Controls
**Screen:** Switch to **Constraints & Rules** tab -> then briefly **Guest List (400)** tab.

> "Under **Constraints & Rules**, we track every hard rule: wheelchair accessibility checks, cold-and-draught protection across all 40 elders, manual pins, and explicit separation rules. Notice **`Chacha Ramesh Verma` (`G011`)** and **`Mama Suresh Kapoor` (`G015`)** are cleanly placed at different tables, and planners can add new separation pairs on the fly.
>
> Switching to **Guest List (400)**, planners can search by name, family, or table ID, filter by wheelchair, elder, or late-add tags, and update individual RSVP statuses."

---

## 1:50 – 2:35 · The Live Chaos Test: Late RSVP (+5 Malhotra Family)
**Screen:** Switch back to **Hall Floor Plan** -> click **Late RSVP (+5 Malhotra Family)** in the top header -> inspect the expandable diff banner + **Impacted** filter.

> "Now for what actually breaks spreadsheets at a wedding: last-minute arrivals. I'll click **Late RSVP (+5 Malhotra Family)**, which injects five additional cold-sensitive relatives (`G401`–`G405`) into the hall.
>
> Rather than scrambling 400 seated guests from scratch, `resolve_with_changes` anchors the existing plan with a heavy move penalty (`move_penalty = 500`) and finds a minimal-disruption adjustment.
>
> Immediately, the expandable diff banner highlights the exact impact: the `5` new Malhotra guests are seated, a tiny handful of existing guests shift tables to absorb them, and **roughly 99% of the hall never moves**. Clicking **Impacted** filters the floor plan down to just the affected tables, and selecting any moved guest updates **Why Here?** with why they shifted."

*(Finish by clicking **Reset demo** if returning to the shared baseline.)*

---

## 2:35 – 3:00 · Local-First to Production AWS Architecture
**Screen:** Architecture slide or split view showing `backend/lambda_router.py`, `infra/lib/shaadi-stack.ts`, and `web/src/api.ts`.

> "Under the hood, **Bandhan** runs the exact same Python 3.12 Lambda handlers locally through FastAPI with an in-memory repository—zero AWS credentials required—and deploys to AWS via CDK: an **Amplify**-hosted React app, **HTTP API Gateway v2** with open CORS for Amplify plus `$default` stage throttling (`rateLimit: 5`, `burstLimit: 10`), strict `256 KB` / `25`-guest input caps with no auth on the public demo, a **2048 MB container-image Lambda** running OR-Tools CP-SAT, **DynamoDB** single-table shared demo persistence (`PK = EVENT#<id>`), and **CloudWatch** logs. Thank you!"
