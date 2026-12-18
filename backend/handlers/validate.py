from __future__ import annotations

from typing import Any

from repositories import get_repository
from shared.adapter import DEFAULT_EVENT_ID, validate_event_data
from shared.http import get_http_method, get_path_param, json_response, parse_body


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: validate an event payload or stored event constraints."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})

    try:
        body = parse_body(event)
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    if "tables" in body and "guests" in body:
        event_data = body
    else:
        event_id = get_path_param(event, "eventId") or body.get("eventId") or DEFAULT_EVENT_ID
        repo = get_repository()
        event_data = repo.get_event(event_id)
        if event_data is None:
            return json_response(
                404,
                {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' does not exist."},
            )

    report = validate_event_data(event_data)
    strict = bool(body.get("strict", False))
    status = 200 if (report["valid"] or not strict) else 422
    return json_response(status, report)
