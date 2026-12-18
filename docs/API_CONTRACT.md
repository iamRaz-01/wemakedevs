# Shaadi Seating Solver — API Contract

Base URL (local FastAPI): `http://localhost:8000`
Base URL (AWS API Gateway): `https://<api-id>.execute-api.<region>.amazonaws.com`
Content-Type: `application/json` (no auth required for hackathon demo)

---

## Endpoints Overview

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check + active storage backend |
| `GET` | `/api/events/{eventId}` | Fetch event metadata, 2D venue layout, tables, and guests |
| `POST` | `/api/events/{eventId}/solve` | Run CP-SAT initial solve; return plan with per-guest explanations |
| `POST` | `/api/events/{eventId}/rsvp/late` | Apply late RSVP family change + minimal-disruption re-solve + diff |
| `PATCH` | `/api/events/{eventId}/guests/{guestId}/pin` | Pin/unpin a guest to a specific table |
| `GET` | `/api/events/{eventId}/plans/{planId}` | Retrieve a stored seating plan by ID |
| `POST` | `/api/events/{eventId}/reset` | Reset demo event back to baseline 400-guest seed |

---

## 1. `GET /health`

### Response `200 OK`
```json
{
  "status": "ok",
  "storage": "local_json",
  "solver": "ortools_cpsat",
  "version": "0.1.0"
}
```
(`storage` is `"local_json"` locally or `"dynamodb"` in AWS Lambda.)

---

## 2. `GET /api/events/{eventId}`

### Response `200 OK`
Matches `/web/mock/event.json`.

```json
{
  "eventId": "shaadi-2026-winter",
  "name": "Aarav & Meera Winter Reception",
  "date": "2026-12-20",
  "latestPlanId": "plan-001",
  "venue": {
    "width": 1200,
    "height": 800,
    "stage": { "label": "Mandap / Stage", "x": 450, "y": 24, "width": 300, "height": 72 },
    "heaters": [
      { "id": "H1", "label": "Patio Heater North-West", "x": 210, "y": 220, "radius": 230 },
      { "id": "H2", "label": "Patio Heater North-East", "x": 990, "y": 220, "radius": 230 }
    ],
    "doors": [
      { "id": "D1", "label": "Main Garden Entrance", "x": 110, "y": 770, "draughtRadius": 220 },
      { "id": "D2", "label": "Service Courtyard Door", "x": 1090, "y": 770, "draughtRadius": 220 }
    ]
  },
  "tables": [
    {
      "tableId": "T01",
      "label": "Table 1",
      "capacity": 10,
      "x": 180,
      "y": 170,
      "zone": "warm",
      "warmthScore": 10,
      "draughtRisk": false,
      "wheelchairAccessible": true,
      "maxWheelchairs": 2
    }
  ],
  "guests": [
    {
      "guestId": "G001",
      "name": "Dadi Kamala Sharma",
      "familyId": "FAM-001",
      "side": "groom",
      "role": "grandparent",
      "rsvpStatus": "confirmed",
      "wheelchair": false,
      "noDraught": true,
      "warmthPreference": 2,
      "seatUnits": 1,
      "avoidGuestIds": [],
      "pinnedTableId": null,
      "tags": ["grandparent", "no-draught", "warm-priority"]
    }
  ]
}
```

### Error `404 Not Found`
```json
{
  "error": "EVENT_NOT_FOUND",
  "message": "Event 'unknown-id' does not exist."
}
```

---

## 3. `POST /api/events/{eventId}/solve`

Runs OR-Tools CP-SAT from scratch (respecting any `pinnedTableId` on guests).

### Request Body
```json
{
  "timeoutMs": 3000,
  "weights": {
    "familyCohesion": 100,
    "warmthMatch": 25,
    "grandparentWarmBonus": 40
  }
}
```
All fields are optional; defaults apply if `{}` is sent.

### Response `200 OK`
Matches `/web/mock/solved-plan.json`.

```json
{
  "planId": "plan-001",
  "eventId": "shaadi-2026-winter",
  "createdAt": "2026-12-18T20:45:00+05:30",
  "solverStatus": "OPTIMAL",
  "solveTimeMs": 412,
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
  },
  "tableSummaries": [
    {
      "tableId": "T02",
      "guestIds": ["G001", "G002", "G003", "G004", "G005"],
      "seatUnitsUsed": 6,
      "capacity": 10,
      "wheelchairCount": 1,
      "zone": "warm",
      "warmthScore": 10
    }
  ],
  "assignments": [
    {
      "guestId": "G001",
      "tableId": "T02",
      "seatUnits": 2,
      "pinned": false,
      "satisfaction": "high",
      "explanation": "Assigned to accessible Table 2 (2 seat-units reserved); seated together with all 5 FAM-001 members."
    }
  ]
}
```

