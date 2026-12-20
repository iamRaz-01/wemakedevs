from __future__ import annotations

import copy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from threading import RLock
import time
from typing import Any

from .base import SeatingRepository


_REPO_ROOT = Path(__file__).resolve().parents[2]
_DEFAULT_SEED_EVENT = _REPO_ROOT / "web" / "mock" / "event.json"
_DEFAULT_SEED_PLAN = _REPO_ROOT / "web" / "mock" / "solved-plan.json"


class InMemoryRepo(SeatingRepository):
    """Thread-safe in-memory repository optionally backed by a local JSON snapshot file."""

    backend_name = "local_json"

    def __init__(
        self,
        seed_event_path: str | Path | None = None,
        seed_plan_path: str | Path | None = None,
        state_file_path: str | Path | None = None,
        auto_seed: bool = True,
    ) -> None:
        self._lock = RLock()
        self._events: dict[str, dict[str, Any]] = {}
        self._plans: dict[str, dict[str, dict[str, Any]]] = {}
        self._plan_counters: dict[str, int] = {}

        self._seed_event_path = Path(
            seed_event_path or os.environ.get("SEED_EVENT_PATH") or _DEFAULT_SEED_EVENT
        )
        self._seed_plan_path = Path(
            seed_plan_path or os.environ.get("SEED_PLAN_PATH") or _DEFAULT_SEED_PLAN
        )
        raw_state = state_file_path or os.environ.get("LOCAL_STATE_PATH")
        self._state_file_path = Path(raw_state) if raw_state else None

        if self._state_file_path and self._state_file_path.exists():
            self._load_state_file()
        elif auto_seed:
            self._load_seed()

    def _load_seed(self) -> None:
        if self._seed_event_path.exists():
            event_doc = json.loads(self._seed_event_path.read_text(encoding="utf-8"))
            eid = event_doc["eventId"]
            self._events[eid] = copy.deepcopy(event_doc)
            self._plans.setdefault(eid, {})
            if self._seed_plan_path.exists():
                plan_doc = json.loads(self._seed_plan_path.read_text(encoding="utf-8"))
                pid = plan_doc["planId"]
                self._plans[eid][pid] = copy.deepcopy(plan_doc)
                self._events[eid]["latestPlanId"] = pid
                self._plan_counters[eid] = self._extract_counter(pid)
            else:
                self._plan_counters[eid] = 0

    @staticmethod
    def _extract_counter(plan_id: str) -> int:
        if plan_id.startswith("plan-"):
            try:
                return int(plan_id.split("-", 1)[1])
            except ValueError:
                return 1
        return 1

    def _load_state_file(self) -> None:
        if not self._state_file_path or not self._state_file_path.exists():
            return
        raw = json.loads(self._state_file_path.read_text(encoding="utf-8"))
        self._events = raw.get("events", {})
        self._plans = raw.get("plans", {})
        self._plan_counters = raw.get("counters", {})

    def _flush_state_file(self) -> None:
        if not self._state_file_path:
            return
        self._state_file_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "events": self._events,
            "plans": self._plans,
            "counters": self._plan_counters,
        }
        self._state_file_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _purge_if_expired(self, event_id: str) -> bool:
        ev = self._events.get(event_id)
        if ev is None:
            return False
        ttl = ev.get("ttl")
        if event_id != "shaadi-2026-winter" and isinstance(ttl, (int, float)) and time.time() > ttl:
            self._events.pop(event_id, None)
            self._plans.pop(event_id, None)
            self._plan_counters.pop(event_id, None)
            self._flush_state_file()
            return True
        return False

    def get_event(self, event_id: str) -> dict[str, Any] | None:
        with self._lock:
            self._purge_if_expired(event_id)
            doc = self._events.get(event_id)
            return copy.deepcopy(doc) if doc is not None else None

    def save_event(self, event_data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            eid = event_data["eventId"]
            stored = copy.deepcopy(event_data)
            self._events[eid] = stored
            self._plans.setdefault(eid, {})
            self._plan_counters.setdefault(eid, len(self._plans[eid]))
            self._flush_state_file()
            return copy.deepcopy(stored)

    def update_guest_pin(
        self, event_id: str, guest_id: str, pinned_table_id: str | None
    ) -> dict[str, Any] | None:
        with self._lock:
            self._purge_if_expired(event_id)
            ev = self._events.get(event_id)
            if ev is None:
                return None
            for guest in ev.get("guests", []):
                if guest.get("guestId") == guest_id:
                    guest["pinnedTableId"] = pinned_table_id
                    self._flush_state_file()
                    return copy.deepcopy(guest)
            return None

    def get_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        with self._lock:
            self._purge_if_expired(event_id)
            ev = self._events.get(event_id)
            if ev is None:
                return None
            target_id = plan_id
            if plan_id == "latest":
                target_id = ev.get("latestPlanId") or ""
            elif plan_id == "published":
                target_id = ev.get("publishedPlanId") or ev.get("latestPlanId") or ""
            plan_doc = self._plans.get(event_id, {}).get(target_id)
            return copy.deepcopy(plan_doc) if plan_doc is not None else None

    def save_plan(self, event_id: str, plan_data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._purge_if_expired(event_id)
            ev = self._events.get(event_id)
            if ev is None:
                raise KeyError(f"Event '{event_id}' not found.")
            pid = plan_data["planId"]
            stored = copy.deepcopy(plan_data)
            self._plans.setdefault(event_id, {})[pid] = stored
            ev["latestPlanId"] = pid
            self._plan_counters[event_id] = max(
                self._plan_counters.get(event_id, 0), self._extract_counter(pid)
            )
            self._flush_state_file()
            return copy.deepcopy(stored)

    def publish_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        with self._lock:
            self._purge_if_expired(event_id)
            ev = self._events.get(event_id)
            if ev is None:
                return None
            plan_doc = self._plans.get(event_id, {}).get(plan_id)
            if plan_doc is None:
                return None
            published_at = datetime.now(timezone.utc).isoformat()
            plan_doc["published"] = True
            plan_doc["publishedAt"] = published_at
            ev["publishedPlanId"] = plan_id
            ev["publishedAt"] = published_at
            self._flush_state_file()
            return copy.deepcopy(plan_doc)

    def next_plan_id(self, event_id: str) -> str:
        with self._lock:
            nxt = self._plan_counters.get(event_id, 0) + 1
            self._plan_counters[event_id] = nxt
            return f"plan-{nxt:03d}"

    def reset_event(self, event_id: str) -> dict[str, Any] | None:
        with self._lock:
            if not self._seed_event_path.exists():
                return None
            event_doc = json.loads(self._seed_event_path.read_text(encoding="utf-8"))
            if event_doc.get("eventId") != event_id:
                return None
            self._events[event_id] = copy.deepcopy(event_doc)
            self._plans[event_id] = {}
            self._plan_counters[event_id] = 0
            if self._seed_plan_path.exists():
                plan_doc = json.loads(self._seed_plan_path.read_text(encoding="utf-8"))
                pid = plan_doc["planId"]
                self._plans[event_id][pid] = copy.deepcopy(plan_doc)
                self._events[event_id]["latestPlanId"] = pid
                self._plan_counters[event_id] = self._extract_counter(pid)
            self._flush_state_file()
            return copy.deepcopy(self._events[event_id])
