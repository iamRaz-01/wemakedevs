import React, { useMemo, useState } from "react";
import { Accessibility, AlertCircle, Ban, CheckCircle2, HelpCircle, Pin, Thermometer } from "lucide-react";
import type { GuestAssignment, SeatingPlan, WeddingEvent } from "../types";

interface ConstraintsPanelProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  familyNames: Map<string, string>;
  onSelectGuest: (guestId: string) => void;
  onAddSeparation: (guestAId: string, guestBId: string) => void;
  onUnpinGuest: (guestId: string) => void;
}

const MUST_HAVE_TIP =
  "Must-haves can never be broken, such as table capacities, wheelchair access, and keeping specific pairs apart.";
const NICE_TO_HAVE_TIP =
  "Nice-to-haves guide the best comfort trade-off—like warm seats for elders and sitting with family—when warm tables are scarce.";

export const ConstraintsPanel: React.FC<ConstraintsPanelProps> = ({
  event,
  plan,
  familyNames,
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
  const warmCapacity = event.tables
    .filter((t) => t.zone === "warm")
    .reduce((sum, t) => sum + t.capacity, 0);

  return (
    <section className="flex flex-col gap-lg">
      {/* One-sentence tooltip explanation cards for Must-have & Nice-to-have */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
        <div
          title={MUST_HAVE_TIP}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-md shadow-md flex items-start gap-sm"
        >
          <HelpCircle className="w-4 h-4 text-light-primary shrink-0 mt-1" aria-hidden="true" />
          <div className="text-body-sm text-light-on-surface-variant">
            <strong className="text-light-on-surface font-semibold">Must-have:</strong> {MUST_HAVE_TIP}
          </div>
        </div>
        <div
          title={NICE_TO_HAVE_TIP}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-md shadow-md flex items-start gap-sm"
        >
          <HelpCircle className="w-4 h-4 text-light-primary shrink-0 mt-1" aria-hidden="true" />
          <div className="text-body-sm text-light-on-surface-variant">
            <strong className="text-light-on-surface font-semibold">Nice-to-have:</strong> {NICE_TO_HAVE_TIP}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-lg items-stretch pt-xs">
        <datalist id="guest-name-options">
          {event.guests.map((g) => (
            <option key={g.guestId} value={g.name}>
              {familyNames.get(g.familyId) ?? g.familyId}
            </option>
          ))}
        </datalist>

        {/* Card 1: Keep-Apart Rules (slightly tilted note card + washi tape, flat <640px) */}
        <article className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg pt-xl shadow-md sm:-rotate-[0.7deg] sm:hover:rotate-0 transition-transform flex flex-col justify-between gap-md">
          <span
            aria-hidden="true"
            className="washi-tape absolute -top-2 left-10 rounded-sm -rotate-2"
          />
          <div className="flex flex-col gap-md">
            <header className="flex items-center justify-between gap-sm">
              <div>
                <h2
                  title={MUST_HAVE_TIP}
                  className="inline-flex items-center gap-xs font-headline text-headline-md text-light-on-surface"
                >
                  <span>Keep-apart guests</span>
                  <span className="sticker-chip px-sm py-0.5 bg-light-surface-container text-light-on-surface text-label-sm">
                    Must-have
                  </span>
                </h2>
                <p className="text-body-sm text-light-on-surface-variant">
                  Pairs of guests who must never share a banquet table
                </p>
              </div>
              <Ban className="w-5 h-5 text-rose shrink-0" aria-hidden="true" />
            </header>

            <div className="flex flex-col gap-sm">
              {separationPairs.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-variant">
                  No keep-apart pairs set for this reception.
                </p>
              ) : (
                separationPairs.map((pair) => {
                  const ga = guestById.get(pair.a);
                  const gb = guestById.get(pair.b);
                  return (
                    <div
                      key={`${pair.a}-${pair.b}`}
                      className="flex items-center justify-between gap-md bg-light-surface-container-low rounded-lg p-md"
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
                        className={`sticker-chip inline-flex items-center gap-xs px-sm py-xs font-label text-label-sm ${
                          pair.sameTable
                            ? "bg-rose-soft border-rose text-rose"
                            : "bg-light-surface-container-lowest text-light-on-surface"
                        }`}
                      >
                        {!pair.sameTable && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                        )}
                        {pair.sameTable ? "Same table" : "Apart"}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="pt-md border-t border-light-outline-variant flex flex-col gap-sm"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Add a keep-apart pair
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
              className="self-start px-md py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
            >
              Keep apart &amp; reshuffle
            </button>
          </form>
        </article>

        {/* Card 2: Wheelchair Access */}
        <article className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg pt-xl shadow-md sm:rotate-[0.7deg] sm:hover:rotate-0 transition-transform flex flex-col gap-md">
          <span
            aria-hidden="true"
            className="washi-tape washi-tape-sage absolute -top-2 right-10 rounded-sm rotate-2"
          />
          <header className="flex items-center justify-between gap-sm">
            <div>
              <h2
                title={MUST_HAVE_TIP}
                className="inline-flex items-center gap-xs font-headline text-headline-sm text-light-on-surface"
              >
                <span>Wheelchair access ({wheelchairGuests.length})</span>
                <span className="sticker-chip px-sm py-0.5 bg-light-surface-container text-light-on-surface text-label-sm">
                  Must-have
                </span>
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                2 seats saved per guest at wheelchair-accessible tables
              </p>
            </div>
            <Accessibility className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
          </header>

          <div className="flex flex-col gap-xs max-h-72 overflow-y-auto pr-xs scrollbar-thin">
            {wheelchairGuests.map((g) => {
              const assign = assignmentByGuest.get(g.guestId);
              const t = assign ? tableById.get(assign.tableId) : undefined;
              const ok = Boolean(t?.wheelchairAccessible);
              return (
                <div
                  key={g.guestId}
                  className="flex items-center justify-between gap-sm px-md py-sm rounded-lg bg-light-surface-container-low"
                >
                  <button
                    type="button"
                    onClick={() => onSelectGuest(g.guestId)}
                    className="text-left text-body-sm font-medium text-light-on-surface hover:text-light-primary"
                  >
                    {g.name}
                  </button>
                  <div className="flex items-center gap-sm">
                    <span className="text-body-sm text-light-on-surface-variant tabular-nums">
                      {t?.tableId ?? "—"} · {t?.zone ?? "—"}
                    </span>
                    {ok ? (
                      <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-light-error" aria-hidden="true" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* Card 3: Warmth & Door Comfort */}
        <article className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg pt-xl shadow-md sm:rotate-[0.6deg] sm:hover:rotate-0 transition-transform flex flex-col gap-md">
          <span
            aria-hidden="true"
            className="washi-tape absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm -rotate-1"
          />
          <header className="flex items-center justify-between gap-sm">
            <div>
              <h2
                title={NICE_TO_HAVE_TIP}
                className="inline-flex items-center gap-xs font-headline text-headline-sm text-light-on-surface"
              >
                <span>Warmth &amp; door comfort</span>
                <span className="sticker-chip px-sm py-0.5 bg-warm-zone-container text-light-on-surface text-label-sm">
                  Nice-to-have
                </span>
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Tucking elders away from cold doorways and close to heaters
              </p>
            </div>
            <Thermometer className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
          </header>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-[18px] p-md flex flex-col gap-xs">
              <span className="inline-flex items-center gap-xs font-label text-label-sm text-light-on-surface">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                Away from cold doors
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {plan.metrics.noDraughtProtected} / {Math.max(plan.metrics.noDraughtProtected, elderCount)} elders
              </p>
              <p className="text-body-sm text-light-on-surface-variant">Kept clear of draughty doorways</p>
            </div>
            <div className="bg-warm-zone-container/45 border border-light-outline-variant rounded-[18px] p-md flex flex-col gap-xs">
              <span className="font-label text-label-sm text-light-on-surface">
                Warm seats filled
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {plan.metrics.warmRequestsSatisfied} / {warmCapacity} warm seats
              </p>
              <p className="text-body-sm text-light-on-surface-variant">
                Out of {plan.metrics.warmRequestsTotal} warm requests
              </p>
            </div>
          </div>
        </article>

        {/* Card 4: Locked Seats */}
        <article className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg pt-xl shadow-md sm:-rotate-[0.6deg] sm:hover:rotate-0 transition-transform flex flex-col gap-md">
          <span
            aria-hidden="true"
            className="washi-tape washi-tape-sage absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm rotate-1"
          />
          <header className="flex items-center justify-between gap-sm">
            <div>
              <h2
                title={MUST_HAVE_TIP}
                className="inline-flex items-center gap-xs font-headline text-headline-sm text-light-on-surface"
              >
                <span>Locked seats</span>
                <span className="sticker-chip px-sm py-0.5 bg-light-surface-container text-light-on-surface text-label-sm">
                  Must-have
                </span>
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Guests pinned by hand to a chosen table
              </p>
            </div>
            <Pin className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
          </header>

          <div className="flex flex-col gap-xs">
            {pinnedGuests.length === 0 ? (
              <p className="text-body-sm text-light-on-surface-variant">
                No guests are locked by hand right now.
              </p>
            ) : (
              pinnedGuests.map((g) => (
                <div
                  key={g.guestId}
                  className="flex items-center justify-between gap-sm px-md py-sm rounded-lg bg-light-surface-container-low"
                >
                  <button
                    type="button"
                    onClick={() => onSelectGuest(g.guestId)}
                    className="text-left text-body-sm font-medium text-light-on-surface hover:text-light-primary"
                  >
                    {g.name} &rarr; <span className="font-semibold">{g.pinnedTableId}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnpinGuest(g.guestId)}
                    className="sticker-chip px-sm py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
                  >
                    Unlock
                  </button>
                </div>
              ))
            )}
          </div>
        </article>
      </div>
    </section>
  );
};