### Error `422 Unprocessable Entity` (Infeasible constraints)
```json
{
  "error": "INFEASIBLE_PLAN",
  "message": "No valid seating plan satisfies all hard constraints.",
  "conflicts": [
    {
      "code": "WHEELCHAIR_CAPACITY_EXCEEDED",
      "detail": "15 wheelchair guests require accessible tables, max capacity is 12."
    }
  ]
}
```

---

## 4. `POST /api/events/{eventId}/rsvp/late`

Applies a late RSVP change (adding guests, cancelling guests, or updating constraints) and performs a **minimal-disruption re-solve** anchored to `basePlanId`.

### Request Body
```json
{
  "basePlanId": "plan-001",
  "stabilityPenaltyPerMove": 80,
  "addGuests": [
    {
      "guestId": "G401",
      "name": "Bua Sunita Malhotra",
      "familyId": "FAM-099",
      "side": "groom",
      "role": "elder",
      "rsvpStatus": "late_add",
      "wheelchair": true,
      "noDraught": true,
      "warmthPreference": 2,
      "seatUnits": 2,
      "avoidGuestIds": [],
      "pinnedTableId": null,
      "tags": ["late-rsvp", "wheelchair", "no-draught"]
    }
  ],
  "cancelGuestIds": []
}
```

### Response `200 OK`
Matches `/web/mock/late-rsvp-diff.json` (wrapped with `newPlan` or referenced directly in mock mode).

```json
{
  "previousPlanId": "plan-001",
  "newPlan": {
    "planId": "plan-002",
    "eventId": "shaadi-2026-winter",
    "createdAt": "2026-12-18T20:48:10+05:30",
    "solverStatus": "OPTIMAL",
    "solveTimeMs": 285,
    "metrics": {
      "totalGuests": 405,
      "totalSeatUnitsUsed": 418,
      "totalCapacity": 450,
      "hardViolations": 0,
      "familiesSplit": 0,
      "warmRequestsTotal": 227,
      "warmRequestsSatisfied": 98,
      "noDraughtProtected": 43,
      "wheelchairsSeated": 13
    },
    "tableSummaries": [ "...same shape as /solve..." ],
    "assignments": [ "...same shape as /solve..." ]
  },
  "diff": {
    "previousPlanId": "plan-001",
    "newPlanId": "plan-002",
    "summary": {
      "addedCount": 5,
      "removedCount": 0,
      "movedCount": 4,
      "unchangedCount": 396,
      "tablesImpacted": ["T04", "T28"]
    },
    "added": [
      {
        "guestId": "G401",
        "name": "Bua Sunita Malhotra",
        "familyId": "FAM-099",
        "toTableId": "T04",
        "reason": "Late RSVP family (5 guests, 1 wheelchair = 6 seat-units) placed together at warm accessible Table 4 after shifting 4 flexible friends (FAM-062) to Table 28."
      }
    ],
    "removed": [],
    "moved": [
      {
        "guestId": "G397",
        "name": "Rohan Khanna",
        "familyId": "FAM-062",
        "fromTableId": "T04",
        "toTableId": "T28",
        "reason": "Shifted together as FAM-062 from Table 4 to nearby neutral Table 28 to free warm wheelchair-accessible space for late-RSVP Malhotra family (FAM-099)."
      }
    ]
  }
}
```

---

## 5. `PATCH /api/events/{eventId}/guests/{guestId}/pin`

Pins a guest to a table (or clears pin when `pinnedTableId` is `null`). Does not auto-re-solve; frontend calls `/solve` or `/rsvp/late` afterward.

### Request Body
```json
{
  "pinnedTableId": "T03"
}
```

### Response `200 OK`
```json
{
  "eventId": "shaadi-2026-winter",
  "guestId": "G001",
  "pinnedTableId": "T03"
}
```

---

## 6. `GET /api/events/{eventId}/plans/{planId}`

### Response `200 OK`
Returns the `SeatingPlan` object (identical shape to `POST /api/events/{eventId}/solve`).

### Error `404 Not Found`
```json
{
  "error": "PLAN_NOT_FOUND",
  "message": "Plan 'plan-999' not found for event 'shaadi-2026-winter'."
}
```

---

## 7. `POST /api/events/{eventId}/reset`

Restores the demo event to the clean 400-guest seed and clears derived plans.

### Request Body
`{}`

### Response `200 OK`
```json
{
  "eventId": "shaadi-2026-winter",
  "status": "reset",
  "guestCount": 400
}
```
