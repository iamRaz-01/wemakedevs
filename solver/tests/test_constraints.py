from __future__ import annotations

from collections import defaultdict
import pytest

from shaadi_solver import (
    Guest,
    PlanChanges,
    PlanSnapshot,
    SolveRequest,
    SolverConstraints,
    Table,
    generate_wedding_dataset,
    resolve_with_changes,
    solve_json,
    solve_seating,
)


def _guest(
    gid: str,
    family_id: str = "F1",
    age: int = 35,
    wheelchair: bool = False,
    cold_sensitive: bool = False,
    rsvp_status: str = "confirmed",
    pinned_table_id: str | None = None,
) -> Guest:
    return Guest(
        id=gid,
        name=f"Guest {gid}",
        family_id=family_id,
        age=age,
        needs_wheelchair=wheelchair,
        cold_sensitive=cold_sensitive,
        rsvp_status=rsvp_status,
        pinned_table_id=pinned_table_id,
    )


def test_hard_capacity_constraint_enforced_and_detects_overflow() -> None:
    """Tables never exceed capacity in seat-units, and over-capacity returns INFEASIBLE."""
    tables = [
        Table(id="T1", capacity=3, zone="neutral", wheelchair_accessible=False),
        Table(id="T2", capacity=3, zone="neutral", wheelchair_accessible=False),
    ]
    guests = [_guest(f"G{i}", family_id=f"F{i % 2}") for i in range(6)]
    res = solve_seating(SolveRequest(guests=guests, tables=tables))
    assert res.status in ("OPTIMAL", "FEASIBLE")
    assert res.score_breakdown.hard_constraints_satisfied is True
    for ts in res.table_summaries:
        assert ts.seat_units_used <= ts.capacity

    # Add 7th active guest -> 7 > 6 capacity -> INFEASIBLE
    guests.append(_guest("G6", family_id="F3"))
    infeasible = solve_seating(SolveRequest(guests=guests, tables=tables))
    assert infeasible.status == "INFEASIBLE"
    assert infeasible.score_breakdown.hard_constraints_satisfied is False
    assert infeasible.conflict_reasons


def test_cancelled_rsvp_guests_excluded_from_capacity() -> None:
    """Cancelled guests do not consume seats or appear in assignments."""
    tables = [Table(id="T1", capacity=2, zone="warm", wheelchair_accessible=False)]
    guests = [
        _guest("G1"),
        _guest("G2"),
        _guest("G3", rsvp_status="cancelled"),
    ]
    res = solve_seating(SolveRequest(guests=guests, tables=tables))
    assert res.status == "OPTIMAL"
    assigned_ids = {a.guest_id for a in res.assignments}
    assert assigned_ids == {"G1", "G2"}


def test_hard_wheelchair_accessible_and_spare_space_required() -> None:
    """Wheelchair guests sit only at accessible tables with 2 seat-units of spare space."""
    tables = [
        Table(id="T_INACCESSIBLE", capacity=10, zone="warm", wheelchair_accessible=False),
        Table(id="T_TOO_SMALL", capacity=1, zone="warm", wheelchair_accessible=True),
        Table(id="T_ACCESSIBLE", capacity=4, zone="neutral", wheelchair_accessible=True),
    ]
    guests = [
        _guest("WC1", family_id="F1", wheelchair=True),
        _guest("G1", family_id="F2"),
        _guest("G2", family_id="F2"),
    ]
    res = solve_seating(SolveRequest(guests=guests, tables=tables))
    assert res.status in ("OPTIMAL", "FEASIBLE")
    wc_assignment = next(a for a in res.assignments if a.guest_id == "WC1")
    assert wc_assignment.table_id == "T_ACCESSIBLE"
    assert wc_assignment.seat_units == 2

    # If T_ACCESSIBLE only has capacity 1, no accessible table has spare space -> INFEASIBLE
    bad_tables = [
        Table(id="T_INACCESSIBLE", capacity=10, zone="warm", wheelchair_accessible=False),
        Table(id="T_ACCESSIBLE_CRAMPED", capacity=1, zone="warm", wheelchair_accessible=True),
    ]
    infeasible = solve_seating(SolveRequest(guests=[_guest("WC1", wheelchair=True)], tables=bad_tables))
    assert infeasible.status == "INFEASIBLE"
    assert infeasible.score_breakdown.hard_constraints_satisfied is False


