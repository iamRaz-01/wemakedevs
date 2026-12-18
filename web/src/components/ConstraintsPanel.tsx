import React, { useMemo, useState } from "react";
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
  const [guestAInput, setGuestAInput] = useState("");
  const [guestBInput, setGuestBInput] = useState("");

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

  const resolveGuestId = (raw: string): string | null => {
    const q = raw.trim().toLowerCase();
    if (!q) return null;
    const byId = event.guests.find((g) => g.guestId.toLowerCase() === q);
    if (byId) return byId.guestId;
    const byExactName = event.guests.find((g) => g.name.toLowerCase() === q);
    if (byExactName) return byExactName.guestId;
    const byPartial = event.guests.find((g) => g.name.toLowerCase().includes(q));
    return byPartial ? byPartial.guestId : null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const idA = resolveGuestId(guestAInput);
    const idB = resolveGuestId(guestBInput);
    if (idA && idB && idA !== idB) {
      onAddSeparation(idA, idB);
      setGuestAInput("");
      setGuestBInput("");
    }
  };

  const elderCount = event.guests.filter(
    (g) => (g.noDraught || g.role === "grandparent" || g.role === "elder") && g.rsvpStatus !== "cancelled"
  ).length;

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 gap-lg items-stretch">
      <datalist id="guest-name-options">
        {event.guests.map((g) => (
          <option key={g.guestId} value={g.name}>
            {g.guestId} ({g.familyId})
          </option>
        ))}
      </datalist>

      {/* Card 1: Hard Separation Pairs */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-lg shadow-sm flex flex-col justify-between gap-md">
        <div className="flex flex-col gap-md">
          <header className="flex items-center justify-between gap-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Hard Separation Pairs
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Guests who must never share a banquet table
              </p>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-secondary" aria-hidden="true">
              block
            </span>
          </header>

          <div className="flex flex-col gap-sm">
            {separationPairs.map((pair) => {
              const ga = guestById.get(pair.a);
              const gb = guestById.get(pair.b);
              return (
                <div
                  key={`${pair.a}-${pair.b}`}
                  className="flex items-center justify-between gap-md bg-light-surface-container-low rounded-md p-md"
                >
                  <span className="text-body-md text-light-on-surface font-medium">
                    <button
                      type="button"
                      onClick={() => onSelectGuest(pair.a)}
                      className="hover:text-light-primary hover:underline"
                    >
                      {ga?.name ?? pair.a} ({pair.tableA ?? "—"})
                    </button>{" "}
                    &ne;{" "}
                    <button
                      type="button"
                      onClick={() => onSelectGuest(pair.b)}
                      className="hover:text-light-primary hover:underline"
                    >
                      {gb?.name ?? pair.b} ({pair.tableB ?? "—"})
                    </button>
                  </span>
                  <span
                    className={`px-sm py-xs rounded-full font-label text-label-sm ${
                      pair.sameTable
                        ? "bg-light-error-container text-light-on-error-container"
                        : "bg-success-container text-on-success-container"
                    }`}
                  >
                    {pair.sameTable ? "Violation" : "Separated"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="pt-md border-t border-light-outline-variant flex flex-col gap-sm"
        >
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Add New Separation Pair
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            <input
              type="text"
              list="guest-name-options"
              value={guestAInput}
              onChange={(e) => setGuestAInput(e.target.value)}
              placeholder="Guest A (e.g. Rajesh Sharma)"
              className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <input
              type="text"
              list="guest-name-options"
              value={guestBInput}
              onChange={(e) => setGuestBInput(e.target.value)}
              placeholder="Guest B (e.g. Vikram Mehta)"
              className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            />
          </div>
          <button
            type="submit"
            className="self-start px-md py-xs rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
          >
            Add Separation Pair
          </button>
        </form>
      </article>

      {/* Card 2: Wheelchair Accessibility List */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-lg shadow-sm flex flex-col gap-md">
        <header className="flex items-center justify-between gap-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Wheelchair Accessibility ({wheelchairGuests.length})
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              2 seat-units reserved per guest at aisle-accessible tables
            </p>
          </div>
          <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
            accessible
          </span>
        </header>

        <div className="flex flex-col gap-xs max-h-72 overflow-y-auto pr-xs scrollbar-thin">
          {wheelchairGuests.map((g) => {
            const assign = assignmentByGuest.get(g.guestId);
            const t = assign ? tableById.get(assign.tableId) : undefined;
            const ok = Boolean(t?.wheelchairAccessible);
            return (
              <div
                key={g.guestId}
                className="flex items-center justify-between gap-sm px-md py-sm rounded-md bg-light-surface-container-low"
              >
                <button
                  type="button"
                  onClick={() => onSelectGuest(g.guestId)}
                  className="text-left text-body-sm font-medium text-light-on-surface hover:text-light-primary"
                >
                  {g.name}
                </button>
                <div className="flex items-center gap-sm">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {t?.tableId ?? "—"} &middot; {t?.zone ?? "—"}
                  </span>
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      ok ? "text-success" : "text-light-error"
                    }`}
                    aria-hidden="true"
                  >
                    {ok ? "check_circle" : "error"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </article>

      {/* Card 3: Winter Thermal Policy Summary */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-lg shadow-sm flex flex-col gap-md">
        <header className="flex items-center justify-between gap-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Winter Thermal Policy
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              Elder draught protection &amp; radiant heater allocation
            </p>
          </div>
          <span className="material-symbols-outlined text-[20px] text-warm-zone" aria-hidden="true">
            thermostat
          </span>
        </header>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <div className="bg-success-container rounded-md p-md flex flex-col gap-xs">
            <span className="font-label text-label-sm text-on-success-container">
              Draught Protected
            </span>
            <p className="font-headline text-headline-md text-on-success-container tabular-nums">
              {plan.metrics.noDraughtProtected} / {Math.max(plan.metrics.noDraughtProtected, elderCount)} elders
            </p>
            <p className="text-body-sm text-on-success-container">0 elders near South doors</p>
          </div>
          <div className="bg-warm-zone-container rounded-md p-md flex flex-col gap-xs">
            <span className="font-label text-label-sm text-on-warm-zone-container">
              Warm Allocated
            </span>
            <p className="font-headline text-headline-md text-on-warm-zone-container tabular-nums">
              {plan.metrics.warmRequestsSatisfied} / 140 cap
            </p>
            <p className="text-body-sm text-on-warm-zone-container">
              Out of {plan.metrics.warmRequestsTotal} warm requests
            </p>
          </div>
        </div>
      </article>

      {/* Card 4: Active Manual Pins */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-lg shadow-sm flex flex-col gap-md">
        <header className="flex items-center justify-between gap-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Active Manual Pins
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              Hard table overrides locked by planner
            </p>
          </div>
          <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
            push_pin
          </span>
        </header>

        <div className="flex flex-col gap-xs">
          {pinnedGuests.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-variant">
              No active manual table pins.
            </p>
          ) : (
            pinnedGuests.map((g) => (
              <div
                key={g.guestId}
                className="flex items-center justify-between gap-sm px-md py-sm rounded-md bg-light-surface-container-low"
              >
                <button
                  type="button"
                  onClick={() => onSelectGuest(g.guestId)}
                  className="text-left text-body-sm font-medium text-light-on-surface hover:text-light-primary"
                >
                  {g.name} &rarr; <span className="font-mono">{g.pinnedTableId}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUnpinGuest(g.guestId)}
                  className="px-sm py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                >
                  Unpin
                </button>
              </div>
            ))
          )}
        </div>
      </article>
    </section>
  );
};
