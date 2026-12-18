from __future__ import annotations

from typing import Any

from repositories import get_repository
from shared.adapter import DEFAULT_EVENT_ID
from shared.http import get_http_method, get_path_param, json_response, parse_body


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: publish a seating plan as the active plan for an event."""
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

    plan_id = (
        get_path_param(event, "planId")
        or body.get("planId")
        or event_data.get("latestPlanId")
    )
    if not plan_id:
        return json_response(
            404,
            {"error": "PLAN_NOT_FOUND", "message": f"No plan available to publish for '{event_id}'."},
        )

    published = repo.publish_plan(event_id, plan_id)
    if published is None:
        return json_response(
            404,
            {
                "error": "PLAN_NOT_FOUND",
                "message": f"Plan '{plan_id}' not found for event '{event_id}'.",
            },
        )

    return json_response(
        200,
        {
            "eventId": event_id,
            "planId": plan_id,
            "status": "published",
            "publishedAt": published.get("publishedAt"),
            "plan": published,
        },
    )