def test_hard_wheelchair_blocked_when_accessible_table_has_only_one_spare_unit() -> None:
    """A wheelchair user cannot fit into an accessible table with only 1 remaining seat-unit."""
    tables = [
        Table(id="T1", capacity=3, zone="warm", wheelchair_accessible=True),
        Table(id="T2", capacity=2, zone="neutral", wheelchair_accessible=False),
    ]
    # Pin 2 standard guests to T1 (2/3 used -> only 1 spare unit left at T1).
    # WC1 needs 2 units at an accessible table -> impossible!
    guests = [
        _guest("G1", pinned_table_id="T1"),
        _guest("G2", pinned_table_id="T1"),
        _guest("WC1", wheelchair=True),
    ]
    res = solve_seating(SolveRequest(guests=guests, tables=tables))
    assert res.status == "INFEASIBLE"


def test_hard_separated_pairs_never_share_table() -> None:
    """Separated pairs never share a table, even if in the same family."""
    tables = [
        Table(id="T1", capacity=6, zone="warm", wheelchair_accessible=False),
        Table(id="T2", capacity=6, zone="warm", wheelchair_accessible=False),
    ]
    guests = [
        _guest("U1", family_id="SAME_FAM", age=68, cold_sensitive=True),
        _guest("U2", family_id="SAME_FAM", age=67, cold_sensitive=True),
    ]
    constraints = SolverConstraints(separate_pairs=[("U1", "U2")], keep_together=["SAME_FAM"])
    res = solve_seating(SolveRequest(guests=guests, tables=tables, constraints=constraints))
    assert res.status in ("OPTIMAL", "FEASIBLE")
    by_id = {a.guest_id: a.table_id for a in res.assignments}
    assert by_id["U1"] != by_id["U2"]

    # With only 1 table, separating U1 and U2 must be INFEASIBLE
    single_table = [Table(id="T1", capacity=6, zone="warm", wheelchair_accessible=False)]
    infeasible = solve_seating(
        SolveRequest(guests=guests, tables=single_table, constraints=constraints)
    )
    assert infeasible.status == "INFEASIBLE"


def test_soft_warm_zone_preference_and_family_cohesion() -> None:
    """Elderly/cold-sensitive guests take warm tables over younger guests; families stay together."""
    tables = [
        Table(id="T_WARM", capacity=2, zone="warm", wheelchair_accessible=False),
        Table(id="T_DRAUGHTY", capacity=4, zone="draughty", wheelchair_accessible=False),
    ]
    guests = [
        _guest("E1", family_id="F_ELDER", age=75, cold_sensitive=True),
        _guest("E2", family_id="F_ELDER", age=72, cold_sensitive=True),
        _guest("Y1", family_id="F_YOUNG", age=26, cold_sensitive=False),
        _guest("Y2", family_id="F_YOUNG", age=25, cold_sensitive=False),
    ]
    constraints = SolverConstraints(keep_together=["F_ELDER", "F_YOUNG"])
    res = solve_seating(SolveRequest(guests=guests, tables=tables, constraints=constraints))
    assert res.status == "OPTIMAL"
    by_id = {a.guest_id: a.table_id for a in res.assignments}
    assert by_id["E1"] == "T_WARM" and by_id["E2"] == "T_WARM"
    assert by_id["Y1"] == "T_DRAUGHTY" and by_id["Y2"] == "T_DRAUGHTY"
    assert res.score_breakdown.families_kept_together == 2
    assert res.score_breakdown.families_split == 0


def test_late_rsvp_minimizes_changes_from_previous_plan() -> None:
    """Adding a late-RSVP family preserves existing assignments wherever possible."""
    tables = [
        Table(id="T1", capacity=6, zone="warm", wheelchair_accessible=True),
        Table(id="T2", capacity=6, zone="neutral", wheelchair_accessible=True),
        Table(id="T3", capacity=6, zone="neutral", wheelchair_accessible=False),
    ]
    initial_guests = [
        _guest("G1", family_id="F1", age=75, cold_sensitive=True),
        _guest("G2", family_id="F1", age=74, cold_sensitive=True),
        _guest("G3", family_id="F2"),
        _guest("G4", family_id="F2"),
        _guest("G5", family_id="F3"),
        _guest("G6", family_id="F3"),
    ]
    first = solve_seating(
        SolveRequest(
            guests=initial_guests,
            tables=tables,
            constraints=SolverConstraints(keep_together=["F1", "F2", "F3"]),
        )
    )
    prev_plan = {a.guest_id: a.table_id for a in first.assignments}

    late_guests = initial_guests + [
        _guest("L1", family_id="F_LATE", rsvp_status="late_add"),
        _guest("L2", family_id="F_LATE", rsvp_status="late_add"),
        _guest("L3", family_id="F_LATE", rsvp_status="late_add"),
    ]
    second = solve_seating(
        SolveRequest(
            guests=late_guests,
            tables=tables,
            constraints=SolverConstraints(keep_together=["F1", "F2", "F3", "F_LATE"]),
            previous_plan=prev_plan,
        )
    )
    assert second.status in ("OPTIMAL", "FEASIBLE")
    assert second.score_breakdown.guests_unchanged >= 4
    assert second.score_breakdown.guests_added == 3


