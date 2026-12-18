from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from shaadi_solver import (
    Guest,
    PlanChanges,
    PlanSnapshot,
    ResolveResult,
    SolveRequest,
    SolveResult,
    SolverConstraints,
    SolverWeights,
    Table,
)
from shaadi_solver.explanations import build_score_breakdown


_ROLE_AGE_MAP: dict[str, int] = {
    "grandparent": 75,
    "elder": 67,
    "vip": 42,
    "adult": 35,
    "child": 10,
}

DEFAULT_EVENT_ID = "shaadi-2026-winter"


def _guest_to_solver(raw_guest: dict[str, Any]) -> Guest:
    """Convert an API-contract camelCase guest dict into a solver Guest model."""
    role = str(raw_guest.get("role") or "adult")
    age = int(raw_guest.get("age") if raw_guest.get("age") is not None else _ROLE_AGE_MAP.get(role, 35))
    wheelchair = bool(raw_guest.get("wheelchair") or raw_guest.get("needs_wheelchair"))
    no_draught = bool(raw_guest.get("noDraught"))
    warm_pref = int(raw_guest.get("warmthPreference") or 0)
    cold_sensitive = bool(
        raw_guest.get("cold_sensitive") or no_draught or warm_pref >= 2
    )
    rsvp = str(raw_guest.get("rsvpStatus") or raw_guest.get("rsvp_status") or "confirmed")
    if rsvp not in ("confirmed", "late_add", "cancelled", "pending"):
        rsvp = "confirmed"

    return Guest(
        id=str(raw_guest.get("guestId") or raw_guest.get("id")),
        name=str(raw_guest["name"]),
        family_id=str(raw_guest.get("familyId") or raw_guest.get("family_id") or "FAM-SOLO"),
        age=age,
        needs_wheelchair=wheelchair,
        cold_sensitive=cold_sensitive,
        rsvp_status=rsvp,  # type: ignore[arg-type]
        pinned_table_id=raw_guest.get("pinnedTableId", raw_guest.get("pinned_table_id")),
    )


def _table_to_solver(raw_table: dict[str, Any]) -> Table:
    """Convert an API-contract camelCase table dict into a solver Table model."""
    raw_zone = str(raw_table.get("zone") or ("draughty" if raw_table.get("draughtRisk") else "neutral"))
    accessible = bool(
        raw_table.get("wheelchairAccessible")
        if "wheelchairAccessible" in raw_table
        else raw_table.get("wheelchair_accessible", False)
    )
    max_wc = raw_table.get("maxWheelchairs", raw_table.get("max_wheelchairs"))
    return Table(
        id=str(raw_table.get("tableId") or raw_table.get("id")),
        capacity=int(raw_table["capacity"]),
        zone=raw_zone,  # type: ignore[arg-type]
        wheelchair_accessible=accessible,
        max_wheelchairs=int(max_wc) if max_wc is not None else None,
    )


def _extract_constraints(
    raw_guests: list[dict[str, Any]],
    extra_pairs: list[tuple[str, str]] | None = None,
) -> SolverConstraints:
    """Extract separation pairs and family keep-together IDs from guest list."""
    seen: set[tuple[str, str]] = set()
    pairs: list[tuple[str, str]] = []
    family_ids: list[str] = []
    seen_fams: set[str] = set()

    for g in raw_guests:
        gid = str(g.get("guestId") or g.get("id"))
        fid = str(g.get("familyId") or g.get("family_id") or "")
        if fid and fid not in seen_fams:
            seen_fams.add(fid)
            family_ids.append(fid)
        for other in g.get("avoidGuestIds") or []:
            oid = str(other)
            key = (gid, oid) if gid <= oid else (oid, gid)
            if key not in seen:
                seen.add(key)
                pairs.append((gid, oid))

    for a, b in extra_pairs or []:
        key = (a, b) if a <= b else (b, a)
        if key not in seen:
            seen.add(key)
            pairs.append((a, b))

    return SolverConstraints(separate_pairs=pairs, keep_together=family_ids)


