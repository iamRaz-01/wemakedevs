from __future__ import annotations

from collections import defaultdict

from .models import (
    Guest,
    GuestAssignment,
    ScoreBreakdown,
    SolveStatus,
    SolverConstraints,
    SolverWeights,
    Table,
    TableAssignmentSummary,
)


def build_guest_explanation(
    guest: Guest,
    table: Table,
    family_table_count: int,
    family_size: int,
    separated_names: list[str],
    previous_table_id: str | None,
    weights: SolverWeights,
) -> str:
    """Generate a concise human-readable 'why here' explanation for a guest."""
    parts: list[str] = []
    elderly = guest.is_elderly(weights.elderly_age_threshold)

    if guest.needs_wheelchair:
        parts.append(
            f"Placed at wheelchair-accessible table {table.id} ({table.zone} zone, 2 seat-units reserved)"
        )
    elif (guest.cold_sensitive or elderly) and table.zone == "warm":
        traits = []
        if elderly:
            traits.append("elderly")
        if guest.cold_sensitive:
            traits.append("cold-sensitive")
        parts.append(f"Placed in warm zone at {table.id} for {' & '.join(traits)} comfort")
    elif (guest.cold_sensitive or elderly) and table.zone == "neutral":
        parts.append(
            f"Placed in neutral zone at {table.id} away from draughts (warm tables prioritized for highest-need elders)"
        )
    elif (guest.cold_sensitive or elderly) and table.zone == "draughty":
        parts.append(
            f"Placed at {table.id} (draughty zone) due to capacity/accessibility constraints"
        )
    else:
        parts.append(f"Placed at {table.id} ({table.zone} zone)")

    if guest.pinned_table_id == table.id:
        parts.append("pinned to this table")

    if family_size <= 1:
        parts.append("solo guest")
    elif family_table_count == 1:
        parts.append(f"kept together with all {family_size} members of {guest.family_id}")
    else:
        parts.append(
            f"family {guest.family_id} ({family_size} guests) spans {family_table_count} tables due to capacity"
        )

    if separated_names:
        parts.append(f"kept separate from {', '.join(separated_names)}")

    if previous_table_id is not None:
        if previous_table_id == table.id:
            parts.append("unchanged from previous plan for minimal disruption")
        else:
            parts.append(f"moved from {previous_table_id} to {table.id} during re-solve")

    return "; ".join(parts) + "."


