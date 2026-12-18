from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


ZoneType = Literal["warm", "neutral", "draughty"]
RsvpStatus = Literal["confirmed", "late_add", "cancelled", "pending"]
SolveStatus = Literal["OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID", "UNKNOWN"]


class Guest(BaseModel):
    """A wedding guest to be seated (if active RSVP)."""

    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    family_id: str = Field(..., min_length=1)
    age: int = Field(..., ge=0, le=120)
    needs_wheelchair: bool = False
    cold_sensitive: bool = False
    rsvp_status: RsvpStatus = "confirmed"
    pinned_table_id: str | None = None

    @property
    def is_active(self) -> bool:
        """Return True if the guest requires a seat."""
        return self.rsvp_status in ("confirmed", "late_add")

    @property
    def seat_units(self) -> int:
        """Wheelchair users consume 2 seat-units (1 seat + 1 wheelchair clearance)."""
        return 2 if self.needs_wheelchair else 1

    def is_elderly(self, elderly_age_threshold: int = 65) -> bool:
        """Return True if the guest meets the elderly age threshold."""
        return self.age >= elderly_age_threshold


class Table(BaseModel):
    """A banquet table with capacity, thermal zone, and wheelchair accessibility."""

    id: str = Field(..., min_length=1)
    capacity: int = Field(..., ge=1)
    zone: ZoneType = "neutral"
    wheelchair_accessible: bool = False
    max_wheelchairs: int | None = Field(default=None, ge=0)

    @field_validator("zone", mode="before")
    @classmethod
    def normalize_zone(cls, value: str) -> str:
        """Accept 'draught' alias and normalize to 'draughty'."""
        if value == "draught":
            return "draughty"
        return value

    @property
    def effective_max_wheelchairs(self) -> int:
        """Maximum wheelchair guests permitted at this table."""
        if not self.wheelchair_accessible:
            return 0
        if self.max_wheelchairs is not None:
            return self.max_wheelchairs
        return self.capacity // 2


class SolverConstraints(BaseModel):
    """Hard separation pairs and family-cohesion preferences."""

    separate_pairs: list[tuple[str, str]] = Field(default_factory=list)
    keep_together: list[str] = Field(default_factory=list)


class SolverWeights(BaseModel):
    """Integer weights for the CP-SAT soft-constraint objective."""

    family_split_penalty: int = Field(default=200, ge=0)
    keep_together_multiplier: int = Field(default=2, ge=1)
    cold_sensitive_warm_bonus: int = Field(default=40, ge=0)
    elderly_warm_bonus: int = Field(default=50, ge=0)
    cold_sensitive_draughty_penalty: int = Field(default=120, ge=0)
    elderly_draughty_penalty: int = Field(default=150, ge=0)
    default_draughty_penalty: int = Field(default=5, ge=0)
    stability_keep_bonus: int = Field(default=100, ge=0)
    elderly_age_threshold: int = Field(default=65, ge=1)


class SolveRequest(BaseModel):
    """Full JSON input payload for the seating solver."""

    guests: list[Guest]
    tables: list[Table]
    constraints: SolverConstraints = Field(default_factory=SolverConstraints)
    previous_plan: dict[str, str] | None = None
    weights: SolverWeights = Field(default_factory=SolverWeights)
    timeout_seconds: float = Field(default=8.0, gt=0.0, le=10.0)


class GuestAssignment(BaseModel):
    """Seat assignment and plain-English explanation for one active guest."""

    guest_id: str
    guest_name: str
    family_id: str
    table_id: str
    table_zone: ZoneType
    seat_units: int
    explanation: str


class TableAssignmentSummary(BaseModel):
    """Per-table seat utilization summary."""

    table_id: str
    zone: ZoneType
    capacity: int
    seat_units_used: int
    wheelchair_count: int
    wheelchair_accessible: bool
    guest_ids: list[str]


class ScoreBreakdown(BaseModel):
    """Detailed objective and constraint-satisfaction metrics."""

    status: SolveStatus
    solve_time_ms: int
    total_objective: int
    hard_constraints_satisfied: bool
    total_active_guests: int
    total_seat_units_used: int
    total_capacity: int
    elderly_in_warm: int
    elderly_in_draughty: int
    elderly_total: int
    cold_sensitive_in_warm: int
    cold_sensitive_in_draughty: int
    cold_sensitive_total: int
    families_kept_together: int
    families_split: int
    total_multi_member_families: int
    guests_unchanged: int
    guests_moved: int
    guests_added: int
    warm_comfort_score: int
    draughty_penalty_score: int
    family_cohesion_penalty: int
    stability_score: int
    weights_used: SolverWeights


class SolveResult(BaseModel):
    """Output payload containing assignments, explanations, and score breakdown."""

    status: SolveStatus
    assignments: list[GuestAssignment] = Field(default_factory=list)
    table_summaries: list[TableAssignmentSummary] = Field(default_factory=list)
    score_breakdown: ScoreBreakdown
    conflict_reasons: list[str] = Field(default_factory=list)
    source_request: SolveRequest | None = Field(default=None, exclude=True)


class PlanSnapshot(BaseModel):
    """Explicit snapshot of a prior solved plan for incremental re-solving."""

    guests: list[Guest]
    tables: list[Table]
    constraints: SolverConstraints = Field(default_factory=SolverConstraints)
    assignments: dict[str, str]
    weights: SolverWeights = Field(default_factory=SolverWeights)
    previous_score: ScoreBreakdown | None = None
    timeout_seconds: float = Field(default=8.0, gt=0.0, le=10.0)


class PlanChanges(BaseModel):
    """Incremental changes to apply on top of a previous seating plan."""

    add_guests: list[Guest] = Field(default_factory=list)
    drop_guest_ids: list[str] = Field(default_factory=list)
    add_separate_pairs: list[tuple[str, str]] = Field(default_factory=list)
    remove_separate_pairs: list[tuple[str, str]] = Field(default_factory=list)
    add_keep_together: list[str] = Field(default_factory=list)
    pin_guests: dict[str, str | None] = Field(default_factory=dict)
    keep_new_families_together: bool = True
    move_penalty: int = Field(default=500, ge=0)


class GuestMove(BaseModel):
    """Represents a guest moved from one table to another during re-solve."""

    guest_id: str
    guest_name: str
    family_id: str
    from_table_id: str
    to_table_id: str
    reason: str


class GuestChange(BaseModel):
    """Represents a guest added or dropped during re-solve."""

    guest_id: str
    guest_name: str
    family_id: str
    from_table_id: str | None = None
    to_table_id: str | None = None
    reason: str


class PlanDiff(BaseModel):
    """Structured diff between previous and updated seating plans."""

    unchanged_count: int
    moved_count: int
    added_count: int
    dropped_count: int
    tables_impacted: list[str] = Field(default_factory=list)
    moved: list[GuestMove] = Field(default_factory=list)
    added: list[GuestChange] = Field(default_factory=list)
    dropped: list[GuestChange] = Field(default_factory=list)


class ResolveResult(BaseModel):
    """Result of resolve_with_changes including the new plan, diff, and scores."""

    status: SolveStatus
    plan: SolveResult
    diff: PlanDiff
    new_score: ScoreBreakdown
    previous_score: ScoreBreakdown | None = None
    score_delta: int | None = None
    conflict_reasons: list[str] = Field(default_factory=list)