def _weights_from_body(body: dict[str, Any]) -> SolverWeights:
    raw_w = body.get("weights") or {}
    if not isinstance(raw_w, dict):
        return SolverWeights()
    return SolverWeights(
        family_split_penalty=int(raw_w.get("familyCohesion", raw_w.get("family_split_penalty", 200))),
        cold_sensitive_warm_bonus=int(raw_w.get("warmthMatch", raw_w.get("cold_sensitive_warm_bonus", 40))),
        elderly_warm_bonus=int(raw_w.get("grandparentWarmBonus", raw_w.get("elderly_warm_bonus", 50))),
        stability_keep_bonus=int(
            body.get("stabilityPenaltyPerMove", raw_w.get("stability_keep_bonus", 100))
        ),
    )


def event_to_solve_request(
    event_data: dict[str, Any],
    body: dict[str, Any] | None = None,
    previous_plan_map: dict[str, str] | None = None,
) -> SolveRequest:
    """Build a SolveRequest from an API-contract event document and request body."""
    body = body or {}
    raw_guests = event_data.get("guests", [])
    raw_tables = event_data.get("tables", [])
    solver_guests = [_guest_to_solver(g) for g in raw_guests]
    solver_tables = [_table_to_solver(t) for t in raw_tables]
    extra_pairs = [
        (str(p[0]), str(p[1])) for p in (body.get("addSeparatePairs") or []) if len(p) == 2
    ]
    constraints = _extract_constraints(raw_guests, extra_pairs=extra_pairs)
    weights = _weights_from_body(body)
    timeout_ms = body.get("timeoutMs")
    timeout_seconds = min(10.0, max(0.5, float(timeout_ms) / 1000.0)) if timeout_ms else 8.0

    return SolveRequest(
        guests=solver_guests,
        tables=solver_tables,
        constraints=constraints,
        previous_plan=previous_plan_map,
        weights=weights,
        timeout_seconds=timeout_seconds,
    )


def validate_event_data(event_data: dict[str, Any]) -> dict[str, Any]:
    """Validate structural integrity and hard-constraint feasibility of an event."""
    errors: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    tables = event_data.get("tables") or []
    guests = event_data.get("guests") or []

    if not tables:
        errors.append({"code": "NO_TABLES", "detail": "Event must define at least one table."})
    if not guests:
        errors.append({"code": "NO_GUESTS", "detail": "Event must define at least one guest."})

    table_by_id = {t.get("tableId"): t for t in tables if t.get("tableId")}
    if len(table_by_id) != len(tables):
        errors.append({"code": "DUPLICATE_TABLE_ID", "detail": "Table IDs must be unique and non-empty."})

    guest_by_id = {g.get("guestId"): g for g in guests if g.get("guestId")}
    if len(guest_by_id) != len(guests):
        errors.append({"code": "DUPLICATE_GUEST_ID", "detail": "Guest IDs must be unique and non-empty."})

    active_guests = [g for g in guests if g.get("rsvpStatus", "confirmed") != "cancelled"]
    total_units = sum(int(g.get("seatUnits") or (2 if g.get("wheelchair") else 1)) for g in active_guests)
    total_cap = sum(int(t.get("capacity") or 0) for t in tables)
    if total_units > total_cap:
        errors.append(
            {
                "code": "CAPACITY_EXCEEDED",
                "detail": f"Active guests require {total_units} seat-units, total capacity is {total_cap}.",
            }
        )

    wc_count = sum(1 for g in active_guests if g.get("wheelchair"))
    wc_cap = sum(
        int(t.get("maxWheelchairs", 2 if t.get("wheelchairAccessible") else 0))
        for t in tables
        if t.get("wheelchairAccessible") and int(t.get("capacity") or 0) >= 2
    )
    if wc_count > wc_cap:
        errors.append(
            {
                "code": "WHEELCHAIR_CAPACITY_EXCEEDED",
                "detail": f"{wc_count} wheelchair guests require accessible tables, max capacity is {wc_cap}.",
            }
        )

    for g in active_guests:
        gid = g.get("guestId", "?")
        pin = g.get("pinnedTableId")
        if pin is not None:
            t = table_by_id.get(pin)
            if t is None:
                errors.append({"code": "INVALID_PIN", "detail": f"Guest {gid} pinned to unknown table {pin}."})
            elif g.get("wheelchair") and not t.get("wheelchairAccessible"):
                errors.append(
                    {
                        "code": "INACCESSIBLE_PIN",
                        "detail": f"Wheelchair guest {gid} pinned to non-accessible table {pin}.",
                    }
                )
        for av in g.get("avoidGuestIds") or []:
            if av in guest_by_id and pin and guest_by_id[av].get("pinnedTableId") == pin:
                errors.append(
                    {
                        "code": "CONFLICTING_PINS",
                        "detail": f"Separated guests {gid} and {av} are both pinned to {pin}.",
                    }
                )

    warm_cap = sum(int(t.get("capacity") or 0) for t in tables if t.get("zone") == "warm")
    warm_reqs = sum(1 for g in active_guests if g.get("warmthPreference") == 2)
    if warm_reqs > warm_cap:
        warnings.append(
            {
                "code": "WARM_CONTENTION",
                "detail": f"{warm_reqs} guests requested warm tables, warm capacity is {warm_cap} units.",
            }
        )

    return {
        "valid": len(errors) == 0,
        "eventId": event_data.get("eventId"),
        "errors": errors,
        "warnings": warnings,
        "summary": {
            "activeGuests": len(active_guests),
            "totalSeatUnits": total_units,
            "totalCapacity": total_cap,
            "wheelchairGuests": wc_count,
            "wheelchairCapacity": wc_cap,
            "warmRequests": warm_reqs,
            "warmCapacity": warm_cap,
        },
    }