def test_seeded_400_guest_generator_and_solve_under_10s() -> None:
    """Generator builds realistic 400-guest Indian wedding and CP-SAT solves in <10s."""
    req = generate_wedding_dataset(seed=42)
    assert len(req.guests) == 400

    # Check family sizes 3-8
    fam_sizes: dict[str, int] = defaultdict(int)
    for g in req.guests:
        fam_sizes[g.family_id] += 1
    assert all(3 <= sz <= 8 for sz in fam_sizes.values())

    elderly_count = sum(1 for g in req.guests if g.age >= 65)
    wc_count = sum(1 for g in req.guests if g.needs_wheelchair)
    assert 20 <= elderly_count <= 30
    assert 4 <= wc_count <= 8
    assert ("G011", "G015") in req.constraints.separate_pairs

    # Solve via JSON boundary to verify serialization end-to-end
    raw_result = solve_json(req.model_dump())
    assert raw_result["status"] in ("OPTIMAL", "FEASIBLE")
    breakdown = raw_result["score_breakdown"]
    assert breakdown["hard_constraints_satisfied"] is True
    assert breakdown["solve_time_ms"] < 10_000
    assert breakdown["total_active_guests"] == 400
    assert len(raw_result["assignments"]) == 400
    assert all(a["explanation"] for a in raw_result["assignments"])

    # Independently assert every hard constraint on the 400-guest output
    table_map = {t.id: t for t in req.tables}
    guest_map = {g.id: g for g in req.guests}
    assign_map = {a["guest_id"]: a["table_id"] for a in raw_result["assignments"]}

    assert assign_map["G011"] != assign_map["G015"]

    used_units: dict[str, int] = defaultdict(int)
    wc_per_table: dict[str, int] = defaultdict(int)
    for gid, tid in assign_map.items():
        g = guest_map[gid]
        t = table_map[tid]
        used_units[tid] += g.seat_units
        if g.needs_wheelchair:
            assert t.wheelchair_accessible is True
            wc_per_table[tid] += 1

    for tid, units in used_units.items():
        t = table_map[tid]
        assert units <= t.capacity
        assert wc_per_table[tid] <= t.effective_max_wheelchairs


def test_resolve_with_changes_late_rsvp_returns_diff_and_new_score() -> None:
    """Late RSVP family adds new guests into buffer space with minimal or zero moves."""
    tables = [
        Table(id="T1", capacity=4, zone="warm", wheelchair_accessible=True),
        Table(id="T2", capacity=5, zone="neutral", wheelchair_accessible=True),
    ]
    initial_guests = [
        _guest("G1", family_id="F1", age=74, cold_sensitive=True),
        _guest("G2", family_id="F1", age=72, cold_sensitive=True),
        _guest("G3", family_id="F2"),
        _guest("G4", family_id="F2"),
    ]
    prev = solve_seating(
        SolveRequest(
            guests=initial_guests,
            tables=tables,
            constraints=SolverConstraints(keep_together=["F1", "F2"]),
        )
    )
    assert prev.status == "OPTIMAL"

    # Late family of 3 (1 wheelchair = 4 seat-units total) -> forces F2 (at T1/T2) or fits T2
    changes = PlanChanges(
        add_guests=[
            _guest("L1", family_id="F_LATE", age=70, wheelchair=True, cold_sensitive=True, rsvp_status="late_add"),
            _guest("L2", family_id="F_LATE", age=40, rsvp_status="late_add"),
            _guest("L3", family_id="F_LATE", age=38, rsvp_status="late_add"),
        ]
    )
    resolved = resolve_with_changes(prev, changes)
    assert resolved.status in ("OPTIMAL", "FEASIBLE")
    assert resolved.new_score.hard_constraints_satisfied is True
    assert resolved.new_score.total_active_guests == 7
    assert resolved.diff.added_count == 3
    assert resolved.diff.dropped_count == 0
    assert resolved.diff.unchanged_count + resolved.diff.moved_count == 4
    assert all(a.reason for a in resolved.diff.added)
    assert all(m.reason and m.from_table_id != m.to_table_id for m in resolved.diff.moved)
    assert resolved.previous_score is not None
    assert resolved.score_delta is not None


