from __future__ import annotations

import copy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import time
from typing import Any

from .base import SeatingRepository

_DEFAULT_EVENT_ID = "shaadi-2026-winter"
_CUSTOM_TTL_SECONDS = 24 * 60 * 60


class DynamoDBRepo(SeatingRepository):
    """Single-table DynamoDB repository (only touches AWS when STORAGE_BACKEND=dynamodb)."""

    backend_name = "dynamodb"

    def __init__(
        self,
        table_name: str | None = None,
        seed_event_path: str | Path | None = None,
        seed_plan_path: str | Path | None = None,
    ) -> None:
        # Lazy-import boto3 so local/test runs never require boto3 or AWS credentials
        import boto3
        from boto3.dynamodb.conditions import Key

        resolved_table = table_name or os.environ.get("TABLE_NAME")
        if not resolved_table:
            raise ValueError("TABLE_NAME environment variable must be set for DynamoDBRepo.")

        self._table_name = resolved_table
        self._key_cls = Key
        self._ddb = boto3.resource("dynamodb")
        self._table = self._ddb.Table(resolved_table)
        self._seed_event_path = Path(
            seed_event_path or os.environ.get("SEED_EVENT_PATH") or "/var/task/seed/event.json"
        )
        self._seed_plan_path = Path(
            seed_plan_path or os.environ.get("SEED_PLAN_PATH") or "/var/task/seed/solved-plan.json"
        )

    @staticmethod
    def _pk(event_id: str) -> str:
        return f"EVENT#{event_id}"

    @staticmethod
    def _from_ddb(value: Any) -> Any:
        from decimal import Decimal

        if isinstance(value, Decimal):
            return int(value) if value % 1 == 0 else float(value)
        if isinstance(value, list):
            return [DynamoDBRepo._from_ddb(v) for v in value]
        if isinstance(value, dict):
            return {k: DynamoDBRepo._from_ddb(v) for k, v in value.items()}
        return value

    @staticmethod
    def _to_ddb(value: Any) -> Any:
        from decimal import Decimal

        if isinstance(value, float):
            return Decimal(str(value))
        if isinstance(value, list):
            return [DynamoDBRepo._to_ddb(v) for v in value]
        if isinstance(value, dict):
            return {k: DynamoDBRepo._to_ddb(v) for k, v in value.items()}
        return value

    @staticmethod
    def _coerce_ttl(value: Any) -> int | None:
        if isinstance(value, bool) or value is None:
            return None
        try:
            return int(value)
        except (TypeError, ValueError):
            return None

    @classmethod
    def _ttl_for_event(cls, event_id: str, meta_or_event: dict[str, Any] | None = None) -> int | None:
        if event_id == _DEFAULT_EVENT_ID:
            return None
        if meta_or_event:
            existing = cls._coerce_ttl(meta_or_event.get("ttl"))
            if existing is not None:
                return existing
        return int(time.time()) + _CUSTOM_TTL_SECONDS

    @classmethod
    def _is_expired(cls, event_id: str, *ttl_candidates: Any) -> bool:
        if event_id == _DEFAULT_EVENT_ID:
            return False
        now = time.time()
        for cand in ttl_candidates:
            ttl_val = cls._coerce_ttl(cand)
            if ttl_val is not None:
                return now > ttl_val
        return False

    def _query_event_items(self, pk: str) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        kwargs: dict[str, Any] = {"KeyConditionExpression": self._key_cls("PK").eq(pk)}
        while True:
            resp = self._table.query(**kwargs)
            items.extend(resp.get("Items", []))
            last_key = resp.get("LastEvaluatedKey")
            if not last_key:
                break
            kwargs["ExclusiveStartKey"] = last_key
        return items

    def get_event(self, event_id: str) -> dict[str, Any] | None:
        pk = self._pk(event_id)
        items = self._query_event_items(pk)
        if not items:
            if self._seed_event_path.exists():
                seed_ev = json.loads(self._seed_event_path.read_text(encoding="utf-8"))
                if seed_ev.get("eventId") == event_id:
                    return self.reset_event(event_id)
            return None

        meta_item: dict[str, Any] | None = None
        meta_ddb_ttl: Any = None
        guests: list[dict[str, Any]] = []
        for item in items:
            sk = item.get("SK", "")
            if sk == "META":
                meta_item = self._from_ddb(item["payload"])
                meta_ddb_ttl = item.get("ttl")
            elif sk.startswith("GUEST#"):
                guests.append(self._from_ddb(item["payload"]))

        if meta_item is None:
            return None
        if self._is_expired(event_id, meta_ddb_ttl, meta_item.get("ttl")):
            return None
        guests.sort(key=lambda g: g.get("guestId", ""))
        meta_item["guests"] = guests
        return meta_item

    def save_event(self, event_data: dict[str, Any]) -> dict[str, Any]:
        eid = event_data["eventId"]
        pk = self._pk(eid)
        ttl_val = self._ttl_for_event(eid, event_data)
        guests = copy.deepcopy(event_data.get("guests", []))
        meta = copy.deepcopy(event_data)
        meta.pop("guests", None)

        with self._table.batch_writer() as batch:
            meta_item: dict[str, Any] = {"PK": pk, "SK": "META", "payload": self._to_ddb(meta)}
            if ttl_val is not None:
                meta_item["ttl"] = ttl_val
            batch.put_item(Item=meta_item)
            for g in guests:
                guest_item: dict[str, Any] = {
                    "PK": pk,
                    "SK": f"GUEST#{g['guestId']}",
                    "payload": self._to_ddb(g),
                }
                if ttl_val is not None:
                    guest_item["ttl"] = ttl_val
                batch.put_item(Item=guest_item)
        return copy.deepcopy(event_data)

    def update_guest_pin(
        self, event_id: str, guest_id: str, pinned_table_id: str | None
    ) -> dict[str, Any] | None:
        pk = self._pk(event_id)
        sk = f"GUEST#{guest_id}"
        resp = self._table.get_item(Key={"PK": pk, "SK": sk})
        item = resp.get("Item")
        if not item:
            return None
        if self._is_expired(event_id, item.get("ttl")):
            return None
        guest = self._from_ddb(item["payload"])
        guest["pinnedTableId"] = pinned_table_id
        put_item: dict[str, Any] = {"PK": pk, "SK": sk, "payload": self._to_ddb(guest)}
        existing_ttl = self._coerce_ttl(item.get("ttl"))
        if existing_ttl is not None:
            put_item["ttl"] = existing_ttl
        elif event_id != _DEFAULT_EVENT_ID:
            put_item["ttl"] = int(time.time()) + _CUSTOM_TTL_SECONDS
        self._table.put_item(Item=put_item)
        return guest

    def get_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        pk = self._pk(event_id)
        target_id = plan_id
        if plan_id in ("latest", "published"):
            meta_resp = self._table.get_item(Key={"PK": pk, "SK": "META"})
            meta_item = meta_resp.get("Item")
            if not meta_item:
                return None
            meta = self._from_ddb(meta_item["payload"])
            if self._is_expired(event_id, meta_item.get("ttl"), meta.get("ttl")):
                return None
            target_id = (
                meta.get("latestPlanId")
                if plan_id == "latest"
                else meta.get("publishedPlanId") or meta.get("latestPlanId")
            ) or ""
        if not target_id:
            return None
        resp = self._table.get_item(Key={"PK": pk, "SK": f"PLAN#{target_id}"})
        item = resp.get("Item")
        if not item:
            return None
        plan_doc = self._from_ddb(item["payload"])
        if self._is_expired(event_id, item.get("ttl"), plan_doc.get("ttl")):
            return None
        return plan_doc

    def save_plan(self, event_id: str, plan_data: dict[str, Any]) -> dict[str, Any]:
        pk = self._pk(event_id)
        pid = plan_data["planId"]
        meta_resp = self._table.get_item(Key={"PK": pk, "SK": "META"})
        meta_item = meta_resp.get("Item")
        meta = self._from_ddb(meta_item["payload"]) if meta_item else None
        meta_ttl = self._coerce_ttl(meta_item.get("ttl")) if meta_item else None
        ttl_val = self._ttl_for_event(
            event_id,
            {"ttl": meta_ttl} if meta_ttl is not None else meta,
        )

        plan_item: dict[str, Any] = {
            "PK": pk,
            "SK": f"PLAN#{pid}",
            "payload": self._to_ddb(plan_data),
        }
        if ttl_val is not None:
            plan_item["ttl"] = ttl_val
        self._table.put_item(Item=plan_item)

        if meta is not None:
            meta["latestPlanId"] = pid
            meta_put: dict[str, Any] = {"PK": pk, "SK": "META", "payload": self._to_ddb(meta)}
            if ttl_val is not None:
                meta_put["ttl"] = ttl_val
            self._table.put_item(Item=meta_put)
        return copy.deepcopy(plan_data)

    def publish_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        pk = self._pk(event_id)
        plan_resp = self._table.get_item(Key={"PK": pk, "SK": f"PLAN#{plan_id}"})
        plan_item = plan_resp.get("Item")
        if not plan_item:
            return None
        plan_doc = self._from_ddb(plan_item["payload"])
        if self._is_expired(event_id, plan_item.get("ttl"), plan_doc.get("ttl")):
            return None

        meta_resp = self._table.get_item(Key={"PK": pk, "SK": "META"})
        meta_item = meta_resp.get("Item")
        meta = self._from_ddb(meta_item["payload"]) if meta_item else None
        if meta_item and self._is_expired(event_id, meta_item.get("ttl"), (meta or {}).get("ttl")):
            return None

        preserved_ttl = self._coerce_ttl(
            plan_item.get("ttl") or (meta_item.get("ttl") if meta_item else None)
        )
        ttl_val = self._ttl_for_event(
            event_id,
            {"ttl": preserved_ttl} if preserved_ttl is not None else meta,
        )

        published_at = datetime.now(timezone.utc).isoformat()
        plan_doc["published"] = True
        plan_doc["publishedAt"] = published_at
        plan_put: dict[str, Any] = {
            "PK": pk,
            "SK": f"PLAN#{plan_id}",
            "payload": self._to_ddb(plan_doc),
        }
        if ttl_val is not None:
            plan_put["ttl"] = ttl_val
        self._table.put_item(Item=plan_put)

        if meta is not None:
            meta["publishedPlanId"] = plan_id
            meta["publishedAt"] = published_at
            meta_put: dict[str, Any] = {"PK": pk, "SK": "META", "payload": self._to_ddb(meta)}
            if ttl_val is not None:
                meta_put["ttl"] = ttl_val
            self._table.put_item(Item=meta_put)
        return plan_doc

    def next_plan_id(self, event_id: str) -> str:
        pk = self._pk(event_id)
        resp = self._table.query(
            KeyConditionExpression=self._key_cls("PK").eq(pk)
            & self._key_cls("SK").begins_with("PLAN#"),
            Select="COUNT",
        )
        count = int(resp.get("Count", 0))
        return f"plan-{count + 1:03d}"

    def reset_event(self, event_id: str) -> dict[str, Any] | None:
        if not self._seed_event_path.exists():
            return None
        event_doc = json.loads(self._seed_event_path.read_text(encoding="utf-8"))
        if event_doc.get("eventId") != event_id:
            return None

        pk = self._pk(event_id)
        existing = self._query_event_items(pk)
        with self._table.batch_writer() as batch:
            for item in existing:
                batch.delete_item(Key={"PK": item["PK"], "SK": item["SK"]})

        self.save_event(event_doc)
        if self._seed_plan_path.exists():
            plan_doc = json.loads(self._seed_plan_path.read_text(encoding="utf-8"))
            self.save_plan(event_id, plan_doc)
            event_doc["latestPlanId"] = plan_doc["planId"]
        return event_doc
