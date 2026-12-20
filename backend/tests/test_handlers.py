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


def test_open_demo_solve_late_rsvp_and_reset_without_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    """Solve, late RSVP, and reset succeed with no auth header even when STORAGE_BACKEND=dynamodb."""
    mem = InMemoryRepo(seed_event_path=None, seed_plan_path=None)
    mem.save_event(_small_event("open-demo"))
    set_repository(mem)

    # Ensure dynamodb mode does not fail closed at the router when no token is configured
    monkeypatch.setenv("STORAGE_BACKEND", "dynamodb")
    monkeypatch.setattr("handlers.solve.get_repository", lambda: mem)
    monkeypatch.setattr("handlers.rsvp.get_repository", lambda: mem)

    solve_res = router_handler(
        {
            "rawPath": "/api/events/open-demo/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert solve_res["statusCode"] == 200
    _assert_cors(solve_res)
    assert json.loads(solve_res["body"])["solverStatus"] in ("OPTIMAL", "FEASIBLE")

    rsvp_res = router_handler(
        {
            "rawPath": "/api/events/open-demo/rsvp/late",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "addGuests": [
                        {
                            "guestId": "G_LATE_1",
                            "name": "Late Auntie",
                            "familyId": "FAM-LATE",
                            "side": "groom",
                            "role": "adult",
                            "rsvpStatus": "late_add",
                            "wheelchair": False,
                            "noDraught": False,
                            "warmthPreference": 1,
                            "seatUnits": 1,
                            "avoidGuestIds": [],
                            "pinnedTableId": None,
                            "tags": ["late-rsvp"],
                        }
                    ],
                    "cancelGuestIds": [],
                }
            ),
        }
    )
    assert rsvp_res["statusCode"] == 200
    assert json.loads(rsvp_res["body"])["diff"]["summary"]["addedCount"] == 1

    # Seed default 400-guest InMemoryRepo for reset test (still without any auth header)
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    set_repository(None)
    reset_res = router_handler(
        {
            "rawPath": "/api/events/shaadi-2026-winter/reset",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert reset_res["statusCode"] == 200
    assert json.loads(reset_res["body"])["guestCount"] == 400


def test_input_validation_rejects_oversized_body_and_30_guest_late_rsvp() -> None:
    """Reject >256 KB bodies and >25-guest /rsvp/late batches with clear 400 JSON errors."""
    mem = InMemoryRepo(seed_event_path=None, seed_plan_path=None)
    mem.save_event(_small_event("cap-test"))
    set_repository(mem)

    solve_ok = router_handler(
        {
            "rawPath": "/api/events/cap-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert solve_ok["statusCode"] == 200

    # 1. Oversized body (> 256 KB) -> 400
    oversized_body = json.dumps({"padding": "x" * (256 * 1024 + 128)})
    oversized_res = router_handler(
        {
            "rawPath": "/api/events/cap-test/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": oversized_body,
        }
    )
    assert oversized_res["statusCode"] == 400
    oversized_payload = json.loads(oversized_res["body"])
    assert oversized_payload["error"] == "PAYLOAD_TOO_LARGE"
    assert "256 KB" in oversized_payload["message"]

    # 2. 30-guest late RSVP (> 25 guest cap) -> 400 via Lambda router and FastAPI
    thirty_guests = [
        {
            "guestId": f"G_CAP_{i:02d}",
            "name": f"Late Guest {i}",
            "familyId": "FAM-CAP",
            "side": "bride",
            "role": "adult",
            "rsvpStatus": "late_add",
            "wheelchair": False,
            "noDraught": False,
            "warmthPreference": 0,
            "seatUnits": 1,
            "avoidGuestIds": [],
            "pinnedTableId": None,
        }
        for i in range(30)
    ]
    cap_res = router_handler(
        {
            "rawPath": "/api/events/cap-test/rsvp/late",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps({"addGuests": thirty_guests, "cancelGuestIds": []}),
        }
    )
    assert cap_res["statusCode"] == 400
    cap_payload = json.loads(cap_res["body"])
    assert cap_payload["error"] == "LATE_RSVP_LIMIT_EXCEEDED"
    assert "25" in cap_payload["message"]

    async def _check_fastapi_caps() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            r_big = await client.post("/api/events/cap-test/solve", content=oversized_body)
            assert r_big.status_code == 400
            assert r_big.json()["error"] == "PAYLOAD_TOO_LARGE"

            r_30 = await client.post(
                "/api/events/cap-test/rsvp/late",
                json={"addGuests": thirty_guests, "cancelGuestIds": []},
            )
            assert r_30.status_code == 400
            assert r_30.json()["error"] == "LATE_RSVP_LIMIT_EXCEEDED"

    asyncio.run(_check_fastapi_caps())


def test_create_custom_event_stores_solves_expires_and_preserves_default() -> None:
    """POST /api/events assigns random ID + 24h TTL, does not alter default event, solves & supports /rsvp/late."""
    set_repository(None)
    repo = get_repository()
    default_before = len(repo.get_event("shaadi-2026-winter")["guests"])
    assert default_before == 400

    custom_payload = {
        "name": "Judges Test Reception",
        "tables": [
            {"tableId": "T1", "capacity": 6, "zone": "warm", "wheelchairAccessible": True},
            {"tableId": "T2", "capacity": 6, "zone": "neutral", "wheelchairAccessible": False},
        ],
        "guests": [
            {
                "guestId": "CG1",
                "name": "Dadi Asha",
                "familyId": "FAM-A",
                "age": 76,
                "wheelchair": True,
                "cold_sensitive": True,
            },
            {
                "guestId": "CG2",
                "name": "Chacha Vikram",
                "familyId": "FAM-A",
                "age": 52,
            },
            {
                "guestId": "CG3",
                "name": "Mama Arun",
                "familyId": "FAM-B",
                "age": 55,
            },
        ],
        "constraints": {
            "separate_pairs": [["CG2", "CG3"]],
            "keep_together": ["FAM-A"],
        },
    }

    create_res = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(custom_payload),
        }
    )
    assert create_res["statusCode"] == 201
    created = json.loads(create_res["body"])
    custom_id = created["eventId"]
    assert custom_id.startswith("custom-")
    assert custom_id != "shaadi-2026-winter"
    assert created["event"]["ttl"] > 0
    assert created["expiresAt"]

    # Default event remains untouched (400 guests, no TTL)
    default_ev = repo.get_event("shaadi-2026-winter")
    assert len(default_ev["guests"]) == 400
    assert "ttl" not in default_ev

    # Solve custom event
    solve_res = router_handler(
        {
            "rawPath": f"/api/events/{custom_id}/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert solve_res["statusCode"] == 200
    solved = json.loads(solve_res["body"])
    assert solved["solverStatus"] in ("OPTIMAL", "FEASIBLE")
    assert solved["metrics"]["totalGuests"] == 3

    # Trigger /rsvp/late on custom event
    late_res = router_handler(
        {
            "rawPath": f"/api/events/{custom_id}/rsvp/late",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "addGuests": [
                        {
                            "guestId": "CG4",
                            "name": "Late Cousin",
                            "familyId": "FAM-B",
                            "age": 29,
                            "wheelchair": False,
                            "cold_sensitive": False,
                        }
                    ],
                    "cancelGuestIds": [],
                }
            ),
        }
    )
    assert late_res["statusCode"] == 200
    assert json.loads(late_res["body"])["diff"]["summary"]["addedCount"] == 1

    # Expired custom event (TTL in the past) is evicted
    ev_stored = repo._events[custom_id]  # type: ignore[attr-defined]
    ev_stored["ttl"] = 1
    assert repo.get_event(custom_id) is None


def test_create_custom_event_validation_rules_and_limits() -> None:
    """POST /api/events rejects missing fields, duplicates, bad refs, >500 guests, >60 tables with clear 400 messages."""
    set_repository(InMemoryRepo(seed_event_path=None, seed_plan_path=None))

    def _post(body_obj: object) -> tuple[int, dict]:
        res = router_handler(
            {
                "rawPath": "/api/events",
                "requestContext": {"http": {"method": "POST"}},
                "body": json.dumps(body_obj),
            }
        )
        return res["statusCode"], json.loads(res["body"])

    # Missing tables
    sc, err = _post({"guests": [{"guestId": "G1", "name": "A"}]})
    assert sc == 400 and "tables" in err["message"].lower()

    # Missing guest name
    sc, err = _post(
        {
            "tables": [{"tableId": "T1", "capacity": 6}],
            "guests": [{"guestId": "G1"}],
        }
    )
    assert sc == 400 and "name" in err["message"].lower() and "G1" in err["message"]

    # Duplicate guest ID
    sc, err = _post(
        {
            "tables": [{"tableId": "T1", "capacity": 6}],
            "guests": [{"guestId": "G_DUP", "name": "One"}, {"guestId": "G_DUP", "name": "Two"}],
        }
    )
    assert sc == 400 and "G_DUP" in err["message"]

    # Duplicate table ID
    sc, err = _post(
        {
            "tables": [{"tableId": "T_DUP", "capacity": 6}, {"tableId": "T_DUP", "capacity": 6}],
            "guests": [{"guestId": "G1", "name": "One"}],
        }
    )
    assert sc == 400 and "T_DUP" in err["message"]

    # Unknown table reference in pin
    sc, err = _post(
        {
            "tables": [{"tableId": "T1", "capacity": 6}],
            "guests": [{"guestId": "G1", "name": "One", "pinnedTableId": "T_MISSING"}],
        }
    )
    assert sc == 400 and "T_MISSING" in err["message"]

    # Unknown family reference in keep_together
    sc, err = _post(
        {
            "tables": [{"tableId": "T1", "capacity": 6}],
            "guests": [{"guestId": "G1", "name": "One", "familyId": "FAM-1"}],
            "constraints": {"keep_together": ["FAM-UNKNOWN"]},
        }
    )
    assert sc == 400 and "FAM-UNKNOWN" in err["message"]

    # Unknown guest reference in separate_pairs
    sc, err = _post(
        {
            "tables": [{"tableId": "T1", "capacity": 6}],
            "guests": [{"guestId": "G1", "name": "One", "familyId": "FAM-1"}],
            "constraints": {"separate_pairs": [["G1", "G_GHOST"]]},
        }
    )
    assert sc == 400 and "G_GHOST" in err["message"]

    # Over 60 tables
    sc, err = _post(
        {
            "tables": [{"tableId": f"T{i}", "capacity": 8} for i in range(61)],
            "guests": [{"guestId": "G1", "name": "One"}],
        }
    )
    assert sc == 400 and "60" in err["message"]

    # Over 500 guests
    sc, err = _post(
        {
            "tables": [{"tableId": f"T{i}", "capacity": 10} for i in range(55)],
            "guests": [{"guestId": f"G{i}", "name": f"Guest {i}"} for i in range(501)],
        }
    )
    assert sc == 400 and "500" in err["message"]


def test_preflight_feasibility_and_infeasible_cp_sat_plain_messages() -> None:
    """Preflight catches capacity, wheelchair, and mandatory-family separation conflicts; infeasible CP-SAT returns readable conflicts."""
    mem = InMemoryRepo(seed_event_path=None, seed_plan_path=None)
    set_repository(mem)

    def _post_event(body_obj: dict) -> tuple[int, dict]:
        res = router_handler(
            {
                "rawPath": "/api/events",
                "requestContext": {"http": {"method": "POST"}},
                "body": json.dumps(body_obj),
            }
        )
        return res["statusCode"], json.loads(res["body"])

    # 1. Total seat-units exceed capacity
    sc, err = _post_event(
        {
            "tables": [{"tableId": "T1", "capacity": 2}],
            "guests": [
                {"guestId": "G1", "name": "A"},
                {"guestId": "G2", "name": "B"},
                {"guestId": "G3", "name": "C"},
            ],
        }
    )
    assert sc == 400 and "seat-units" in err["message"].lower()

    # 2. Wheelchair guests exceed accessible capacity
    sc, err = _post_event(
        {
            "tables": [
                {"tableId": "T1", "capacity": 8, "wheelchairAccessible": False},
            ],
            "guests": [
                {"guestId": "G1", "name": "Wheelchair Guest", "wheelchair": True},
            ],
        }
    )
    assert sc == 400 and "wheelchair" in err["message"].lower()

    # 3. Separation pair inside mandatory family group
    sc, err = _post_event(
        {
            "tables": [
                {"tableId": "T1", "capacity": 8},
                {"tableId": "T2", "capacity": 8},
            ],
            "guests": [
                {"guestId": "G1", "name": "Uncle A", "familyId": "FAM-X"},
                {"guestId": "G2", "name": "Uncle B", "familyId": "FAM-X"},
            ],
            "constraints": {
                "separate_pairs": [["G1", "G2"]],
                "keep_together": ["FAM-X"],
            },
        }
    )
    assert sc == 400
    assert any(c["code"] == "FAMILY_SEPARATION_CONFLICT" for c in err["conflicts"])

    # 4. Preflight passes, but CP-SAT infeasible (4 mutually separated guests across only 3 tables)
    mem.save_event(
        {
            "eventId": "pigeonhole",
            "name": "Pigeonhole",
            "date": "2026-12-20",
            "tables": [
                {"tableId": "T1", "label": "T1", "capacity": 4, "zone": "warm", "warmthScore": 10, "draughtRisk": False, "wheelchairAccessible": False, "maxWheelchairs": 0, "x": 0, "y": 0},
                {"tableId": "T2", "label": "T2", "capacity": 4, "zone": "neutral", "warmthScore": 5, "draughtRisk": False, "wheelchairAccessible": False, "maxWheelchairs": 0, "x": 0, "y": 0},
                {"tableId": "T3", "label": "T3", "capacity": 4, "zone": "neutral", "warmthScore": 5, "draughtRisk": False, "wheelchairAccessible": False, "maxWheelchairs": 0, "x": 0, "y": 0},
            ],
            "guests": [
                {"guestId": "G1", "name": "A", "familyId": "F1", "avoidGuestIds": ["G2", "G3", "G4"]},
                {"guestId": "G2", "name": "B", "familyId": "F2", "avoidGuestIds": ["G1", "G3", "G4"]},
                {"guestId": "G3", "name": "C", "familyId": "F3", "avoidGuestIds": ["G1", "G2", "G4"]},
                {"guestId": "G4", "name": "D", "familyId": "F4", "avoidGuestIds": ["G1", "G2", "G3"]},
            ],
        }
    )
    solve_fail = router_handler(
        {
            "rawPath": "/api/events/pigeonhole/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert solve_fail["statusCode"] == 422
    fail_body = json.loads(solve_fail["body"])
    assert fail_body["error"] == "INFEASIBLE_PLAN"
    assert len(fail_body["conflicts"]) >= 1
    assert "hard constraints" in fail_body["message"].lower()


def test_validator_accepts_snake_and_camel_case_and_placeholder_example():
    placeholder_payload = {
        "tables": [
            {"id": "T01", "capacity": 8, "zone": "warm", "wheelchairAccessible": True},
            {"id": "T02", "capacity": 8, "zone": "neutral", "wheelchairAccessible": False},
        ],
        "guests": [
            {
                "id": "G001",
                "name": "Dadi Asha",
                "family_id": "FAM-001",
                "age": 76,
                "wheelchair": True,
                "cold_sensitive": True,
            },
            {
                "id": "G002",
                "name": "Chacha Vikram",
                "family_id": "FAM-001",
                "age": 54,
                "wheelchair": False,
                "cold_sensitive": False,
            },
            {
                "id": "G003",
                "name": "Mama Arun",
                "family_id": "FAM-002",
                "age": 56,
                "wheelchair": False,
                "cold_sensitive": False,
            },
        ],
        "constraints": {
            "separate_pairs": [["G002", "G003"]],
            "keep_together": ["FAM-001"],
        },
    }
    res_placeholder = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(placeholder_payload),
        }
    )
    assert res_placeholder["statusCode"] == 201, res_placeholder["body"]
    placeholder_id = json.loads(res_placeholder["body"])["eventId"]
    solve_placeholder = router_handler(
        {
            "rawPath": f"/api/events/{placeholder_id}/solve",
            "requestContext": {"http": {"method": "POST"}},
            "body": "{}",
        }
    )
    assert solve_placeholder["statusCode"] == 200, solve_placeholder["body"]
    solved = json.loads(solve_placeholder["body"])
    by_guest = {a["guestId"]: a["tableId"] for a in solved["assignments"]}
    assert by_guest["G001"] == "T01"
    assert by_guest["G002"] != by_guest["G003"]

    snake_payload = {
        "tables": [
            {"table_id": "T1", "capacity": 6, "zone": "warm", "wheelchair_accessible": True},
            {"table_id": "T2", "capacity": 6, "zone": "neutral", "wheelchair_accessible": False},
        ],
        "guests": [
            {"guest_id": "G1", "name": "Dadi", "family_id": "F1", "age": 78, "wheelchair": True, "cold_sensitive": True},
            {"guest_id": "G2", "name": "Ramesh", "family_id": "F1", "age": 50, "wheelchair": False, "cold_sensitive": False},
            {"guest_id": "G3", "name": "Suresh", "family_id": "F2", "age": 52, "wheelchair": False, "cold_sensitive": False},
        ],
        "constraints": {
            "separate_pairs": [["G2", "G3"]],
            "keep_together": ["F1"],
        },
    }
    camel_payload = {
        "tables": [
            {"tableId": "T1", "capacity": 6, "zone": "warm", "wheelchairAccessible": True},
            {"tableId": "T2", "capacity": 6, "zone": "neutral", "wheelchairAccessible": False},
        ],
        "guests": [
            {"guestId": "G1", "name": "Dadi", "familyId": "F1", "age": 78, "wheelchair": True, "coldSensitive": True},
            {"guestId": "G2", "name": "Ramesh", "familyId": "F1", "age": 50, "wheelchair": False, "coldSensitive": False},
            {"guestId": "G3", "name": "Suresh", "familyId": "F2", "age": 52, "wheelchair": False, "coldSensitive": False},
        ],
        "constraints": {
            "separatePairs": [["G2", "G3"]],
            "keepTogether": ["F1"],
        },
    }

    for payload in (snake_payload, camel_payload):
        created = router_handler(
            {
                "rawPath": "/api/events",
                "requestContext": {"http": {"method": "POST"}},
                "body": json.dumps(payload),
            }
        )
        assert created["statusCode"] == 201, created["body"]
        eid = json.loads(created["body"])["eventId"]
        solved_res = router_handler(
            {
                "rawPath": f"/api/events/{eid}/solve",
                "requestContext": {"http": {"method": "POST"}},
                "body": "{}",
            }
        )
        assert solved_res["statusCode"] == 200, solved_res["body"]
        assignments = {a["guestId"]: a["tableId"] for a in json.loads(solved_res["body"])["assignments"]}
        assert assignments["G1"] == "T1"
        assert assignments["G2"] != assignments["G3"]


def test_validator_reports_exact_locations_and_json_line_col():
    bad_syntax = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": '{\n  "tables": []\n  "guests": []\n}',
        }
    )
    assert bad_syntax["statusCode"] == 400
    bad_syntax_body = json.loads(bad_syntax["body"])
    assert bad_syntax_body["error"] == "INVALID_JSON"
    assert "line 3" in bad_syntax_body["message"]
    assert "column " in bad_syntax_body["message"]

    bad_age = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "tables": [{"id": "T1", "capacity": 8, "zone": "warm"}],
                    "guests": [
                        {"id": "G1", "name": "Asha", "age": 72},
                        {"id": "G2", "name": "Bina", "age": "seventy"},
                    ],
                }
            ),
        }
    )
    assert bad_age["statusCode"] == 400
    assert "guests[1].age must be a number" in json.loads(bad_age["body"])["message"]

    dup_guest = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "tables": [{"id": "T1", "capacity": 8, "zone": "warm"}],
                    "guests": [
                        {"guestId": "G001", "name": "Asha"},
                        {"guestId": "G001", "name": "Vikram"},
                    ],
                }
            ),
        }
    )
    assert dup_guest["statusCode"] == 400
    assert 'duplicate guestId "G001" at guests[0] and guests[1]' in json.loads(dup_guest["body"])["message"]

    no_wheelchair_table = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "tables": [{"id": "T1", "capacity": 8, "zone": "warm", "wheelchairAccessible": False}],
                    "guests": [{"id": "G007", "name": "Dada", "wheelchair": True}],
                }
            ),
        }
    )
    assert no_wheelchair_table["statusCode"] == 400
    assert 'guest "G007" is a wheelchair user but no accessible table exists' in json.loads(no_wheelchair_table["body"])["message"]

    over_cap = router_handler(
        {
            "rawPath": "/api/events",
            "requestContext": {"http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "tables": [{"id": f"T{i}", "capacity": 10, "zone": "neutral"} for i in range(4)],
                    "guests": [{"id": f"G{i}", "name": f"Guest {i}"} for i in range(60)],
                }
            ),
        }
    )
    assert over_cap["statusCode"] == 400
    assert "total guests (60, requiring 60 seat-units) exceed total seats (40)" in json.loads(over_cap["body"])["message"]


