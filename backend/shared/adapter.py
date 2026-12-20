from __future__ import annotations

from datetime import datetime, timedelta, timezone
import time
from typing import Any
import uuid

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
MAX_CUSTOM_GUESTS = 500
MAX_CUSTOM_TABLES = 60
CUSTOM_EVENT_TTL_SECONDS = 24 * 60 * 60


def _guest_to_solver(raw_guest: dict[str, Any]) -> Guest:
    """Convert an API-contract guest dict (camelCase or snake_case) into a solver Guest model."""
    role = str(raw_guest.get("role") or "adult")
    age_val = raw_guest.get("age")
    age = (
        int(round(age_val))
        if isinstance(age_val, (int, float)) and not isinstance(age_val, bool)
        else _ROLE_AGE_MAP.get(role, 35)
    )
    wheelchair = bool(raw_guest.get("wheelchair") or raw_guest.get("needs_wheelchair"))
    no_draught = bool(raw_guest.get("noDraught"))
    warm_pref = int(raw_guest.get("warmthPreference") or 0)
    cold_flag = raw_guest.get("cold_sensitive")
    if cold_flag is None:
        cold_flag = raw_guest.get("coldSensitive")
    cold_sensitive = bool(cold_flag or no_draught or warm_pref >= 2)
    rsvp = str(raw_guest.get("rsvpStatus") or raw_guest.get("rsvp_status") or "confirmed")
    if rsvp not in ("confirmed", "late_add", "cancelled", "pending"):
        rsvp = "confirmed"

    gid = raw_guest.get("guestId") if "guestId" in raw_guest else raw_guest.get("guest_id", raw_guest.get("id"))
    fid = raw_guest.get("familyId") if "familyId" in raw_guest else raw_guest.get("family_id")
    pin = raw_guest.get("pinnedTableId") if "pinnedTableId" in raw_guest else raw_guest.get("pinned_table_id")

    return Guest(
        id=str(gid),
        name=str(raw_guest["name"]),
        family_id=str(fid or "FAM-SOLO"),
        age=age,
        needs_wheelchair=wheelchair,
        cold_sensitive=cold_sensitive,
        rsvp_status=rsvp,  # type: ignore[arg-type]
        pinned_table_id=pin,
    )


def _table_to_solver(raw_table: dict[str, Any]) -> Table:
    """Convert an API-contract table dict (camelCase or snake_case) into a solver Table model."""
    raw_zone = str(raw_table.get("zone") or ("draughty" if raw_table.get("draughtRisk") else "neutral"))
    accessible = bool(
        raw_table.get("wheelchairAccessible")
        if "wheelchairAccessible" in raw_table
        else raw_table.get("wheelchair_accessible", False)
    )
    max_wc = raw_table.get("maxWheelchairs", raw_table.get("max_wheelchairs"))
    tid = raw_table.get("tableId") if "tableId" in raw_table else raw_table.get("table_id", raw_table.get("id"))
    return Table(
        id=str(tid),
        capacity=int(raw_table["capacity"]),
        zone=raw_zone,  # type: ignore[arg-type]
        wheelchair_accessible=accessible,
        max_wheelchairs=int(max_wc) if max_wc is not None else None,
    )


