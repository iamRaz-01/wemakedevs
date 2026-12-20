from __future__ import annotations

from typing import Any

from repositories import get_repository
from shared.adapter import (
    CustomEventValidationError,
    DEFAULT_EVENT_ID,
    prepare_and_validate_custom_event,
)
from shared.http import (
    PayloadTooLargeError,
    get_http_method,
    get_path_param,
    json_response,
    parse_body,
)


def health_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: report health and active repository implementation."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})
    repo = get_repository()
    return json_response(
        200,
        {
            "status": "ok",
            "storage": repo.backend_name,
            "solver": "ortools_cpsat",
            "version": "0.1.0",
        },
    )


def create_event_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: validate, assign random ID, and store a 24h custom wedding event."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})

    try:
        body = parse_body(event)
    except PayloadTooLargeError as exc:
        return json_response(400, {"error": "PAYLOAD_TOO_LARGE", "message": str(exc)})
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    try:
        event_doc, report = prepare_and_validate_custom_event(body)
    except CustomEventValidationError as exc:
        return json_response(
            400,
            {
                "error": exc.code,
                "message": exc.message,
                "errors": exc.errors,
                "conflicts": exc.errors,
            },
        )

    repo = get_repository()
    stored = repo.save_event(event_doc)
    return json_response(
        201,
        {
            "eventId": stored["eventId"],
            "expiresAt": stored.get("expiresAt"),
            "warnings": report.get("warnings", []),
            "summary": report.get("summary", {}),
            "event": stored,
        },
    )


def get_event_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: fetch event metadata, venue layout, tables, and guests."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})
    repo = get_repository()
    event_id = get_path_param(event, "eventId") or DEFAULT_EVENT_ID
    event_data = repo.get_event(event_id)
    if event_data is None:
        return json_response(
            404,
            {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' does not exist."},
        )
    return json_response(200, event_data)


def pin_guest_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: pin or unpin a guest to a specific table."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})
    try:
        body = parse_body(event)
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    repo = get_repository()
    event_id = get_path_param(event, "eventId") or DEFAULT_EVENT_ID
    guest_id = get_path_param(event, "guestId")
    if not guest_id:
        return json_response(400, {"error": "MISSING_GUEST_ID", "message": "guestId is required."})

    pinned_table_id = body.get("pinnedTableId")
    updated = repo.update_guest_pin(event_id, guest_id, pinned_table_id)
    if updated is None:
        return json_response(
            404,
            {
                "error": "NOT_FOUND",
                "message": f"Guest '{guest_id}' not found in event '{event_id}'.",
            },
        )
    return json_response(
        200,
        {
            "eventId": event_id,
            "guestId": guest_id,
            "pinnedTableId": updated.get("pinnedTableId"),
        },
    )


def update_guest_rsvp_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: update a single guest's rsvpStatus in the repository."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})
    try:
        body = parse_body(event)
    except ValueError as exc:
        return json_response(400, {"error": "INVALID_JSON", "message": str(exc)})

    repo = get_repository()
    event_id = get_path_param(event, "eventId") or DEFAULT_EVENT_ID
    guest_id = get_path_param(event, "guestId")
    rsvp_status = body.get("rsvpStatus")
    if not guest_id or rsvp_status not in ("confirmed", "late_add", "cancelled"):
        return json_response(
            400,
            {
                "error": "INVALID_RSVP_STATUS",
                "message": "guestId and rsvpStatus ('confirmed'|'late_add'|'cancelled') are required.",
            },
        )

    event_data = repo.get_event(event_id)
    if event_data is None:
        return json_response(
            404,
            {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' does not exist."},
        )

    updated_guest = None
    for g in event_data.get("guests", []):
        if g.get("guestId") == guest_id:
            g["rsvpStatus"] = rsvp_status
            updated_guest = g
            break

    if updated_guest is None:
        return json_response(
            404,
            {"error": "NOT_FOUND", "message": f"Guest '{guest_id}' not found in event '{event_id}'."},
        )

    repo.save_event(event_data)
    return json_response(
        200,
        {
            "eventId": event_id,
            "guestId": guest_id,
            "rsvpStatus": rsvp_status,
        },
    )


def reset_event_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Lambda handler: restore demo event back to its baseline 400-guest seed."""
    if get_http_method(event) == "OPTIONS":
        return json_response(200, {"ok": True})
    repo = get_repository()
    event_id = get_path_param(event, "eventId") or DEFAULT_EVENT_ID
    restored = repo.reset_event(event_id)
    if restored is None:
        return json_response(
            404,
            {"error": "EVENT_NOT_FOUND", "message": f"Event '{event_id}' cannot be reset."},
        )
    return json_response(
        200,
        {
            "eventId": event_id,
            "status": "reset",
            "guestCount": len(restored.get("guests", [])),
        },
    )
