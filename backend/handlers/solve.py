from __future__ import annotations

from typing import Any

from repositories import get_repository
from shaadi_solver import solve_seating
from shared.adapter import (
    DEFAULT_EVENT_ID,
    event_to_solve_request,
    solve_result_to_api_plan,
    validate_event_data,
)
from shared.http import (
    PayloadTooLargeError,
    get_http_method,
    get_path_param,
    json_response,
    parse_body,
)


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: run CP-SAT solver for an event and persist the new plan."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})

    try:
        body = parse_body(event)
    except PayloadTooLargeError as exc:
        return json_response(400, {"error": "PAYLOAD_TOO_LARGE", "message": str(exc)})
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    repo = get_repository()
    inline_event = "tables" in body and "guests" in body
    if inline_event:
        event_data = body
        event_id = event_data.get("eventId") or DEFAULT_EVENT_ID
        event_data["eventId"] = event_id
    else:
        event_id = get_path_param(event, "eventId") or body.get("eventId") or DEFAULT_EVENT_ID
        event_data = repo.get_event(event_id)
        if event_data is None:
            return json_response(
                404,
                {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' does not exist."},
            )

    report = validate_event_data(event_data)
    if not report["valid"]:
        conflicts = report["errors"]
        summary = "; ".join(c["detail"] for c in conflicts[:3])
        return json_response(
            422,
            {
                "error": "INFEASIBLE_PLAN",
                "message": f"Cannot solve seating: {summary}",
                "conflicts": conflicts,
            },
        )

    try:
        solve_req = event_to_solve_request(event_data, body=body)
        result = solve_seating(solve_req)
    except (KeyError, TypeError, ValueError) as exc:
        return json_response(
            400,
            {"error": "INVALID_SOLVE_REQUEST", "message": f"Invalid solve request: {exc}"},
        )
    if result.status not in ("OPTIMAL", "FEASIBLE"):
        conflicts = [
            {"code": "CONSTRAINT_CONFLICT", "detail": reason}
            for reason in result.conflict_reasons
        ]
        for w in report.get("warnings", []):
            conflicts.append({"code": w["code"], "detail": w["detail"]})
        plain_msg = (
            "No valid seating plan could be found satisfying all hard constraints "
            "(capacities, wheelchair tables, pins, and separation pairs)."
        )
        if conflicts:
            plain_msg += " Likely conflicts: " + "; ".join(c["detail"] for c in conflicts[:3])
        return json_response(
            422,
            {
                "error": "INFEASIBLE_PLAN",
                "message": plain_msg,
                "conflicts": conflicts,
            },
        )

    plan_id = repo.next_plan_id(event_id) if not inline_event else body.get("planId", "plan-inline")
    plan_json = solve_result_to_api_plan(event_data, result, plan_id)
    if not inline_event:
        repo.save_plan(event_id, plan_json)

    return json_response(200, plan_json)
