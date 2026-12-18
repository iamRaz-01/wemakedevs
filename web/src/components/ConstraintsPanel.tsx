import React, { useMemo, useState } from "react";
import {
  Accessibility,
  CheckCircle2,
  Flame,
  Pin,
  Plus,
  ShieldAlert,
  Wind,
  Zap,
} from "lucide-react";
import type { GuestAssignment, SeatingPlan, WeddingEvent } from "../types";

interface ConstraintsPanelProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  onSelectGuest: (guestId: string) => void;
  onAddSeparation: (guestAId: string, guestBId: string) => void;
  onUnpinGuest: (guestId: string) => void;
}

export const ConstraintsPanel: React.FC<ConstraintsPanelProps> = ({
  event,
  plan,
  onSelectGuest,
  onAddSeparation,
  onUnpinGuest,
}) => {
  const [guestA, setGuestA] = useState("G011");
  const [guestB, setGuestB] = useState("G015");

  const guestById = useMemo(
    () => new Map(event.guests.map((g) => [g.guestId, g])),
    [event.guests]
  );
  const tableById = useMemo(
    () => new Map(event.tables.map((t) => [t.tableId, t])),
    [event.tables]
  );
  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );

  const separationPairs = useMemo(() => {
    const seen = new Set<string>();
    const pairs: Array<{
      a: string;
      b: string;
      sameTable: boolean;
      tableA?: string;
      tableB?: string;
    }> = [];
    for (const g of event.guests) {
      for (const otherId of g.avoidGuestIds) {
        const key = [g.guestId, otherId].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        const ta = assignmentByGuest.get(g.guestId)?.tableId;
        const tb = assignmentByGuest.get(otherId)?.tableId;
        pairs.push({
          a: g.guestId,
          b: otherId,
          sameTable: Boolean(ta && tb && ta === tb),
          tableA: ta,
          tableB: tb,
        });
      }
    }
    return pairs;
  }, [event.guests, assignmentByGuest]);

  const wheelchairGuests = useMemo(
    () => event.guests.filter((g) => g.wheelchair && g.rsvpStatus !== "cancelled"),
    [event.guests]
  );

  const pinnedGuests = useMemo(
    () => event.guests.filter((g) => g.pinnedTableId !== null),
    [event.guests]
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Separation Rules */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_3px_rgba(43,6,16,0.05)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-rose-500" />
            <h3 className="font-display text-base font-bold text-maroon-900">
              Separated Pairs
            </h3>
          </div>
          <span className="text-xs font-medium text-stone-500">
            {separationPairs.length} active
          </span>
        </div>
        <p className="mt-1 text-xs text-stone-600">
          Hard constraint keeping feuding guests at different tables.
        </p>

        <div className="mt-4 space-y-2">
          {separationPairs.map((pair) => {
            const ga = guestById.get(pair.a);
            const gb = guestById.get(pair.b);
            return (
              <div
                key={`${pair.a}-${pair.b}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  pair.sameTable
                    ? "border-rose-200 bg-rose-50"
                    : "border-stone-200 bg-ivory"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectGuest(pair.a)}
                    className="font-semibold text-maroon-900 hover:underline"
                  >
                    {ga?.name ?? pair.a} ({pair.tableA ?? "—"})
                  </button>
                  <span className="text-stone-400">&ne;</span>
                  <button
                    type="button"
                    onClick={() => onSelectGuest(pair.b)}
                    className="font-semibold text-maroon-900 hover:underline"
                  >
                    {gb?.name ?? pair.b} ({pair.tableB ?? "—"})
                  </button>
                </div>

                {pair.sameTable ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5" /> Violation
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Separated
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 border-t border-stone-100 pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Add Pair
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              value={guestA}
              onChange={(e) => setGuestA(e.target.value)}
              className="max-w-[175px] rounded-lg border border-stone-200 bg-ivory px-2.5 py-1.5 text-xs text-stone-800"
            >
              {event.guests.slice(0, 60).map((g) => (
                <option key={g.guestId} value={g.guestId}>
                  {g.guestId}: {g.name}
                </option>
              ))}
            </select>
            <span className="text-xs text-stone-500">&ne;</span>
            <select
              value={guestB}
              onChange={(e) => setGuestB(e.target.value)}
              className="max-w-[175px] rounded-lg border border-stone-200 bg-ivory px-2.5 py-1.5 text-xs text-stone-800"
            >
              {event.guests.slice(0, 60).map((g) => (
                <option key={g.guestId} value={g.guestId}>
                  {g.guestId}: {g.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAddSeparation(guestA, guestB)}
              className="inline-flex items-center gap-1 rounded-lg bg-maroon-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-maroon-800"
            >
              <Plus className="h-3.5 w-3.5 text-gold-300" /> Add
            </button>
          </div>
        </div>
      </div>

      {/* Wheelchair Accessibility */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_3px_rgba(43,6,16,0.05)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Accessibility className="h-4 w-4 text-maroon-800" />
            <h3 className="font-display text-base font-bold text-maroon-900">
              Wheelchair Accessibility
            </h3>
          </div>
          <span className="text-xs font-medium text-stone-500">
            {wheelchairGuests.length} guests &middot; 2u
          </span>
        </div>
        <p className="mt-1 text-xs text-stone-600">
          Seated only at wide-aisle accessible tables with clearance space reserved.
        </p>

        <div className="mt-4 max-h-[260px] space-y-1.5 overflow-auto pr-1 scrollbar-thin">
          {wheelchairGuests.map((g) => {
            const assign = assignmentByGuest.get(g.guestId);
            const table = assign ? tableById.get(assign.tableId) : undefined;
            const ok = Boolean(table?.wheelchairAccessible);
            return (
              <button
                key={g.guestId}
                type="button"
                onClick={() => onSelectGuest(g.guestId)}
                className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-ivory/70 px-3.5 py-2 text-left text-xs transition hover:border-maroon-300"
              >
                <div>
                  <span className="font-medium text-stone-900">{g.name}</span>{" "}
                  <span className="font-mono text-[10px] text-stone-500">{g.familyId}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-stone-700">
                    {table?.tableId ?? "—"} &middot; {table?.zone ?? "—"}
                  </span>
                  {ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Winter Comfort */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_3px_rgba(43,6,16,0.05)]">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-600" />
          <h3 className="font-display text-base font-bold text-maroon-900">
            Winter Thermal Policy
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3.5">
            <div className="flex items-center gap-1.5 font-semibold text-sky-900">
              <Wind className="h-3.5 w-3.5" /> Draught Protected
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-stone-900">
              {plan.metrics.noDraughtProtected}
            </div>
            <p className="mt-0.5 text-[11px] text-stone-600">Kept clear of south doors</p>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-900">
              <Flame className="h-3.5 w-3.5" /> Warm Allocated
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-stone-900">
              {plan.metrics.warmRequestsSatisfied}
              <span className="text-sm font-normal text-stone-500">
                {" "}
                / {plan.metrics.warmRequestsTotal}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-stone-600">Elders prioritized first</p>
          </div>
        </div>
      </div>

      {/* Manual Pins */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_3px_rgba(43,6,16,0.05)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pin className="h-4 w-4 text-gold-600" />
            <h3 className="font-display text-base font-bold text-maroon-900">Manual Pins</h3>
          </div>
          <span className="text-xs font-medium text-stone-500">{pinnedGuests.length} pinned</span>
        </div>
        {pinnedGuests.length === 0 ? (
          <p className="mt-4 py-4 text-center text-xs text-stone-500">
            No manual table pins active.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {pinnedGuests.map((g) => (
              <div
                key={g.guestId}
                className="flex items-center justify-between rounded-xl border border-gold-300 bg-gold-50 px-3.5 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onSelectGuest(g.guestId)}
                  className="font-semibold text-maroon-900"
                >
                  {g.name} &rarr; {g.pinnedTableId}
                </button>
                <button
                  type="button"
                  onClick={() => onUnpinGuest(g.guestId)}
                  className="text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  Unpin
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
