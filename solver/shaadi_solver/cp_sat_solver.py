from __future__ import annotations

from collections import defaultdict
import time
from ortools.sat.python import cp_model

from .explanations import build_score_breakdown
from .models import (
    Guest,
    ScoreBreakdown,
    SolveRequest,
    SolveResult,
    SolveStatus,
    Table,
)


_STATUS_MAP: dict[int, SolveStatus] = {
    cp_model.OPTIMAL: "OPTIMAL",
    cp_model.FEASIBLE: "FEASIBLE",
    cp_model.INFEASIBLE: "INFEASIBLE",
    cp_model.MODEL_INVALID: "MODEL_INVALID",
    cp_model.UNKNOWN: "UNKNOWN",
}


def _diagnose_preflight(
    active_guests: list[Guest],
    tables: list[Table],
    request: SolveRequest,
) -> list[str]:
    """Detect obvious hard-constraint infeasibility before invoking CP-SAT."""
    conflicts: list[str] = []
    if not active_guests:
        return conflicts
    if not tables:
        return ["No tables available to seat active guests."]

    total_units = sum(g.seat_units for g in active_guests)
    total_cap = sum(t.capacity for t in tables)
    if total_units > total_cap:
        conflicts.append(
            f"Required seat-units ({total_units}) exceed total table capacity ({total_cap})."
        )

    wc_guests = [g for g in active_guests if g.needs_wheelchair]
    accessible_tables = [t for t in tables if t.wheelchair_accessible and t.capacity >= 2]
    max_wc_slots = sum(min(t.effective_max_wheelchairs, t.capacity // 2) for t in accessible_tables)
    if len(wc_guests) > max_wc_slots:
        conflicts.append(
            f"Wheelchair guests ({len(wc_guests)}) exceed accessible wheelchair capacity ({max_wc_slots})."
        )

    table_by_id = {t.id: t for t in tables}
    guest_by_id = {g.id: g for g in active_guests}

    for g in active_guests:
        if g.pinned_table_id is not None:
            t = table_by_id.get(g.pinned_table_id)
            if t is None:
                conflicts.append(f"Guest {g.id} pinned to unknown table {g.pinned_table_id}.")
            elif g.needs_wheelchair and (not t.wheelchair_accessible or t.capacity < 2):
                conflicts.append(
                    f"Wheelchair guest {g.id} pinned to non-accessible or undersized table {t.id}."
                )

    for u_id, v_id in request.constraints.separate_pairs:
        if u_id in guest_by_id and v_id in guest_by_id:
            u = guest_by_id[u_id]
            v = guest_by_id[v_id]
            if u.pinned_table_id and u.pinned_table_id == v.pinned_table_id:
                conflicts.append(
                    f"Separated guests {u_id} and {v_id} are both pinned to {u.pinned_table_id}."
                )
            elif len(tables) < 2:
                conflicts.append(
                    f"Separated guests {u_id} and {v_id} require at least 2 tables."
                )

    return conflicts


def _infeasible_result(
    active_guests: list[Guest],
    tables: list[Table],
    request: SolveRequest,
    solve_time_ms: int,
    conflicts: list[str],
    status: SolveStatus = "INFEASIBLE",
) -> SolveResult:
    """Construct a structured result when no valid seating plan exists."""
    weights = request.weights
    elderly_total = sum(1 for g in active_guests if g.is_elderly(weights.elderly_age_threshold))
    cold_total = sum(1 for g in active_guests if g.cold_sensitive)
    fam_counts: dict[str, int] = defaultdict(int)
    for g in active_guests:
        fam_counts[g.family_id] += 1
    multi_fams = sum(1 for c in fam_counts.values() if c >= 2)

    breakdown = ScoreBreakdown(
        status=status,
        solve_time_ms=solve_time_ms,
        total_objective=0,
        hard_constraints_satisfied=False,
        total_active_guests=len(active_guests),
        total_seat_units_used=sum(g.seat_units for g in active_guests),
        total_capacity=sum(t.capacity for t in tables),
        elderly_in_warm=0,
        elderly_in_draughty=0,
        elderly_total=elderly_total,
        cold_sensitive_in_warm=0,
        cold_sensitive_in_draughty=0,
        cold_sensitive_total=cold_total,
        families_kept_together=0,
        families_split=0,
        total_multi_member_families=multi_fams,
        guests_unchanged=0,
        guests_moved=0,
        guests_added=0,
        warm_comfort_score=0,
        draughty_penalty_score=0,
        family_cohesion_penalty=0,
        stability_score=0,
        weights_used=weights,
    )
    return SolveResult(
        status=status,
        assignments=[],
        table_summaries=[],
        score_breakdown=breakdown,
        conflict_reasons=conflicts,
    )


def _build_greedy_hint(
    active_guests: list[Guest],
    tables: list[Table],
    request: SolveRequest,
) -> dict[int, int]:
    """Build a fast greedy feasible placement hint (guest_idx -> table_idx)."""
    table_idx_by_id = {t.id: idx for idx, t in enumerate(tables)}
    guest_idx_by_id = {g.id: idx for idx, g in enumerate(active_guests)}

    # Adjacency for separation pairs
    avoid_map: dict[int, set[int]] = defaultdict(set)
    for u_id, v_id in request.constraints.separate_pairs:
        u_idx = guest_idx_by_id.get(u_id)
        v_idx = guest_idx_by_id.get(v_id)
        if u_idx is not None and v_idx is not None and u_idx != v_idx:
            avoid_map[u_idx].add(v_idx)
            avoid_map[v_idx].add(u_idx)

    used_units = [0] * len(tables)
    wc_used = [0] * len(tables)
    seated_at: list[set[int]] = [set() for _ in tables]
    hint: dict[int, int] = {}

    # 1. Place pinned guests first
    for g_idx, g in enumerate(active_guests):
        if g.pinned_table_id is not None and g.pinned_table_id in table_idx_by_id:
            t_idx = table_idx_by_id[g.pinned_table_id]
            t = tables[t_idx]
            if (
                used_units[t_idx] + g.seat_units <= t.capacity
                and (not g.needs_wheelchair or (t.wheelchair_accessible and wc_used[t_idx] + 1 <= t.effective_max_wheelchairs))
                and not (avoid_map[g_idx] & seated_at[t_idx])
            ):
                hint[g_idx] = t_idx
                used_units[t_idx] += g.seat_units
                if g.needs_wheelchair:
                    wc_used[t_idx] += 1
                seated_at[t_idx].add(g_idx)

    # 2. Group remaining unpinned guests by family (splitting if internal conflict)
    fam_buckets: dict[str, list[int]] = defaultdict(list)
    for g_idx, g in enumerate(active_guests):
        if g_idx not in hint:
            fam_buckets[g.family_id].append(g_idx)

    units_to_place: list[list[int]] = []
    for members in fam_buckets.values():
        # Split only if an internal avoid conflict exists
        subgroups: list[list[int]] = []
        for g_idx in members:
            placed = False
            for sg in subgroups:
                if not any(other in avoid_map[g_idx] for other in sg):
                    sg.append(g_idx)
                    placed = True
                    break
            if not placed:
                subgroups.append([g_idx])
        units_to_place.extend(subgroups)

    thresh = request.weights.elderly_age_threshold
    units_to_place.sort(
        key=lambda sg: (
            sum(1 for i in sg if active_guests[i].needs_wheelchair),
            sum(1 for i in sg if active_guests[i].is_elderly(thresh)),
            sum(1 for i in sg if active_guests[i].cold_sensitive),
            sum(active_guests[i].seat_units for i in sg),
        ),
        reverse=True,
    )

    zone_rank = {"warm": 2, "neutral": 1, "draughty": 0}

    def can_fit_all(sg: list[int], t_idx: int) -> bool:
        t = tables[t_idx]
        need_u = sum(active_guests[i].seat_units for i in sg)
        need_wc = sum(1 for i in sg if active_guests[i].needs_wheelchair)
        if used_units[t_idx] + need_u > t.capacity:
            return False
        if need_wc > 0 and (not t.wheelchair_accessible or wc_used[t_idx] + need_wc > t.effective_max_wheelchairs):
            return False
        if any(avoid_map[i] & seated_at[t_idx] for i in sg):
            return False
        return True

    for sg in units_to_place:
        need_wc = any(active_guests[i].needs_wheelchair for i in sg)
        need_warm = any(active_guests[i].is_elderly(thresh) or active_guests[i].cold_sensitive for i in sg)

        best_t = None
        best_score = -10**9
        for t_idx, t in enumerate(tables):
            if not can_fit_all(sg, t_idx):
                continue
            sc = zone_rank[t.zone] * (100 if need_warm else 10)
            # Keep non-wheelchair groups off accessible tables when possible
            if not need_wc and t.wheelchair_accessible:
                sc -= 25
            # Prefer tighter packing so larger families still find empty tables
            sc += used_units[t_idx]
            if sc > best_score:
                best_score = sc
                best_t = t_idx

        if best_t is not None:
            for i in sg:
                hint[i] = best_t
                used_units[best_t] += active_guests[i].seat_units
                if active_guests[i].needs_wheelchair:
                    wc_used[best_t] += 1
                seated_at[best_t].add(i)
        else:
            # Fallback: place member by member if whole family couldn't fit
            for i in sg:
                g = active_guests[i]
                best_m_t = None
                best_m_sc = -10**9
                for t_idx, t in enumerate(tables):
                    if not can_fit_all([i], t_idx):
                        continue
                    sc = zone_rank[t.zone] * (100 if (g.is_elderly(thresh) or g.cold_sensitive) else 10)
                    if not g.needs_wheelchair and t.wheelchair_accessible:
                        sc -= 25
                    sc += used_units[t_idx]
                    if sc > best_m_sc:
                        best_m_sc = sc
                        best_m_t = t_idx
                if best_m_t is not None:
                    hint[i] = best_m_t
                    used_units[best_m_t] += g.seat_units
                    if g.needs_wheelchair:
                        wc_used[best_m_t] += 1
                    seated_at[best_m_t].add(i)

    return hint


def solve_seating(request: SolveRequest) -> SolveResult:
    """Solve wedding seating using Google OR-Tools CP-SAT."""
    start = time.perf_counter()
    active_guests = [g for g in request.guests if g.is_active]
    tables = request.tables
    weights = request.weights

    preflight_conflicts = _diagnose_preflight(active_guests, tables, request)
    if preflight_conflicts:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return _infeasible_result(active_guests, tables, request, elapsed_ms, preflight_conflicts)

    if not active_guests:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        assignments, summaries, breakdown = build_score_breakdown(
            status="OPTIMAL",
            solve_time_ms=elapsed_ms,
            total_objective=0,
            active_guests=[],
            tables=tables,
            assignment_map={},
            constraints=request.constraints,
            previous_plan=request.previous_plan,
            weights=weights,
        )
        return SolveResult(
            status="OPTIMAL",
            assignments=assignments,
            table_summaries=summaries,
            score_breakdown=breakdown,
        )

    model = cp_model.CpModel()
    table_idx_by_id = {t.id: idx for idx, t in enumerate(tables)}
    guest_idx_by_id = {g.id: idx for idx, g in enumerate(active_guests)}

    # Decision variables x[g_idx, t_idx] restricted to valid tables for guest g
    x: dict[tuple[int, int], cp_model.IntVar] = {}
    allowed_tables: list[list[int]] = [[] for _ in active_guests]
    guests_at_table: list[list[int]] = [[] for _ in tables]

    for g_idx, g in enumerate(active_guests):
        for t_idx, t in enumerate(tables):
            if g.needs_wheelchair and (
                not t.wheelchair_accessible or t.capacity < 2 or t.effective_max_wheelchairs < 1
            ):
                continue
            if g.pinned_table_id is not None and g.pinned_table_id != t.id:
                continue
            var = model.NewBoolVar(f"x_{g_idx}_{t_idx}")
            x[(g_idx, t_idx)] = var
            allowed_tables[g_idx].append(t_idx)
            guests_at_table[t_idx].append(g_idx)

        if not allowed_tables[g_idx]:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return _infeasible_result(
                active_guests,
                tables,
                request,
                elapsed_ms,
                [f"Guest {g.id} has no valid compatible tables."],
            )
        # Hard constraint 1: Each active guest sits at exactly one table
        model.AddExactlyOne(x[(g_idx, t_idx)] for t_idx in allowed_tables[g_idx])

    # Hard constraint 2: Table capacity (wheelchair consumes 2 seat-units) & max wheelchairs
    for t_idx, t in enumerate(tables):
        t_guest_indices = guests_at_table[t_idx]
        if not t_guest_indices:
            continue
        model.Add(
            sum(active_guests[g_idx].seat_units * x[(g_idx, t_idx)] for g_idx in t_guest_indices)
            <= t.capacity
        )
        if t.wheelchair_accessible:
            wc_indices = [
                g_idx for g_idx in t_guest_indices if active_guests[g_idx].needs_wheelchair
            ]
            if wc_indices:
                model.Add(
                    sum(x[(g_idx, t_idx)] for g_idx in wc_indices) <= t.effective_max_wheelchairs
                )

    # Hard constraint 3: Separated pairs never share a table
    for u_id, v_id in request.constraints.separate_pairs:
        u_idx = guest_idx_by_id.get(u_id)
        v_idx = guest_idx_by_id.get(v_id)
        if u_idx is None or v_idx is None or u_idx == v_idx:
            continue
        for t_idx in range(len(tables)):
            xu = x.get((u_idx, t_idx))
            xv = x.get((v_idx, t_idx))
            if xu is not None and xv is not None:
                model.Add(xu + xv <= 1)

    # Objective terms (all integer, maximize)
    objective_terms: list[cp_model.LinearExpr | int] = []
    greedy_hint = _build_greedy_hint(active_guests, tables, request) if request.previous_plan is None else {}

    # Soft constraint 1: Thermal comfort (elderly & cold-sensitive in warm, away from draughty)
    for g_idx, g in enumerate(active_guests):
        elderly = g.is_elderly(weights.elderly_age_threshold)
        for t_idx in allowed_tables[g_idx]:
            zone = tables[t_idx].zone
            coeff = 0
            if zone == "warm":
                if elderly:
                    coeff += weights.elderly_warm_bonus
                if g.cold_sensitive:
                    coeff += weights.cold_sensitive_warm_bonus
            elif zone == "draughty":
                if elderly:
                    coeff -= weights.elderly_draughty_penalty
                if g.cold_sensitive:
                    coeff -= weights.cold_sensitive_draughty_penalty
                if not elderly and not g.cold_sensitive:
                    coeff -= weights.default_draughty_penalty

            if request.previous_plan is not None:
                prev_tid = request.previous_plan.get(g.id)
                if prev_tid == tables[t_idx].id:
                    coeff += weights.stability_keep_bonus
                    model.AddHint(x[(g_idx, t_idx)], 1)
            elif greedy_hint.get(g_idx) == t_idx:
                model.AddHint(x[(g_idx, t_idx)], 1)

            if coeff != 0:
                objective_terms.append(coeff * x[(g_idx, t_idx)])

    # Soft constraint 2: Keep families together (minimize tables used per multi-member family)
    family_groups: dict[str, list[int]] = defaultdict(list)
    for g_idx, g in enumerate(active_guests):
        family_groups[g.family_id].append(g_idx)

    keep_together_set = set(request.constraints.keep_together)
    for fam_id, member_indices in family_groups.items():
        if len(member_indices) < 2:
            continue
        mult = weights.keep_together_multiplier if fam_id in keep_together_set else 1
        split_penalty = weights.family_split_penalty * mult
        if split_penalty == 0:
            continue

        for t_idx in range(len(tables)):
            eligible_members = [g_idx for g_idx in member_indices if (g_idx, t_idx) in x]
            if not eligible_members:
                continue
            fam_used = model.NewBoolVar(f"fam_{fam_id}_{t_idx}")
            for g_idx in eligible_members:
                model.Add(x[(g_idx, t_idx)] <= fam_used)
            model.Add(fam_used <= sum(x[(g_idx, t_idx)] for g_idx in eligible_members))
            if request.previous_plan is None and greedy_hint:
                is_used = any(greedy_hint.get(g_idx) == t_idx for g_idx in eligible_members)
                model.AddHint(fam_used, 1 if is_used else 0)
            objective_terms.append(-split_penalty * fam_used)

    if objective_terms:
        model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = request.timeout_seconds
    solver.parameters.num_search_workers = 8

    raw_status = solver.Solve(model)
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    status = _STATUS_MAP.get(raw_status, "UNKNOWN")

    if status not in ("OPTIMAL", "FEASIBLE"):
        return _infeasible_result(
            active_guests,
            tables,
            request,
            elapsed_ms,
            ["CP-SAT could not find a feasible seating assignment satisfying all hard constraints."],
            status=status,
        )

    assignment_map: dict[str, str] = {}
    for g_idx, g in enumerate(active_guests):
        for t_idx in allowed_tables[g_idx]:
            if solver.BooleanValue(x[(g_idx, t_idx)]):
                assignment_map[g.id] = tables[t_idx].id
                break

    # Compute exact breakdown & consistent total_objective
    _, _, tmp_breakdown = build_score_breakdown(
        status=status,
        solve_time_ms=elapsed_ms,
        total_objective=0,
        active_guests=active_guests,
        tables=tables,
        assignment_map=assignment_map,
        constraints=request.constraints,
        previous_plan=request.previous_plan,
        weights=weights,
    )
    exact_objective = (
        tmp_breakdown.warm_comfort_score
        - tmp_breakdown.draughty_penalty_score
        - tmp_breakdown.family_cohesion_penalty
        + tmp_breakdown.stability_score
    )

    assignments, summaries, breakdown = build_score_breakdown(
        status=status,
        solve_time_ms=elapsed_ms,
        total_objective=exact_objective,
        active_guests=active_guests,
        tables=tables,
        assignment_map=assignment_map,
        constraints=request.constraints,
        previous_plan=request.previous_plan,
        weights=weights,
    )

    return SolveResult(
        status=status,
        assignments=assignments,
        table_summaries=summaries,
        score_breakdown=breakdown,
    )
