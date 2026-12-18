from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class SeatingRepository(ABC):
    """Persistence boundary for wedding events, guests, and seating plans."""

    backend_name: str = "unknown"

    @abstractmethod
    def get_event(self, event_id: str) -> dict[str, Any] | None:
        """Fetch an event with its venue, tables, and guests."""

    @abstractmethod
    def save_event(self, event_data: dict[str, Any]) -> dict[str, Any]:
        """Persist event metadata, venue, tables, and guests."""

    @abstractmethod
    def update_guest_pin(
        self, event_id: str, guest_id: str, pinned_table_id: str | None
    ) -> dict[str, Any] | None:
        """Update a guest's pinned table and return the updated guest record."""

    @abstractmethod
    def get_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        """Fetch a stored seating plan by ID (supports 'latest' and 'published')."""

    @abstractmethod
    def save_plan(self, event_id: str, plan_data: dict[str, Any]) -> dict[str, Any]:
        """Persist a seating plan and update event.latestPlanId."""

    @abstractmethod
    def publish_plan(self, event_id: str, plan_id: str) -> dict[str, Any] | None:
        """Mark a seating plan as the active published plan on the event."""

    @abstractmethod
    def next_plan_id(self, event_id: str) -> str:
        """Generate the next sequential plan ID for an event."""

    @abstractmethod
    def reset_event(self, event_id: str) -> dict[str, Any] | None:
        """Restore the demo event to its clean seed state."""
