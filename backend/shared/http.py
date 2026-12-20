from __future__ import annotations

import json
from typing import Any


MAX_BODY_BYTES = 256 * 1024

CORS_HEADERS: dict[str, str] = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,X-Requested-With",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}


class PayloadTooLargeError(ValueError):
    """Raised when a request body exceeds the 256 KB cap."""


def json_response(status_code: int, payload: Any) -> dict[str, Any]:
    """Return a standard AWS API Gateway Lambda proxy response with CORS headers."""
    return {
        "statusCode": status_code,
        "headers": dict(CORS_HEADERS),
        "body": json.dumps(payload),
    }


def get_http_method(event: dict[str, Any]) -> str:
    """Extract uppercase HTTP method from API Gateway REST v1 or HTTP API v2 event."""
    if "httpMethod" in event and event["httpMethod"]:
        return str(event["httpMethod"]).upper()
    rc = event.get("requestContext") or {}
    http_info = rc.get("http") or {}
    if "method" in http_info and http_info["method"]:
        return str(http_info["method"]).upper()
    return "GET"


def get_path(event: dict[str, Any]) -> str:
    """Extract request path from API Gateway REST v1 or HTTP API v2 event."""
    return str(event.get("rawPath") or event.get("path") or "/")


def get_path_param(
    event: dict[str, Any], name: str, default: str | None = None
) -> str | None:
    """Extract path parameter from event.pathParameters."""
    params = event.get("pathParameters") or {}
    val = params.get(name)
    return str(val) if val is not None else default


def get_query_param(
    event: dict[str, Any], name: str, default: str | None = None
) -> str | None:
    """Extract query string parameter from event.queryStringParameters."""
    params = event.get("queryStringParameters") or {}
    val = params.get(name)
    return str(val) if val is not None else default


def check_body_size(event: dict[str, Any]) -> None:
    """Reject request bodies larger than MAX_BODY_BYTES (256 KB)."""
    raw = event.get("body")
    if raw is None or raw == "":
        return
    if isinstance(raw, dict):
        if len(json.dumps(raw).encode("utf-8")) > MAX_BODY_BYTES:
            raise PayloadTooLargeError(
                f"Request body exceeds maximum size of 256 KB ({MAX_BODY_BYTES} bytes)."
            )
        return
    if isinstance(raw, (bytes, bytearray)):
        if len(raw) > MAX_BODY_BYTES:
            raise PayloadTooLargeError(
                f"Request body exceeds maximum size of 256 KB ({MAX_BODY_BYTES} bytes)."
            )
        return
    raw_bytes = str(raw).encode("utf-8")
    if len(raw_bytes) > MAX_BODY_BYTES:
        raise PayloadTooLargeError(
            f"Request body exceeds maximum size of 256 KB ({MAX_BODY_BYTES} bytes)."
        )


def parse_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse JSON body from API Gateway proxy event, returning {} for empty bodies."""
    check_body_size(event)
    raw = event.get("body")
    if raw is None or raw == "":
        return {}
    if isinstance(raw, dict):
        return raw
    if event.get("isBase64Encoded"):
        import base64

        try:
            decoded = base64.b64decode(raw, validate=True)
        except Exception as exc:
            raise ValueError("Invalid base64 request body.") from exc
        if len(decoded) > MAX_BODY_BYTES:
            raise PayloadTooLargeError(
                f"Request body exceeds maximum size of 256 KB ({MAX_BODY_BYTES} bytes)."
            )
        try:
            raw = decoded.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Request body must be valid UTF-8 JSON.") from exc
    elif isinstance(raw, (bytes, bytearray)):
        try:
            raw = raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Request body must be valid UTF-8 JSON.") from exc
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError(
            f"Invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}."
        ) from exc
    if parsed is None:
        return {}
    if not isinstance(parsed, dict):
        raise ValueError("Request body must be a JSON object.")
    return parsed