def test_ttl_persistence_preservation_and_expiration_handling(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify Unix-epoch TTL on custom events, non-expiration on default, and logical expiry before sweep."""
    import time
    from decimal import Decimal
    from repositories import DynamoDBRepo

    # 1. InMemoryRepo expiration purges custom events across read/mutation methods, never default
    mem = InMemoryRepo()
    default_ev = mem.get_event("shaadi-2026-winter")
    assert default_ev is not None and "ttl" not in default_ev

    expired_ev = _small_event("custom-expired-1")
    expired_ev["ttl"] = int(time.time()) - 60
    mem.save_event(expired_ev)
    assert mem.get_event("custom-expired-1") is None
    assert mem.update_guest_pin("custom-expired-1", "G1", "T02") is None
    assert mem.get_plan("custom-expired-1", "latest") is None

    # 2. DynamoDBRepo TTL persistence, preservation on pin/plan/publish, and logical expiry before sweep
    class _MockBatch:
        def __init__(self, store: dict[tuple[str, str], dict]) -> None:
            self._store = store

        def __enter__(self) -> "_MockBatch":
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def put_item(self, Item: dict) -> None:  # noqa: N803
            self._store[(Item["PK"], Item["SK"])] = dict(Item)

        def delete_item(self, Key: dict) -> None:  # noqa: N803
            self._store.pop((Key["PK"], Key["SK"]), None)

    class _MockTable:
        def __init__(self) -> None:
            self.items: dict[tuple[str, str], dict] = {}

        def batch_writer(self) -> _MockBatch:
            return _MockBatch(self.items)

        def put_item(self, Item: dict) -> None:  # noqa: N803
            # Mimic DynamoDB Decimal storage & reject raw floats
            raw = json.dumps(Item, default=str)
            assert not any(isinstance(v, float) for v in Item.values())
            stored = dict(Item)
            if "ttl" in stored:
                stored["ttl"] = Decimal(str(stored["ttl"]))
            self.items[(stored["PK"], stored["SK"])] = stored

        def get_item(self, Key: dict) -> dict:  # noqa: N803
            item = self.items.get((Key["PK"], Key["SK"]))
            return {"Item": dict(item)} if item else {}

        def query(self, **kwargs: object) -> dict:
            # Return all items matching the single custom/default PK stored in this unit test
            target_pk = getattr(kwargs.get("KeyConditionExpression"), "_values", [None, None])[-1]
            rows = [dict(v) for (pk, _), v in self.items.items() if target_pk is None or pk == target_pk]
            return {"Items": rows, "Count": len(rows)}

    repo = DynamoDBRepo.__new__(DynamoDBRepo)
    mock_table = _MockTable()
    repo._table_name = "mock-table"
    repo._key_cls = lambda name: type("_K", (), {"eq": lambda s, val: type("_Expr", (), {"_values": [name, val]})()})()
    repo._ddb = None
    repo._table = mock_table
    repo._seed_event_path = Path("nonexistent-seed.json")
    repo._seed_plan_path = Path("nonexistent-plan.json")

    # Default event has no TTL
    default_doc = _small_event("shaadi-2026-winter")
    repo.save_event(default_doc)
    assert "ttl" not in mock_table.items[("EVENT#shaadi-2026-winter", "META")]
    assert "ttl" not in mock_table.items[("EVENT#shaadi-2026-winter", "GUEST#G1")]

    # Custom event stores Unix epoch TTL on META, GUEST#, and PLAN# and preserves it on pin & publish
    custom_doc = _small_event("custom-abc123")
    ttl_epoch = int(time.time()) + 86400
    custom_doc["ttl"] = ttl_epoch
    repo.save_event(custom_doc)
    assert mock_table.items[("EVENT#custom-abc123", "META")]["ttl"] == ttl_epoch
    assert mock_table.items[("EVENT#custom-abc123", "GUEST#G1")]["ttl"] == ttl_epoch

    repo.update_guest_pin("custom-abc123", "G1", "T01")
    assert int(mock_table.items[("EVENT#custom-abc123", "GUEST#G1")]["ttl"]) == ttl_epoch

    repo.save_plan("custom-abc123", {"planId": "plan-001", "assignments": [], "metrics": {"hardViolations": 0}})
    assert int(mock_table.items[("EVENT#custom-abc123", "PLAN#plan-001")]["ttl"]) == ttl_epoch
    assert int(mock_table.items[("EVENT#custom-abc123", "META")]["ttl"]) == ttl_epoch

    published = repo.publish_plan("custom-abc123", "plan-001")
    assert published is not None and published["published"] is True
    assert int(mock_table.items[("EVENT#custom-abc123", "PLAN#plan-001")]["ttl"]) == ttl_epoch
    assert int(mock_table.items[("EVENT#custom-abc123", "META")]["ttl"]) == ttl_epoch

    # Expired custom items still physically present in DynamoDB must return None
    past_ttl = Decimal(str(int(time.time()) - 120))
    for k in list(mock_table.items.keys()):
        if k[0] == "EVENT#custom-abc123":
            mock_table.items[k]["ttl"] = past_ttl

    assert repo.get_event("custom-abc123") is None
    assert repo.get_plan("custom-abc123", "latest") is None
    assert repo.get_plan("custom-abc123", "plan-001") is None
    assert repo.update_guest_pin("custom-abc123", "G1", "T02") is None
    assert repo.publish_plan("custom-abc123", "plan-001") is None

