from __future__ import annotations

import json
from typing import Any


CORS_HEADERS: dict[str, str] = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Requested-With",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
}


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


def parse_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse JSON body from API Gateway proxy event, returning {} for empty bodies."""
    raw = event.get("body")
    if raw is None or raw == "":
        return {}
    if isinstance(raw, dict):
        return raw
    if event.get("isBase64Encoded"):
        import base64

        raw = base64.b64decode(raw).decode("utf-8")
    parsed = json.loads(raw)
    if parsed is None:
        return {}
    if not isinstance(parsed, dict):
        raise ValueError("Request body must be a JSON object.")
    return parsed
