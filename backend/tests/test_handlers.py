from __future__ import annotations

import asyncio
import json
from pathlib import Path
import sys
import httpx
import pytest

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
    validate_handler,
)
from lambda_router import handler as router_handler
from local_server import app
from repositories import InMemoryRepo, get_repository, set_repository


def _small_event(event_id: str = "test-wedding") -> dict:
    return {
        "eventId": event_id,
        "name": "Test Winter Reception",
        "date": "2026-12-20",
        "latestPlanId": None,
        "venue": {"width": 1200, "height": 800, "stage": {}, "heaters": [], "doors": []},
        "tables": [
            {
                "tableId": "T01",
                "label": "Table 1",
                "capacity": 6,
                "x": 100,
                "y": 100,
                "zone": "warm",
                "warmthScore": 10,
                "draughtRisk": False,
                "wheelchairAccessible": True,
                "maxWheelchairs": 2,
            },
            {
                "tableId": "T02",
                "label": "Table 2",
                "capacity": 6,
                "x": 300,
                "y": 100,
                "zone": "neutral",
                "warmthScore": 6,
                "draughtRisk": False,
                "wheelchairAccessible": True,
                "maxWheelchairs": 2,
            },
        ],
        "guests": [
            {
                "guestId": "G1",
                "name": "Dadi Kamala",
                "familyId": "FAM-1",
                "side": "groom",
                "role": "grandparent",
                "rsvpStatus": "confirmed",
                "wheelchair": True,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 2,
                "avoidGuestIds": [],
                "pinnedTableId": None,
                "tags": [],
            },
            {
                "guestId": "G2",
                "name": "Dada Harish",
                "familyId": "FAM-1",
                "side": "groom",
                "role": "grandparent",
                "rsvpStatus": "confirmed",
                "wheelchair": False,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 1,
                "avoidGuestIds": [],
                "pinnedTableId": None,
                "tags": [],
            },
            {
                "guestId": "G3",
                "name": "Chacha Ramesh",
                "familyId": "FAM-2",
                "side": "groom",
                "role": "elder",
                "rsvpStatus": "confirmed",
                "wheelchair": False,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 1,
                "avoidGuestIds": ["G4"],
                "pinnedTableId": None,
                "tags": [],
            },
            {
                "guestId": "G4",
                "name": "Mama Suresh",
                "familyId": "FAM-3",
                "side": "bride",
                "role": "elder",
                "rsvpStatus": "confirmed",
                "wheelchair": False,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 1,
                "avoidGuestIds": ["G3"],
                "pinnedTableId": None,
                "tags": [],
            },
        ],
    }


@pytest.fixture(autouse=True)
def reset_repo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    state_file = tmp_path / "state.json"
    repo = InMemoryRepo(state_file_path=state_file, auto_seed=False)
    repo.save_event(_small_event())
    set_repository(repo)
    yield repo
    set_repository(None)


def _assert_cors(resp: dict) -> None:
    headers = resp["headers"]
    assert headers["Access-Control-Allow-Origin"] == "*"
    assert "GET" in headers["Access-Control-Allow-Methods"]
    assert "POST" in headers["Access-Control-Allow-Methods"]
    assert headers["Content-Type"] == "application/json"