def solve_result_to_api_plan(
    event_data: dict[str, Any],
    result: SolveResult,
    plan_id: str,
) -> dict[str, Any]:
    """Convert a shaadi_solver SolveResult into API_CONTRACT.md SeatingPlan JSON."""
    table_meta = {t["tableId"]: t for t in event_data.get("tables", [])}
    guest_meta = {g["guestId"]: g for g in event_data.get("guests", [])}
    summary_by_tid = {s.table_id: s for s in result.table_summaries}

    table_summaries = []
    for t in event_data.get("tables", []):
        tid = t["tableId"]
        s = summary_by_tid.get(tid)
        table_summaries.append(
            {
                "tableId": tid,
                "guestIds": s.guest_ids if s else [],
                "seatUnitsUsed": s.seat_units_used if s else 0,
                "capacity": t["capacity"],
                "wheelchairCount": s.wheelchair_count if s else 0,
                "zone": t.get("zone", "neutral"),
                "warmthScore": t.get("warmthScore", 5),
            }
        )

    warm_requests_total = 0
    warm_requests_satisfied = 0
    no_draught_protected = 0
    wheelchairs_seated = 0

    assignments = []
    for a in result.assignments:
        g = guest_meta.get(a.guest_id, {})
        t = table_meta.get(a.table_id, {})
        warm_pref = int(g.get("warmthPreference") or 0)
        zone = t.get("zone", a.table_zone)
        if warm_pref == 2:
            warm_requests_total += 1
            if zone == "warm":
                warm_requests_satisfied += 1
        if g.get("noDraught") and not t.get("draughtRisk"):
            no_draught_protected += 1
        if g.get("wheelchair") and t.get("wheelchairAccessible"):
            wheelchairs_seated += 1

        sat = "medium" if (warm_pref == 2 and zone != "warm") else "high"
        assignments.append(
            {
                "guestId": a.guest_id,
                "tableId": a.table_id,
                "seatUnits": a.seat_units,
                "pinned": g.get("pinnedTableId") is not None,
                "satisfaction": sat,
                "explanation": a.explanation,
            }
        )

    bd = result.score_breakdown
    return {
        "planId": plan_id,
        "eventId": event_data["eventId"],
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "solverStatus": result.status,
        "solveTimeMs": bd.solve_time_ms,
        "metrics": {
            "totalGuests": bd.total_active_guests,
            "totalSeatUnitsUsed": bd.total_seat_units_used,
            "totalCapacity": bd.total_capacity,
            "hardViolations": 0 if bd.hard_constraints_satisfied else 1,
            "familiesSplit": bd.families_split,
            "warmRequestsTotal": warm_requests_total,
            "warmRequestsSatisfied": warm_requests_satisfied,
            "noDraughtProtected": no_draught_protected,
            "wheelchairsSeated": wheelchairs_seated,
        },
        "tableSummaries": table_summaries,
        "assignments": assignments,
    }