def _extract_constraints(
    raw_guests: list[dict[str, Any]],
    extra_pairs: list[tuple[str, str]] | None = None,
    raw_constraints: dict[str, Any] | None = None,
) -> SolverConstraints:
    """Extract separation pairs and family keep-together IDs from guest list & constraints."""
    seen: set[tuple[str, str]] = set()
    pairs: list[tuple[str, str]] = []
    family_ids: list[str] = []
    seen_fams: set[str] = set()

    for g in raw_guests:
        gid_val = g.get("guestId") if "guestId" in g else g.get("guest_id", g.get("id"))
        fid_val = g.get("familyId") if "familyId" in g else g.get("family_id")
        gid = str(gid_val)
        fid = str(fid_val or "")
        if fid and fid not in seen_fams:
            seen_fams.add(fid)
            family_ids.append(fid)
        for other in g.get("avoidGuestIds") or g.get("avoid_guest_ids") or []:
            oid = str(other)
            key = (gid, oid) if gid <= oid else (oid, gid)
            if key not in seen:
                seen.add(key)
                pairs.append((gid, oid))

    rc = raw_constraints or {}
    for pair in rc.get("separate_pairs") or rc.get("separatePairs") or []:
        if isinstance(pair, (list, tuple)) and len(pair) == 2:
            a, b = str(pair[0]), str(pair[1])
            key = (a, b) if a <= b else (b, a)
            if key not in seen:
                seen.add(key)
                pairs.append((a, b))

    for a, b in extra_pairs or []:
        key = (a, b) if a <= b else (b, a)
        if key not in seen:
            seen.add(key)
            pairs.append((a, b))

    for fid in rc.get("keep_together") or rc.get("keepTogether") or []:
        sfid = str(fid)
        if sfid and sfid not in seen_fams:
            seen_fams.add(sfid)
            family_ids.append(sfid)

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
    constraints = _extract_constraints(
        raw_guests,
        extra_pairs=extra_pairs,
        raw_constraints=event_data.get("constraints") if isinstance(event_data.get("constraints"), dict) else None,
    )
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
        seen_t: dict[str, int] = {}
        for idx, t in enumerate(tables):
            tid = t.get("tableId")
            if not tid:
                errors.append({"code": "MISSING_FIELD", "detail": f"tables[{idx}].tableId is required."})
            elif tid in seen_t:
                errors.append(
                    {
                        "code": "DUPLICATE_TABLE_ID",
                        "detail": f'duplicate tableId "{tid}" at tables[{seen_t[tid]}] and tables[{idx}]',
                    }
                )
            else:
                seen_t[tid] = idx

    guest_by_id = {g.get("guestId"): g for g in guests if g.get("guestId")}
    guest_idx_by_id: dict[str, int] = {}
    for idx, g in enumerate(guests):
        gid = g.get("guestId")
        if gid and gid not in guest_idx_by_id:
            guest_idx_by_id[gid] = idx
    if len(guest_by_id) != len(guests):
        seen_g: dict[str, int] = {}
        for idx, g in enumerate(guests):
            gid = g.get("guestId")
            if not gid:
                errors.append({"code": "MISSING_FIELD", "detail": f"guests[{idx}].guestId is required."})
            elif gid in seen_g:
                errors.append(
                    {
                        "code": "DUPLICATE_GUEST_ID",
                        "detail": f'duplicate guestId "{gid}" at guests[{seen_g[gid]}] and guests[{idx}]',
                    }
                )
            else:
                seen_g[gid] = idx

    active_guests = [g for g in guests if g.get("rsvpStatus", "confirmed") != "cancelled"]
    total_units = sum(int(g.get("seatUnits") or (2 if g.get("wheelchair") else 1)) for g in active_guests)
    total_cap = sum(int(t.get("capacity") or 0) for t in tables)
    if total_units > total_cap:
        errors.append(
            {
                "code": "CAPACITY_EXCEEDED",
                "detail": (
                    f"total guests ({len(active_guests)}, requiring {total_units} seat-units) "
                    f"exceed total seats ({total_cap})"
                ),
            }
        )

    wc_guests = [g for g in active_guests if g.get("wheelchair")]
    wc_count = len(wc_guests)
    wc_cap = sum(
        int(t.get("maxWheelchairs", 2 if t.get("wheelchairAccessible") else 0))
        for t in tables
        if t.get("wheelchairAccessible") and int(t.get("capacity") or 0) >= 2
    )
    if wc_count > wc_cap:
        if wc_cap == 0 and wc_guests:
            first_wc = wc_guests[0]
            first_gid = first_wc.get("guestId", f"guests[{guest_idx_by_id.get(first_wc.get('guestId', ''), 0)}]")
            errors.append(
                {
                    "code": "WHEELCHAIR_CAPACITY_EXCEEDED",
                    "detail": f'guest "{first_gid}" is a wheelchair user but no accessible table exists',
                }
            )
        else:
            errors.append(
                {
                    "code": "WHEELCHAIR_CAPACITY_EXCEEDED",
                    "detail": (
                        f"{wc_count} wheelchair guests require accessible tables, "
                        f"but accessible tables allow at most {wc_cap}"
                    ),
                }
            )

    for g in active_guests:
        gid = g.get("guestId", "?")
        g_idx = guest_idx_by_id.get(gid, 0)
        pin = g.get("pinnedTableId")
        if pin is not None:
            t = table_by_id.get(pin)
            if t is None:
                errors.append(
                    {
                        "code": "INVALID_PIN",
                        "detail": f'guests[{g_idx}].pinnedTableId ("{gid}") references unknown table "{pin}"',
                    }
                )
            elif g.get("wheelchair") and not t.get("wheelchairAccessible"):
                errors.append(
                    {
                        "code": "INACCESSIBLE_PIN",
                        "detail": f'wheelchair guest "{gid}" at guests[{g_idx}] is pinned to non-accessible table "{pin}"',
                    }
                )
        for av in g.get("avoidGuestIds") or []:
            if av not in guest_by_id:
                errors.append(
                    {
                        "code": "UNKNOWN_GUEST_REF",
                        "detail": f'guests[{g_idx}].avoidGuestIds ("{gid}") references unknown guest "{av}"',
                    }
                )
            elif av in guest_by_id and pin and guest_by_id[av].get("pinnedTableId") == pin:
                errors.append(
                    {
                        "code": "CONFLICTING_PINS",
                        "detail": f'separated guests "{gid}" and "{av}" are both pinned to table "{pin}"',
                    }
                )

    # Check explicit constraints block (unknown references + mandatory keep_together vs separate_pairs)
    raw_constraints = event_data.get("constraints") or {}
    if isinstance(raw_constraints, dict):
        all_fams = {str(g.get("familyId") or "") for g in guests if g.get("familyId")}
        mandatory_fams = {
            str(fid)
            for fid in (raw_constraints.get("keep_together") or raw_constraints.get("keepTogether") or [])
            if str(fid)
        }
        for fid in sorted(mandatory_fams):
            if fid not in all_fams:
                errors.append(
                    {
                        "code": "UNKNOWN_FAMILY_REF",
                        "detail": f'constraints.keep_together references unknown familyId "{fid}"',
                    }
                )

        # Collect all separation pairs (guest avoidGuestIds + constraints.separate_pairs)
        active_by_id = {g.get("guestId"): g for g in active_guests if g.get("guestId")}
        sep_seen: set[tuple[str, str]] = set()
        sep_pairs: list[tuple[str, str]] = []
        for g in guests:
            gid = g.get("guestId")
            for av in g.get("avoidGuestIds") or []:
                if gid and av:
                    k = (gid, av) if gid <= av else (av, gid)
                    if k not in sep_seen:
                        sep_seen.add(k)
                        sep_pairs.append(k)
        for p_idx, pair in enumerate(
            raw_constraints.get("separate_pairs") or raw_constraints.get("separatePairs") or []
        ):
            if not isinstance(pair, (list, tuple)) or len(pair) != 2:
                errors.append(
                    {
                        "code": "INVALID_CONSTRAINT",
                        "detail": f"constraints.separate_pairs[{p_idx}] must be a 2-guest [idA, idB] pair",
                    }
                )
                continue
            a, b = str(pair[0]), str(pair[1])
            if a not in guest_by_id:
                errors.append(
                    {
                        "code": "UNKNOWN_GUEST_REF",
                        "detail": f'constraints.separate_pairs[{p_idx}] references unknown guest "{a}"',
                    }
                )
            if b not in guest_by_id:
                errors.append(
                    {
                        "code": "UNKNOWN_GUEST_REF",
                        "detail": f'constraints.separate_pairs[{p_idx}] references unknown guest "{b}"',
                    }
                )
            if a == b:
                errors.append(
                    {
                        "code": "INVALID_CONSTRAINT",
                        "detail": f'constraints.separate_pairs[{p_idx}]: guest "{a}" cannot be separated from themselves',
                    }
                )
            k = (a, b) if a <= b else (b, a)
            if k not in sep_seen:
                sep_seen.add(k)
                sep_pairs.append(k)

        for a, b in sep_pairs:
            ga = active_by_id.get(a)
            gb = active_by_id.get(b)
            if ga and gb and ga.get("familyId") and ga.get("familyId") == gb.get("familyId"):
                fam = str(ga.get("familyId"))
                if fam in mandatory_fams:
                    errors.append(
                        {
                            "code": "FAMILY_SEPARATION_CONFLICT",
                            "detail": (
                                f'separated guests "{ga.get("name", a)}" ({a}) and "{gb.get("name", b)}" ({b}) '
                                f'share mandatory keep_together family "{fam}"'
                            ),
                        }
                    )

    # Check per-table pinned capacity overflow
    pinned_units_by_table: dict[str, int] = {}
    pinned_wc_by_table: dict[str, int] = {}
    for g in active_guests:
        pin = g.get("pinnedTableId")
        if pin and pin in table_by_id:
            pinned_units_by_table[pin] = pinned_units_by_table.get(pin, 0) + int(
                g.get("seatUnits") or (2 if g.get("wheelchair") else 1)
            )
            if g.get("wheelchair"):
                pinned_wc_by_table[pin] = pinned_wc_by_table.get(pin, 0) + 1
    for tid, units in pinned_units_by_table.items():
        t = table_by_id[tid]
        cap = int(t.get("capacity") or 0)
        if units > cap:
            errors.append(
                {
                    "code": "PINNED_CAPACITY_EXCEEDED",
                    "detail": f"Pinned guests at table {tid} require {units} seat-units, exceeding capacity {cap}.",
                }
            )
        wc_max = int(t.get("maxWheelchairs", 2 if t.get("wheelchairAccessible") else 0))
        if pinned_wc_by_table.get(tid, 0) > wc_max:
            errors.append(
                {
                    "code": "PINNED_WHEELCHAIR_EXCEEDED",
                    "detail": f"Pinned wheelchair guests at table {tid} ({pinned_wc_by_table[tid]}) exceed table limit ({wc_max}).",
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


class CustomEventValidationError(ValueError):
    """Structured validation error carrying exact field/constraint issues."""

    def __init__(
        self,
        message: str,
        errors: list[dict[str, str]],
        code: str = "INVALID_EVENT_PAYLOAD",
    ) -> None:
        super().__init__(message)
        self.message = message
        self.errors = errors
        self.code = code


def _default_venue(raw_venue: Any, tables: list[dict[str, Any]]) -> dict[str, Any]:
    if isinstance(raw_venue, dict) and "stage" in raw_venue:
        return {
            "width": int(raw_venue.get("width") or 1200),
            "height": int(raw_venue.get("height") or 800),
            "stage": raw_venue["stage"],
            "heaters": list(raw_venue.get("heaters") or []),
            "doors": list(raw_venue.get("doors") or []),
        }
    return {
        "width": 1200,
        "height": 800,
        "stage": {"label": "Mandap / Stage", "x": 450, "y": 24, "width": 300, "height": 72},
        "heaters": [
            {"id": "H1", "label": "Patio Heater North-West", "x": 210, "y": 220, "radius": 230},
            {"id": "H2", "label": "Patio Heater North-East", "x": 990, "y": 220, "radius": 230},
        ],
        "doors": [
            {"id": "D1", "label": "Main Garden Entrance", "x": 110, "y": 770, "draughtRadius": 220},
            {"id": "D2", "label": "Service Courtyard Door", "x": 1090, "y": 770, "draughtRadius": 220},
        ],
    }


def prepare_and_validate_custom_event(
    raw_body: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Validate custom event JSON, enforce caps & feasibility, and assign a random ID + 24h TTL."""
    if not isinstance(raw_body, dict):
        raise CustomEventValidationError(
            "Event payload must be a JSON object.",
            [{"code": "INVALID_PAYLOAD", "detail": "Event payload must be a JSON object."}],
        )

    errors: list[dict[str, str]] = []
    raw_tables = raw_body.get("tables")
    raw_guests = raw_body.get("guests")

    if "tables" not in raw_body or not isinstance(raw_tables, list) or len(raw_tables) == 0:
        errors.append(
            {
                "code": "MISSING_TABLES",
                "detail": "Missing required field 'tables' (must be a non-empty JSON array).",
            }
        )
    elif len(raw_tables) > MAX_CUSTOM_TABLES:
        errors.append(
            {
                "code": "TOO_MANY_TABLES",
                "detail": f"Custom events are limited to {MAX_CUSTOM_TABLES} tables (received {len(raw_tables)}).",
            }
        )

    if "guests" not in raw_body or not isinstance(raw_guests, list) or len(raw_guests) == 0:
        errors.append(
            {
                "code": "MISSING_GUESTS",
                "detail": "Missing required field 'guests' (must be a non-empty JSON array).",
            }
        )
    elif len(raw_guests) > MAX_CUSTOM_GUESTS:
        errors.append(
            {
                "code": "TOO_MANY_GUESTS",
                "detail": f"Custom events are limited to {MAX_CUSTOM_GUESTS} guests (received {len(raw_guests)}).",
            }
        )

    raw_constraints = raw_body.get("constraints")
    if raw_constraints is not None and not isinstance(raw_constraints, dict):
        errors.append(
            {
                "code": "INVALID_CONSTRAINTS",
                "detail": "Field 'constraints' must be a JSON object when provided.",
            }
        )

    if errors:
        raise CustomEventValidationError(errors[0]["detail"], errors)

    # Normalize & validate tables (accepts tableId / table_id / id and wheelchairAccessible / wheelchair_accessible)
    normalized_tables: list[dict[str, Any]] = []
    seen_tables: dict[str, int] = {}
    for idx, t in enumerate(raw_tables):
        if not isinstance(t, dict):
            errors.append(
                {
                    "code": "INVALID_TABLE",
                    "detail": f"tables[{idx}] must be a JSON object.",
                }
            )
            continue
        raw_tid = t.get("tableId") if "tableId" in t else (t.get("table_id") if "table_id" in t else t.get("id"))
        tid = str(raw_tid).strip() if raw_tid is not None else ""
        if not tid:
            errors.append(
                {
                    "code": "MISSING_FIELD",
                    "detail": f"tables[{idx}].tableId (or table_id) is required.",
                }
            )
            continue
        if tid in seen_tables:
            errors.append(
                {
                    "code": "DUPLICATE_TABLE_ID",
                    "detail": f'duplicate tableId "{tid}" at tables[{seen_tables[tid]}] and tables[{idx}]',
                }
            )
            continue
        seen_tables[tid] = idx

        cap_val = t.get("capacity")
        if isinstance(cap_val, bool) or not isinstance(cap_val, int) or cap_val < 1:
            errors.append(
                {
                    "code": "INVALID_CAPACITY",
                    "detail": f'tables[{idx}].capacity ("{tid}") is required and must be a positive integer.',
                }
            )
            continue

        raw_zone = str(t.get("zone") or ("draught" if t.get("draughtRisk") else "neutral")).strip().lower()
        if raw_zone not in ("warm", "neutral", "draught", "draughty"):
            errors.append(
                {
                    "code": "INVALID_ZONE",
                    "detail": f'tables[{idx}].zone ("{tid}") must be "warm", "neutral", or "draughty" (got "{raw_zone}").',
                }
            )
            continue
        ui_zone = "draught" if raw_zone == "draughty" else raw_zone
        raw_acc = (
            t["wheelchairAccessible"]
            if "wheelchairAccessible" in t
            else t.get("wheelchair_accessible")
        )
        if raw_acc is not None and not isinstance(raw_acc, bool):
            errors.append(
                {
                    "code": "INVALID_FIELD_TYPE",
                    "detail": f'tables[{idx}].wheelchairAccessible ("{tid}") must be true or false.',
                }
            )
            continue
        accessible = bool(raw_acc) if raw_acc is not None else False
        max_wc_raw = t.get("maxWheelchairs", t.get("max_wheelchairs"))
        max_wc = int(max_wc_raw) if max_wc_raw is not None else (2 if accessible else 0)
        warmth_default = 10 if ui_zone == "warm" else (1 if ui_zone == "draught" else 5)
        normalized_tables.append(
            {
                "tableId": tid,
                "label": str(t.get("label") or f"Table {idx + 1}"),
                "capacity": cap_val,
                "x": int(t.get("x") if t.get("x") is not None else 180 + (idx % 5) * 210),
                "y": int(t.get("y") if t.get("y") is not None else 170 + (idx // 5) * 140),
                "zone": ui_zone,
                "warmthScore": int(t.get("warmthScore") if t.get("warmthScore") is not None else warmth_default),
                "draughtRisk": bool(
                    t.get("draughtRisk") if "draughtRisk" in t else ui_zone == "draught"
                ),
                "wheelchairAccessible": accessible,
                "maxWheelchairs": max_wc,
            }
        )

    # Normalize & validate guests (accepts guestId/guest_id/id, familyId/family_id, cold_sensitive/coldSensitive)
    normalized_guests: list[dict[str, Any]] = []
    seen_guests: dict[str, int] = {}
    for idx, g in enumerate(raw_guests):
        if not isinstance(g, dict):
            errors.append(
                {
                    "code": "INVALID_GUEST",
                    "detail": f"guests[{idx}] must be a JSON object.",
                }
            )
            continue
        raw_gid = g.get("guestId") if "guestId" in g else (g.get("guest_id") if "guest_id" in g else g.get("id"))
        gid = str(raw_gid).strip() if raw_gid is not None else ""
        if not gid:
            errors.append(
                {
                    "code": "MISSING_FIELD",
                    "detail": f"guests[{idx}].guestId (or guest_id) is required.",
                }
            )
            continue
        if gid in seen_guests:
            errors.append(
                {
                    "code": "DUPLICATE_GUEST_ID",
                    "detail": f'duplicate guestId "{gid}" at guests[{seen_guests[gid]}] and guests[{idx}]',
                }
            )
            continue
        seen_guests[gid] = idx

        raw_name = g.get("name")
        if raw_name is not None and not isinstance(raw_name, str):
            errors.append(
                {
                    "code": "INVALID_FIELD_TYPE",
                    "detail": f'guests[{idx}].name ("{gid}") must be a string.',
                }
            )
            continue
        name = str(raw_name or "").strip()
        if not name:
            errors.append(
                {
                    "code": "MISSING_FIELD",
                    "detail": f'guests[{idx}].name is required (guest "{gid}").',
                }
            )
            continue

        raw_wc = g.get("wheelchair") if "wheelchair" in g else g.get("needs_wheelchair")
        if raw_wc is not None and not isinstance(raw_wc, bool):
            errors.append(
                {
                    "code": "INVALID_FIELD_TYPE",
                    "detail": f"guests[{idx}].wheelchair must be true or false.",
                }
            )
            continue
        wheelchair = bool(raw_wc) if raw_wc is not None else False

        raw_cold = (
            g["cold_sensitive"]
            if "cold_sensitive" in g
            else (g["coldSensitive"] if "coldSensitive" in g else g.get("noDraught"))
        )
        if raw_cold is not None and not isinstance(raw_cold, bool):
            errors.append(
                {
                    "code": "INVALID_FIELD_TYPE",
                    "detail": f"guests[{idx}].cold_sensitive must be true or false.",
                }
            )
            continue
        cold_sensitive = bool(raw_cold) if raw_cold is not None else False

        age: int | None = None
        if "age" in g and g.get("age") is not None:
            age_raw = g.get("age")
            if isinstance(age_raw, bool) or not isinstance(age_raw, (int, float)) or age_raw < 0 or age_raw > 130:
                errors.append(
                    {
                        "code": "INVALID_AGE",
                        "detail": f"guests[{idx}].age must be a number (0-130).",
                    }
                )
                continue
            age = int(round(age_raw))

        raw_role = str(g.get("role") or ("elder" if (age is not None and age >= 65) else "adult")).lower()
        if raw_role not in ("grandparent", "elder", "adult", "child", "vip"):
            raw_role = "adult"
        raw_side = str(g.get("side") or "mutual").lower()
        if raw_side not in ("bride", "groom", "mutual"):
            raw_side = "mutual"
        raw_rsvp = str(g.get("rsvpStatus") or g.get("rsvp_status") or "confirmed").lower()
        if raw_rsvp not in ("confirmed", "late_add", "cancelled", "pending"):
            errors.append(
                {
                    "code": "INVALID_RSVP_STATUS",
                    "detail": f'guests[{idx}].rsvpStatus ("{gid}") has invalid value "{raw_rsvp}".',
                }
            )
            continue
        if raw_rsvp == "pending":
            raw_rsvp = "confirmed"

        no_draught = bool(
            g.get("noDraught")
            if "noDraught" in g
            else (cold_sensitive or raw_role in ("grandparent", "elder"))
        )
        warm_pref_raw = g.get("warmthPreference")
        warm_pref = (
            int(warm_pref_raw)
            if warm_pref_raw in (0, 1, 2)
            else (2 if (no_draught or cold_sensitive) else 1)
        )
        seat_units = int(g.get("seatUnits") or (2 if wheelchair else 1))
        raw_fid = g.get("familyId") if "familyId" in g else g.get("family_id")
        family_id = str(raw_fid or "FAM-SOLO").strip() or "FAM-SOLO"
        pinned_tid = g.get("pinnedTableId") if "pinnedTableId" in g else g.get("pinned_table_id")
        if pinned_tid is not None:
            pinned_tid = str(pinned_tid).strip() or None

        avoid_raw = g.get("avoidGuestIds") if "avoidGuestIds" in g else g.get("avoid_guest_ids")
        if avoid_raw is not None and not isinstance(avoid_raw, list):
            errors.append(
                {
                    "code": "INVALID_AVOID_LIST",
                    "detail": f"guests[{idx}].avoidGuestIds must be an array.",
                }
            )
            continue
        avoid_ids = [str(x).strip() for x in (avoid_raw or []) if str(x).strip()]

        guest_doc: dict[str, Any] = {
            "guestId": gid,
            "name": name,
            "familyId": family_id,
            "side": raw_side,
            "role": raw_role,
            "rsvpStatus": raw_rsvp,
            "wheelchair": wheelchair,
            "noDraught": no_draught,
            "warmthPreference": warm_pref,
            "seatUnits": seat_units,
            "avoidGuestIds": avoid_ids,
            "pinnedTableId": pinned_tid,
            "tags": list(g.get("tags") or []),
        }
        if age is not None:
            guest_doc["age"] = age
        normalized_guests.append(guest_doc)

    if errors:
        raise CustomEventValidationError(errors[0]["detail"], errors)

    # Propagate explicit separate_pairs symmetrically onto guest avoidGuestIds after ref validation
    guest_by_id = {g["guestId"]: g for g in normalized_guests}
    constraints_doc: dict[str, Any] = {}
    if isinstance(raw_constraints, dict):
        raw_pairs = raw_constraints.get("separate_pairs") or raw_constraints.get("separatePairs") or []
        raw_keep = raw_constraints.get("keep_together") or raw_constraints.get("keepTogether") or []
        constraints_doc = {
            "separate_pairs": raw_pairs,
            "keep_together": raw_keep,
        }

    now_epoch = int(time.time())
    expires_at = datetime.fromtimestamp(now_epoch + CUSTOM_EVENT_TTL_SECONDS, tz=timezone.utc).isoformat()
    new_event_id = f"custom-{uuid.uuid4().hex[:10]}"

    event_doc: dict[str, Any] = {
        "eventId": new_event_id,
        "name": str(raw_body.get("name") or "Custom Wedding Seating Event").strip(),
        "date": str(raw_body.get("date") or datetime.now(timezone.utc).date().isoformat()).strip(),
        "latestPlanId": None,
        "isCustom": True,
        "ttl": now_epoch + CUSTOM_EVENT_TTL_SECONDS,
        "expiresAt": expires_at,
        "venue": _default_venue(raw_body.get("venue"), normalized_tables),
        "tables": normalized_tables,
        "guests": normalized_guests,
    }
    if constraints_doc:
        event_doc["constraints"] = constraints_doc

    report = validate_event_data(event_doc)
    if not report["valid"]:
        errs = report["errors"]
        summary_msg = " ".join(e["detail"] for e in errs[:3])
        if len(errs) > 3:
            summary_msg += f" (+{len(errs) - 3} more)"
        raise CustomEventValidationError(summary_msg, errs, code=errs[0]["code"])

    # Mirror validated constraints.separate_pairs symmetrically onto avoidGuestIds for UI visibility
    for pair in constraints_doc.get("separate_pairs") or []:
        if isinstance(pair, (list, tuple)) and len(pair) == 2:
            a, b = str(pair[0]), str(pair[1])
            if a in guest_by_id and b in guest_by_id:
                if b not in guest_by_id[a]["avoidGuestIds"]:
                    guest_by_id[a]["avoidGuestIds"].append(b)
                if a not in guest_by_id[b]["avoidGuestIds"]:
                    guest_by_id[b]["avoidGuestIds"].append(a)

    return event_doc, report