def test_default_repo_never_imports_boto3(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    set_repository(None)
    repo = get_repository()
    assert isinstance(repo, InMemoryRepo)
    assert repo.backend_name == "local_json"
    assert "boto3" not in sys.modules


def test_validate_handler_ok_and_strict_error() -> None:
    res = validate_handler({"httpMethod": "POST", "pathParameters": {"eventId": "test-wedding"}})
    _assert_cors(res)
    assert res["statusCode"] == 200
    body = json.loads(res["body"])
    assert body["valid"] is True
    assert body["summary"]["activeGuests"] == 4

    bad_event = _small_event("bad")
    bad_event["tables"] = [{"tableId": "T1", "capacity": 2, "wheelchairAccessible": False}]
    bad_res = validate_handler({"httpMethod": "POST", "body": json.dumps({**bad_event, "strict": True})})
    _assert_cors(bad_res)
    assert bad_res["statusCode"] == 422
    bad_body = json.loads(bad_res["body"])
    assert bad_body["valid"] is False
    assert any(e["code"] == "CAPACITY_EXCEEDED" for e in bad_body["errors"])


def test_solve_get_plan_score_and_publish_handlers() -> None:
    # 1. Solve
    solve_res = solve_handler(
        {"httpMethod": "POST", "pathParameters": {"eventId": "test-wedding"}, "body": "{}"}
    )
    _assert_cors(solve_res)
    assert solve_res["statusCode"] == 200
    plan = json.loads(solve_res["body"])
    assert plan["planId"] == "plan-001"
    assert plan["solverStatus"] in ("OPTIMAL", "FEASIBLE")
    assert plan["metrics"]["hardViolations"] == 0
    assert len(plan["assignments"]) == 4

    # Check G3 and G4 separated
    assign_map = {a["guestId"]: a["tableId"] for a in plan["assignments"]}
    assert assign_map["G3"] != assign_map["G4"]

    # 2. Get plan
    get_res = get_plan_handler(
        {
            "httpMethod": "GET",
            "pathParameters": {"eventId": "test-wedding", "planId": "plan-001"},
        }
    )
    _assert_cors(get_res)
    assert get_res["statusCode"] == 200
    assert json.loads(get_res["body"])["planId"] == "plan-001"

    missing_res = get_plan_handler(
        {
            "httpMethod": "GET",
            "pathParameters": {"eventId": "test-wedding", "planId": "plan-999"},
        }
    )
    assert missing_res["statusCode"] == 404

    # 3. Score
    score_res = score_handler(
        {"httpMethod": "GET", "pathParameters": {"eventId": "test-wedding"}}
    )
    _assert_cors(score_res)
    assert score_res["statusCode"] == 200
    scored = json.loads(score_res["body"])
    assert scored["valid"] is True
    assert scored["hardViolations"] == 0

    # 4. Publish
    pub_res = publish_handler(
        {
            "httpMethod": "POST",
            "pathParameters": {"eventId": "test-wedding", "planId": "plan-001"},
        }
    )
    _assert_cors(pub_res)
    assert pub_res["statusCode"] == 200
    pub_body = json.loads(pub_res["body"])
    assert pub_body["status"] == "published"
    assert pub_body["planId"] == "plan-001"

    # Fetching 'published' plan works
    pub_get = get_plan_handler(
        {
            "httpMethod": "GET",
            "pathParameters": {"eventId": "test-wedding", "planId": "published"},
        }
    )
    assert pub_get["statusCode"] == 200
    assert json.loads(pub_get["body"])["published"] is True


def test_rsvp_handler_adds_family_and_returns_minimal_diff() -> None:
    solve_handler({"httpMethod": "POST", "pathParameters": {"eventId": "test-wedding"}, "body": "{}"})

    rsvp_body = {
        "stabilityPenaltyPerMove": 500,
        "addGuests": [
            {
                "guestId": "G5",
                "name": "Bua Sunita",
                "familyId": "FAM-LATE",
                "side": "groom",
                "role": "elder",
                "rsvpStatus": "late_add",
                "wheelchair": True,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 2,
                "avoidGuestIds": [],
                "pinnedTableId": None,
                "tags": ["late-rsvp"],
            },
            {
                "guestId": "G6",
                "name": "Fufaji Rajeev",
                "familyId": "FAM-LATE",
                "side": "groom",
                "role": "elder",
                "rsvpStatus": "late_add",
                "wheelchair": False,
                "noDraught": True,
                "warmthPreference": 2,
                "seatUnits": 1,
                "avoidGuestIds": [],
                "pinnedTableId": None,
                "tags": ["late-rsvp"],
            },
        ],
        "cancelGuestIds": [],
    }
    res = rsvp_handler(
        {
            "httpMethod": "POST",
            "pathParameters": {"eventId": "test-wedding"},
            "body": json.dumps(rsvp_body),
        }
    )
    _assert_cors(res)
    assert res["statusCode"] == 200
    payload = json.loads(res["body"])
    assert payload["previousPlanId"] == "plan-001"
    assert payload["newPlan"]["planId"] == "plan-002"
    assert payload["diff"]["summary"]["addedCount"] == 2
    assert payload["newScore"]["total_active_guests"] == 6
    assert payload["newScore"]["hard_constraints_satisfied"] is True


def test_lambda_router_http_api_v2_and_fastapi_local_server() -> None:
    # HTTP API v2 event through lambda_router
    v2_event = {
        "rawPath": "/health",
        "requestContext": {"http": {"method": "GET"}},
    }
    r = router_handler(v2_event, None)
    assert r["statusCode"] == 200
    assert json.loads(r["body"])["storage"] == "local_json"

    # OPTIONS preflight through handler
    opt = health_handler({"httpMethod": "OPTIONS"})
    assert opt["statusCode"] == 200
    _assert_cors(opt)

    # FastAPI local dev server ASGI parity (AsyncClient + ASGITransport)
    async def _exercise_fastapi() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            assert (await client.get("/health")).status_code == 200
            assert (await client.get("/api/events/test-wedding")).status_code == 200
            val = await client.post("/api/events/test-wedding/validate", json={})
            assert val.json()["valid"] is True
            solve_resp = await client.post("/api/events/test-wedding/solve", json={})
            assert solve_resp.status_code == 200
            assert (await client.get("/api/events/test-wedding/score")).status_code == 200
            pin_resp = await client.patch(
                "/api/events/test-wedding/guests/G1/pin", json={"pinnedTableId": "T02"}
            )
            assert pin_resp.status_code == 200
            rsvp_status_resp = await client.patch(
                "/api/events/test-wedding/guests/G2/rsvp", json={"rsvpStatus": "cancelled"}
            )
            assert rsvp_status_resp.status_code == 200
            assert rsvp_status_resp.json()["rsvpStatus"] == "cancelled"
            pub_resp = await client.post(
                "/api/events/test-wedding/publish", json={"planId": "plan-001"}
            )
            assert pub_resp.status_code == 200

    asyncio.run(_exercise_fastapi())


def test_seeded_400_guest_seed_and_reset_via_in_memory_repo() -> None:
    set_repository(None)
    repo = get_repository()
    ev_res = get_event_handler({"httpMethod": "GET", "pathParameters": {"eventId": "shaadi-2026-winter"}})
    assert ev_res["statusCode"] == 200
    ev = json.loads(ev_res["body"])
    assert len(ev["guests"]) == 400

    pin_res = pin_guest_handler(
        {
            "httpMethod": "PATCH",
            "pathParameters": {"eventId": "shaadi-2026-winter", "guestId": "G001"},
            "body": json.dumps({"pinnedTableId": "T05"}),
        }
    )
    assert pin_res["statusCode"] == 200

    reset_res = reset_event_handler(
        {"httpMethod": "POST", "pathParameters": {"eventId": "shaadi-2026-winter"}}
    )
    assert reset_res["statusCode"] == 200
    assert json.loads(reset_res["body"])["guestCount"] == 400
    assert repo.get_event("shaadi-2026-winter")["guests"][0]["pinnedTableId"] is None


def test_lambda_router_bearer_auth_protects_mutations(monkeypatch: pytest.MonkeyPatch) -> None:
    set_repository(InMemoryRepo(seed_event_path=None, seed_plan_path=None))
    repo = get_repository()
    repo.save_event(_small_event("auth-test"))

    monkeypatch.setenv("API_AUTH_TOKEN", "test-secret-token")

    # GET remains accessible without token
    health_res = router_handler({"rawPath": "/health", "requestContext": {"http": {"method": "GET"}}})
    assert health_res["statusCode"] == 200

    # POST without token -> 401
    unauth_res = router_handler(
        {
            "rawPath": "/api/events/auth-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert unauth_res["statusCode"] == 401

    # POST with wrong token -> 401
    wrong_res = router_handler(
        {
            "rawPath": "/api/events/auth-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "headers": {"authorization": "Bearer wrong-token"},
            "body": "{}",
        }
    )
    assert wrong_res["statusCode"] == 401

    # POST with valid Bearer token -> 200
    ok_res = router_handler(
        {
            "rawPath": "/api/events/auth-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "headers": {"authorization": "Bearer test-secret-token"},
            "body": "{}",
        }
    )
    assert ok_res["statusCode"] == 200

    # Fail-closed when STORAGE_BACKEND=dynamodb and API_AUTH_TOKEN is empty
    monkeypatch.setenv("STORAGE_BACKEND", "dynamodb")
    monkeypatch.delenv("API_AUTH_TOKEN", raising=False)
    fail_closed_res = router_handler(
        {
            "rawPath": "/api/events/auth-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert fail_closed_res["statusCode"] == 401