def build_score_breakdown(
    status: SolveStatus,
    solve_time_ms: int,
    total_objective: int,
    active_guests: list[Guest],
    tables: list[Table],
    assignment_map: dict[str, str],
    constraints: SolverConstraints,
    previous_plan: dict[str, str] | None,
    weights: SolverWeights,
) -> tuple[list[GuestAssignment], list[TableAssignmentSummary], ScoreBreakdown]:
    """Build guest assignments, table summaries, and exact objective breakdown."""
    table_by_id = {t.id: t for t in tables}
    guest_by_id = {g.id: g for g in active_guests}

    # Precompute separation lookup per guest
    separated_lookup: dict[str, list[str]] = defaultdict(list)
    for g1, g2 in constraints.separate_pairs:
        if g1 in guest_by_id and g2 in guest_by_id:
            separated_lookup[g1].append(guest_by_id[g2].name)
            separated_lookup[g2].append(guest_by_id[g1].name)

    # Family membership & table spread
    family_members: dict[str, list[Guest]] = defaultdict(list)
    family_tables: dict[str, set[str]] = defaultdict(set)
    for g in active_guests:
        family_members[g.family_id].append(g)
        family_tables[g.family_id].add(assignment_map[g.id])

    keep_together_set = set(constraints.keep_together)

    elderly_total = 0
    elderly_in_warm = 0
    elderly_in_draughty = 0
    cold_total = 0
    cold_in_warm = 0
    cold_in_draughty = 0
    warm_comfort_score = 0
    draughty_penalty_score = 0
    stability_score = 0
    guests_unchanged = 0
    guests_moved = 0
    guests_added = 0

    by_table: dict[str, list[Guest]] = defaultdict(list)
    assignments: list[GuestAssignment] = []

    for g in active_guests:
        tid = assignment_map[g.id]
        table = table_by_id[tid]
        by_table[tid].append(g)

        elderly = g.is_elderly(weights.elderly_age_threshold)
        if elderly:
            elderly_total += 1
            if table.zone == "warm":
                elderly_in_warm += 1
                warm_comfort_score += weights.elderly_warm_bonus
            elif table.zone == "draughty":
                elderly_in_draughty += 1
                draughty_penalty_score += weights.elderly_draughty_penalty

        if g.cold_sensitive:
            cold_total += 1
            if table.zone == "warm":
                cold_in_warm += 1
                warm_comfort_score += weights.cold_sensitive_warm_bonus
            elif table.zone == "draughty":
                cold_in_draughty += 1
                draughty_penalty_score += weights.cold_sensitive_draughty_penalty

        if not elderly and not g.cold_sensitive and table.zone == "draughty":
            draughty_penalty_score += weights.default_draughty_penalty

        prev_tid = previous_plan.get(g.id) if previous_plan else None
        if previous_plan is not None:
            if prev_tid is None:
                guests_added += 1
            elif prev_tid == tid:
                guests_unchanged += 1
                stability_score += weights.stability_keep_bonus
            else:
                guests_moved += 1

        fam_size = len(family_members[g.family_id])
        fam_t_count = len(family_tables[g.family_id])
        explanation = build_guest_explanation(
            guest=g,
            table=table,
            family_table_count=fam_t_count,
            family_size=fam_size,
            separated_names=separated_lookup.get(g.id, []),
            previous_table_id=prev_tid,
            weights=weights,
        )
        assignments.append(
            GuestAssignment(
                guest_id=g.id,
                guest_name=g.name,
                family_id=g.family_id,
                table_id=tid,
                table_zone=table.zone,
                seat_units=g.seat_units,
                explanation=explanation,
            )
        )

    multi_families = [fid for fid, members in family_members.items() if len(members) >= 2]
    families_kept_together = sum(1 for fid in multi_families if len(family_tables[fid]) == 1)
    families_split = len(multi_families) - families_kept_together

    family_cohesion_penalty = 0
    for fid in multi_families:
        extra_tables = len(family_tables[fid]) - 1
        if extra_tables > 0:
            mult = weights.keep_together_multiplier if fid in keep_together_set else 1
            family_cohesion_penalty += extra_tables * weights.family_split_penalty * mult

    table_summaries = [
        TableAssignmentSummary(
            table_id=t.id,
            zone=t.zone,
            capacity=t.capacity,
            seat_units_used=sum(g.seat_units for g in by_table[t.id]),
            wheelchair_count=sum(1 for g in by_table[t.id] if g.needs_wheelchair),
            wheelchair_accessible=t.wheelchair_accessible,
            guest_ids=[g.id for g in by_table[t.id]],
        )
        for t in tables
    ]

    breakdown = ScoreBreakdown(
        status=status,
        solve_time_ms=solve_time_ms,
        total_objective=total_objective,
        hard_constraints_satisfied=status in ("OPTIMAL", "FEASIBLE"),
        total_active_guests=len(active_guests),
        total_seat_units_used=sum(g.seat_units for g in active_guests),
        total_capacity=sum(t.capacity for t in tables),
        elderly_in_warm=elderly_in_warm,
        elderly_in_draughty=elderly_in_draughty,
        elderly_total=elderly_total,
        cold_sensitive_in_warm=cold_in_warm,
        cold_sensitive_in_draughty=cold_in_draughty,
        cold_sensitive_total=cold_total,
        families_kept_together=families_kept_together,
        families_split=families_split,
        total_multi_member_families=len(multi_families),
        guests_unchanged=guests_unchanged,
        guests_moved=guests_moved,
        guests_added=guests_added,
        warm_comfort_score=warm_comfort_score,
        draughty_penalty_score=draughty_penalty_score,
        family_cohesion_penalty=family_cohesion_penalty,
        stability_score=stability_score,
        weights_used=weights,
    )

    return assignments, table_summaries, breakdown