def test_resolve_with_changes_dropout_keeps_everyone_else_fixed() -> None:
    """Dropping a guest vacates their seat without moving any remaining guests."""
    tables = [
        Table(id="T1", capacity=4, zone="warm", wheelchair_accessible=False),
        Table(id="T2", capacity=4, zone="neutral", wheelchair_accessible=False),
    ]
    guests = [
        _guest("G1", family_id="F1", age=72, cold_sensitive=True),
        _guest("G2", family_id="F1", age=70, cold_sensitive=True),
        _guest("G3", family_id="F2"),
        _guest("G4", family_id="F2"),
    ]
    prev = solve_seating(
        SolveRequest(
            guests=guests,
            tables=tables,
            constraints=SolverConstraints(keep_together=["F1", "F2"]),
        )
    )

    resolved = resolve_with_changes(prev, PlanChanges(drop_guest_ids=["G3"]))
    assert resolved.status in ("OPTIMAL", "FEASIBLE")
    assert resolved.new_score.total_active_guests == 3
    assert resolved.diff.dropped_count == 1
    assert resolved.diff.dropped[0].guest_id == "G3"
    assert "cancelled" in resolved.diff.dropped[0].reason.lower()
    assert resolved.diff.moved_count == 0
    assert resolved.diff.unchanged_count == 3


def test_resolve_with_changes_new_separation_constraint_minimizes_moves() -> None:
    """Adding a separation rule between tablemates moves only one guest and explains why."""
    tables = [
        Table(id="T1", capacity=4, zone="warm", wheelchair_accessible=False),
        Table(id="T2", capacity=4, zone="warm", wheelchair_accessible=False),
    ]
    guests = [
        _guest("G1", family_id="F1", age=75, cold_sensitive=True),
        _guest("G2", family_id="F1", age=73, cold_sensitive=True),
        _guest("G3", family_id="F2", age=71, cold_sensitive=True),
        _guest("G4", family_id="F3"),
    ]
    # Initially F1 (G1, G2) shares T1 (or same table) -> force G1 and G2 to start together
    prev = solve_seating(
        SolveRequest(
            guests=guests,
            tables=tables,
            constraints=SolverConstraints(keep_together=["F1"]),
        )
    )
    prev_map = {a.guest_id: a.table_id for a in prev.assignments}
    assert prev_map["G1"] == prev_map["G2"]

    # Now add a sudden feud between G1 and G2 -> only 1 of them should move!
    resolved = resolve_with_changes(
        prev,
        PlanChanges(add_separate_pairs=[("G1", "G2")], move_penalty=500),
    )
    assert resolved.status in ("OPTIMAL", "FEASIBLE")
    new_map = {a.guest_id: a.table_id for a in resolved.plan.assignments}
    assert new_map["G1"] != new_map["G2"]
    assert resolved.diff.moved_count == 1
    assert resolved.diff.unchanged_count == 3
    move = resolved.diff.moved[0]
    assert "separation" in move.reason.lower()


def test_resolve_with_changes_supports_snapshot_dict_and_400_guest_late_rsvp() -> None:
    """Supports PlanSnapshot dicts and solves a 400-guest late-RSVP shock in <10s."""
    req = generate_wedding_dataset(seed=42)
    prev = solve_seating(req)
    assert prev.status in ("OPTIMAL", "FEASIBLE")

    # Test PlanSnapshot dict round-trip on 400-guest baseline
    snapshot = PlanSnapshot(
        guests=req.guests,
        tables=req.tables,
        constraints=req.constraints,
        assignments={a.guest_id: a.table_id for a in prev.assignments},
        weights=req.weights,
        previous_score=prev.score_breakdown,
    )

    late_family = [
        _guest("G401", family_id="FAM-099", age=74, wheelchair=True, cold_sensitive=True, rsvp_status="late_add"),
        _guest("G402", family_id="FAM-099", age=71, cold_sensitive=True, rsvp_status="late_add"),
        _guest("G403", family_id="FAM-099", age=38, rsvp_status="late_add"),
        _guest("G404", family_id="FAM-099", age=36, rsvp_status="late_add"),
        _guest("G405", family_id="FAM-099", age=10, cold_sensitive=True, rsvp_status="late_add"),
    ]
    resolved = resolve_with_changes(
        snapshot.model_dump(),
        PlanChanges(add_guests=late_family, move_penalty=500),
    )
    assert resolved.status in ("OPTIMAL", "FEASIBLE")
    assert resolved.new_score.hard_constraints_satisfied is True
    assert resolved.new_score.solve_time_ms < 10_000
    assert resolved.new_score.total_active_guests == 405
    assert resolved.diff.added_count == 5
    assert resolved.diff.unchanged_count >= 390

