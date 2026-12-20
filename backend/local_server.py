from __future__ import annotations

from typing import Any, Callable
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from shared.http import PayloadTooLargeError, check_body_size, json_response

from handlers import (
    create_event_handler,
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

app = FastAPI(title="Bandhan · Shaadi Seating Solver Local API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _dispatch_to_lambda(
    request: Request,
    lambda_handler: Callable[[dict[str, Any], Any], dict[str, Any]],
    path_params: dict[str, str] | None = None,
) -> Response:
    """Adapt a FastAPI Request into an API Gateway proxy event and invoke a Lambda handler."""
    raw_bytes = await request.body() if request.method != "GET" else b""
    event = {
        "httpMethod": request.method,
        "path": request.url.path,
        "rawPath": request.url.path,
        "pathParameters": path_params or {},
        "queryStringParameters": dict(request.query_params),
        "headers": dict(request.headers),
        "body": raw_bytes if raw_bytes else None,
        "isBase64Encoded": False,
    }
    try:
        check_body_size(event)
        res = lambda_handler(event, None)
    except PayloadTooLargeError as exc:
        res = json_response(400, {"error": "PAYLOAD_TOO_LARGE", "message": str(exc)})
    except ValueError as exc:
        res = json_response(400, {"error": "BAD_REQUEST", "message": str(exc)})
    return Response(
        content=res.get("body", "{}"),
        status_code=int(res.get("statusCode", 200)),
        headers=res.get("headers", {}),
        media_type="application/json",
    )


@app.get("/health")
async def health(request: Request) -> Response:
    return await _dispatch_to_lambda(request, health_handler)


@app.post("/api/validate")
async def validate_inline(request: Request) -> Response:
    return await _dispatch_to_lambda(request, validate_handler)


@app.post("/api/events")
async def create_event(request: Request) -> Response:
    return await _dispatch_to_lambda(request, create_event_handler)


@app.get("/api/events/{event_id}")
async def get_event(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, get_event_handler, {"eventId": event_id})


@app.post("/api/events/{event_id}/validate")
async def validate_event(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, validate_handler, {"eventId": event_id})


@app.post("/api/events/{event_id}/solve")
async def solve_event(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, solve_handler, {"eventId": event_id})


@app.get("/api/events/{event_id}/score")
@app.post("/api/events/{event_id}/score")
async def score_event(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, score_handler, {"eventId": event_id})


@app.post("/api/events/{event_id}/publish")
async def publish_latest(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, publish_handler, {"eventId": event_id})


@app.post("/api/events/{event_id}/plans/{plan_id}/publish")
async def publish_specific(event_id: str, plan_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(
        request, publish_handler, {"eventId": event_id, "planId": plan_id}
    )


@app.post("/api/events/{event_id}/rsvp")
@app.post("/api/events/{event_id}/rsvp/late")
async def rsvp_change(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, rsvp_handler, {"eventId": event_id})


@app.get("/api/events/{event_id}/plans/{plan_id}")
async def get_plan(event_id: str, plan_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(
        request, get_plan_handler, {"eventId": event_id, "planId": plan_id}
    )


@app.patch("/api/events/{event_id}/guests/{guest_id}/pin")
async def pin_guest(event_id: str, guest_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(
        request, pin_guest_handler, {"eventId": event_id, "guestId": guest_id}
    )


@app.patch("/api/events/{event_id}/guests/{guest_id}/rsvp")
async def update_guest_rsvp(event_id: str, guest_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(
        request, update_guest_rsvp_handler, {"eventId": event_id, "guestId": guest_id}
    )


@app.post("/api/events/{event_id}/reset")
async def reset_event(event_id: str, request: Request) -> Response:
    return await _dispatch_to_lambda(request, reset_event_handler, {"eventId": event_id})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("local_server:app", host="0.0.0.0", port=8000, reload=True)