def score_api_plan(
    event_data: dict[str, Any],
    plan_data: dict[str, Any],
) -> dict[str, Any]:
    """Score an existing API-contract plan against the event's guests and tables."""
    req = event_to_solve_request(event_data)
    active_guests = [g for g in req.guests if g.is_active]
    assignment_map = {a["guestId"]: a["tableId"] for a in plan_data.get("assignments", [])}

    # Check hard constraint satisfaction
    table_by_id = {t.id: t for t in req.tables}
    guest_by_id = {g.id: g for g in active_guests}
    used_units: dict[str, int] = {}
    wc_counts: dict[str, int] = {}
    guests_at_table: dict[str, set[str]] = {}
    hard_violations = 0

    for g in active_guests:
        tid = assignment_map.get(g.id)
        if not tid or tid not in table_by_id:
            hard_violations += 1
            continue
        t = table_by_id[tid]
        used_units[tid] = used_units.get(tid, 0) + g.seat_units
        guests_at_table.setdefault(tid, set()).add(g.id)
        if g.needs_wheelchair:
            wc_counts[tid] = wc_counts.get(tid, 0) + 1
            if not t.wheelchair_accessible:
                hard_violations += 1
        if g.pinned_table_id is not None and g.pinned_table_id != tid:
            hard_violations += 1

    for tid, units in used_units.items():
        t = table_by_id[tid]
        if units > t.capacity:
            hard_violations += 1
        if wc_counts.get(tid, 0) > t.effective_max_wheelchairs:
            hard_violations += 1

    for u_id, v_id in req.constraints.separate_pairs:
        if u_id in guest_by_id and v_id in guest_by_id:
            if assignment_map.get(u_id) and assignment_map.get(u_id) == assignment_map.get(v_id):
                hard_violations += 1

    # Safely compute breakdown only when every active guest has a valid table
    if all(assignment_map.get(g.id) in table_by_id for g in active_guests):
        _, _, tmp = build_score_breakdown(
            status="OPTIMAL" if hard_violations == 0 else "INFEASIBLE",
            solve_time_ms=int(plan_data.get("solveTimeMs") or 0),
            total_objective=0,
            active_guests=active_guests,
            tables=req.tables,
            assignment_map=assignment_map,
            constraints=req.constraints,
            previous_plan=None,
            weights=req.weights,
        )
        obj = (
            tmp.warm_comfort_score
            - tmp.draughty_penalty_score
            - tmp.family_cohesion_penalty
            + tmp.stability_score
        )
        breakdown_dict = tmp.model_copy(
            update={
                "total_objective": obj,
                "hard_constraints_satisfied": hard_violations == 0,
            }
        ).model_dump()
    else:
        breakdown_dict = {"hard_constraints_satisfied": False}

    return {
        "eventId": event_data["eventId"],
        "planId": plan_data.get("planId"),
        "hardViolations": hard_violations,
        "valid": hard_violations == 0,
        "metrics": plan_data.get("metrics", {}),
        "scoreBreakdown": breakdown_dict,
    }


