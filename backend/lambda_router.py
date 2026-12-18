from __future__ import annotations

import re
from typing import Any, Callable

from handlers import (
    get_event_handler,
    get_plan_handler,
    health_handler,
    pin_guest_handler,
    publish_handler,
    reset_event_handler,
    rsvp_handler,
    score_handler,
    solve_handler,
    update_guest_rsvp_handler,
    validate_handler,
)
from shared.http import get_http_method, get_path, json_response


RouteHandler = Callable[[dict[str, Any], Any], dict[str, Any]]

_ROUTES: list[tuple[str, re.Pattern[str], RouteHandler]] = [
    ("GET", re.compile(r"^/health/?$"), health_handler),
    ("POST", re.compile(r"^/api/validate/?$"), validate_handler),
    ("GET", re.compile(r"^/api/events/(?P<eventId>[^/]+)/?$"), get_event_handler),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/validate/?$"), validate_handler),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/solve/?$"), solve_handler),
    ("GET", re.compile(r"^/api/events/(?P<eventId>[^/]+)/score/?$"), score_handler),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/score/?$"), score_handler),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/publish/?$"), publish_handler),
    (
        "POST",
        re.compile(r"^/api/events/(?P<eventId>[^/]+)/plans/(?P<planId>[^/]+)/publish/?$"),
        publish_handler,
    ),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/rsvp(?:/late)?/?$"), rsvp_handler),
    ("GET", re.compile(r"^/api/events/(?P<eventId>[^/]+)/plans/(?P<planId>[^/]+)/?$"), get_plan_handler),
    (
        "PATCH",
        re.compile(r"^/api/events/(?P<eventId>[^/]+)/guests/(?P<guestId>[^/]+)/pin/?$"),
        pin_guest_handler,
    ),
    (
        "PATCH",
        re.compile(r"^/api/events/(?P<eventId>[^/]+)/guests/(?P<guestId>[^/]+)/rsvp/?$"),
        update_guest_rsvp_handler,
    ),
    ("POST", re.compile(r"^/api/events/(?P<eventId>[^/]+)/reset/?$"), reset_event_handler),
]


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """AWS Lambda container entrypoint dispatching API Gateway proxy events to handlers."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return json_response(200, {"ok": True})

    path = get_path(event)
    for route_method, pattern, route_fn in _ROUTES:
        if method != route_method:
            continue
        match = pattern.match(path)
        if match:
            enriched = dict(event)
            merged_params = dict(event.get("pathParameters") or {})
            merged_params.update(match.groupdict())
            enriched["pathParameters"] = merged_params
            return route_fn(enriched, context)

    return json_response(
        404,
        {"error": "ROUTE_NOT_FOUND", "message": f"No route matches {method} {path}."},
    )
