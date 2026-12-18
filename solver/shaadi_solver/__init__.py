from __future__ import annotations

from typing import Any

from .cp_sat_solver import resolve_with_changes, solve_seating
from .generator import generate_wedding_dataset
from .models import (
    Guest,
    GuestAssignment,
    GuestChange,
    GuestMove,
    PlanChanges,
    PlanDiff,
    PlanSnapshot,
    ResolveResult,
    ScoreBreakdown,
    SolveRequest,
    SolveResult,
    SolverConstraints,
    SolverWeights,
    Table,
    TableAssignmentSummary,
)


def solve_json(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a JSON payload, run the CP-SAT seating solver, and return JSON dict."""
    request = SolveRequest.model_validate(payload)
    result = solve_seating(request)
    return result.model_dump()


__all__ = [
    "Guest",
    "GuestAssignment",
    "GuestChange",
    "GuestMove",
    "PlanChanges",
    "PlanDiff",
    "PlanSnapshot",
    "ResolveResult",
    "ScoreBreakdown",
    "SolveRequest",
    "SolveResult",
    "SolverConstraints",
    "SolverWeights",
    "Table",
    "TableAssignmentSummary",
    "generate_wedding_dataset",
    "resolve_with_changes",
    "solve_json",
    "solve_seating",
]