def apply_rsvp_and_build_snapshot(
    event_data: dict[str, Any],
    base_plan: dict[str, Any],
    body: dict[str, Any],
) -> tuple[dict[str, Any], PlanSnapshot, PlanChanges]:
    """Build PlanSnapshot & PlanChanges and return updated event_data for persistence."""
    updated_event = {
        **event_data,
        "guests": [dict(g) for g in event_data.get("guests", [])],
    }
    guest_map = {g["guestId"]: g for g in updated_event["guests"]}

    add_guests_raw: list[dict[str, Any]] = list(body.get("addGuests") or [])
    cancel_ids: list[str] = list(body.get("cancelGuestIds") or [])
    extra_pairs = [
        (str(p[0]), str(p[1])) for p in (body.get("addSeparatePairs") or []) if len(p) == 2
    ]

    # Merge any new guests into the persisted event record
    for g_raw in add_guests_raw:
        gid = g_raw["guestId"]
        if gid in guest_map:
            guest_map[gid].update(g_raw)
        else:
            updated_event["guests"].append(dict(g_raw))
            guest_map[gid] = updated_event["guests"][-1]

    for cid in cancel_ids:
        if cid in guest_map:
            guest_map[cid]["rsvpStatus"] = "cancelled"

    for a_id, b_id in extra_pairs:
        if a_id in guest_map and b_id in guest_map:
            av_a = list(guest_map[a_id].get("avoidGuestIds") or [])
            if b_id not in av_a:
                av_a.append(b_id)
                guest_map[a_id]["avoidGuestIds"] = av_a
            av_b = list(guest_map[b_id].get("avoidGuestIds") or [])
            if a_id not in av_b:
                av_b.append(a_id)
                guest_map[b_id]["avoidGuestIds"] = av_b

    base_req = event_to_solve_request(event_data, body=body)
    prev_assignments = {
        a["guestId"]: a["tableId"] for a in base_plan.get("assignments", [])
    }
    snapshot = PlanSnapshot(
        guests=base_req.guests,
        tables=base_req.tables,
        constraints=base_req.constraints,
        assignments=prev_assignments,
        weights=base_req.weights,
        previous_score=None,
        timeout_seconds=base_req.timeout_seconds,
    )

    move_penalty = int(body.get("stabilityPenaltyPerMove") or 500)
    changes = PlanChanges(
        add_guests=[_guest_to_solver(g) for g in add_guests_raw],
        drop_guest_ids=cancel_ids,
        add_separate_pairs=extra_pairs,
        move_penalty=move_penalty,
    )
    return updated_event, snapshot, changes


def resolve_result_to_rsvp_response(
    event_data: dict[str, Any],
    previous_plan_id: str,
    new_plan_id: str,
    resolved: ResolveResult,
) -> dict[str, Any]:
    """Convert a ResolveResult into API_CONTRACT.md /rsvp/late response JSON."""
    new_plan_json = solve_result_to_api_plan(event_data, resolved.plan, new_plan_id)
    d = resolved.diff
    return {
        "previousPlanId": previous_plan_id,
        "newPlan": new_plan_json,
        "diff": {
            "previousPlanId": previous_plan_id,
            "newPlanId": new_plan_id,
            "summary": {
                "addedCount": d.added_count,
                "removedCount": d.dropped_count,
                "movedCount": d.moved_count,
                "unchangedCount": d.unchanged_count,
                "tablesImpacted": d.tables_impacted,
            },
            "added": [
                {
                    "guestId": x.guest_id,
                    "name": x.guest_name,
                    "familyId": x.family_id,
                    "toTableId": x.to_table_id,
                    "reason": x.reason,
                }
                for x in d.added
            ],
            "removed": [
                {
                    "guestId": x.guest_id,
                    "name": x.guest_name,
                    "familyId": x.family_id,
                    "fromTableId": x.from_table_id,
                    "reason": x.reason,
                }
                for x in d.dropped
            ],
            "moved": [
                {
                    "guestId": m.guest_id,
                    "name": m.guest_name,
                    "familyId": m.family_id,
                    "fromTableId": m.from_table_id,
                    "toTableId": m.to_table_id,
                    "reason": m.reason,
                }
                for m in d.moved
            ],
        },
        "newScore": resolved.new_score.model_dump(),
    }
