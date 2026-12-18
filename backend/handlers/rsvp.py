from __future__ import annotations

from typing import Any

from repositories import get_repository
from shaadi_solver import resolve_with_changes
from shared.adapter import (
    DEFAULT_EVENT_ID,
    apply_rsvp_and_build_snapshot,
    resolve_result_to_rsvp_response,
)
from shared.http import get_http_method, get_path_param, json_response, parse_body


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: apply late RSVPs, dropouts, or new constraints and re-solve minimally."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})

    try:
        body = parse_body(event)
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    repo = get_repository()
    event_id = get_path_param(event, "eventId") or body.get("eventId") or DEFAULT_EVENT_ID
    event_data = repo.get_event(event_id)
    if event_data is None:
        return json_response(
            404,
            {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' does not exist."},
        )

    base_plan_id = body.get("basePlanId") or event_data.get("latestPlanId") or "latest"
    base_plan = repo.get_plan(event_id, base_plan_id)
    if base_plan is None:
        return json_response(
            404,
            {
                "error": "PLAN_NOT_FOUND",
                "message": f"Base plan '{base_plan_id}' not found for event '{event_id}'.",
            },
        )

    updated_event, snapshot, changes = apply_rsvp_and_build_snapshot(event_data, base_plan, body)
    resolved = resolve_with_changes(snapshot, changes)

    if resolved.status not in ("OPTIMAL", "FEASIBLE"):
        return json_response(
            422,
            {
                "error": "INFEASIBLE_PLAN",
                "message": "Late RSVP or constraint changes cannot be satisfied without violating hard constraints.",
                "conflicts": [
                    {"code": "CONSTRAINT_CONFLICT", "detail": r}
                    for r in resolved.conflict_reasons
                ],
            },
        )

    new_plan_id = repo.next_plan_id(event_id)
    prev_plan_id = str(base_plan.get("planId") or base_plan_id)
    response_payload = resolve_result_to_rsvp_response(
        updated_event, prev_plan_id, new_plan_id, resolved
    )

    updated_event["latestPlanId"] = new_plan_id
    repo.save_event(updated_event)
    repo.save_plan(event_id, response_payload["newPlan"])

    return json_response(200, response_payload)
