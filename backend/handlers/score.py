from __future__ import annotations

from typing import Any

from repositories import get_repository
from shared.adapter import DEFAULT_EVENT_ID, score_api_plan
from shared.http import (
    get_http_method,
    get_path_param,
    get_query_param,
    json_response,
    parse_body,
)


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: score a stored or supplied seating plan against event rules."""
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

    if "assignments" in body:
        plan_data = body
    elif isinstance(body.get("plan"), dict):
        plan_data = body["plan"]
    else:
        plan_id = (
            get_path_param(event, "planId")
            or get_query_param(event, "planId")
            or body.get("planId")
            or event_data.get("latestPlanId")
            or "latest"
        )
        plan_data = repo.get_plan(event_id, plan_id)
        if plan_data is None:
            return json_response(
                404,
                {
                    "error": "PLAN_NOT_FOUND",
                    "message": f"Plan '{plan_id}' not found for event '{event_id}'.",
                },
            )

    scored = score_api_plan(event_data, plan_data)
    return json_response(200, scored)
