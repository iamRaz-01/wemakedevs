from __future__ import annotations

import os

from .base import SeatingRepository
from .dynamodb import DynamoDBRepo
from .in_memory import InMemoryRepo

_DEFAULT_REPO: SeatingRepository | None = None


def get_repository() -> SeatingRepository:
    """Return the active repository selected by STORAGE_BACKEND env var."""
    global _DEFAULT_REPO
    backend = os.environ.get("STORAGE_BACKEND", "memory").strip().lower()
    if backend == "dynamodb":
        if not isinstance(_DEFAULT_REPO, DynamoDBRepo):
            _DEFAULT_REPO = DynamoDBRepo()
        return _DEFAULT_REPO

    if not isinstance(_DEFAULT_REPO, InMemoryRepo):
        _DEFAULT_REPO = InMemoryRepo()
    return _DEFAULT_REPO


def set_repository(repo: SeatingRepository | None) -> None:
    """Override the singleton repository (primarily for tests)."""
    global _DEFAULT_REPO
    _DEFAULT_REPO = repo


__all__ = [
    "DynamoDBRepo",
    "InMemoryRepo",
    "SeatingRepository",
    "get_repository",
    "set_repository",
]
