from __future__ import annotations

from typing import Any

from repositories import get_repository
from shared.adapter import DEFAULT_EVENT_ID
from shared.http import get_http_method, get_path_param, get_query_param, json_response


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: retrieve a stored seating plan by planId."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})

    repo = get_repository()
    event_id = get_path_param(event, "eventId") or DEFAULT_EVENT_ID
    plan_id = (
        get_path_param(event, "planId")
        or get_query_param(event, "planId")
        or "latest"
    )

    plan = repo.get_plan(event_id, plan_id)
    if plan is None:
        return json_response(
            404,
            {
                "error": "PLAN_NOT_FOUND",
                "message": f"Plan '{plan_id}' not found for event '{event_id}'.",
            },
        )
    return json_response(200, plan)
