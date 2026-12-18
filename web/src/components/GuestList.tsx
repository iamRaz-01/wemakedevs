import React, { useMemo, useState } from "react";
import type {
  GuestAssignment,
  LateRsvpDiffPayload,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
} from "../types";

interface GuestListProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  selectedGuestId: string | null;
  onSelectGuest: (guestId: string) => void;
  onChangeRsvp: (guestId: string, status: RsvpStatus) => void;
  onPinGuest: (guestId: string, tableId: string | null) => void;
}

type GuestFilter = "all" | "wheelchair" | "elder" | "late" | "changed" | "cancelled";

export const GuestList: React.FC<GuestListProps> = ({
  event,
  plan,
  diff,
  selectedGuestId,
  onSelectGuest,
  onChangeRsvp,
  onPinGuest,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GuestFilter>("all");
  const [page, setPage] = useState(1);

  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );
  const movedIds = useMemo(
    () => new Set(diff?.moved.map((m) => m.guestId) ?? []),
    [diff]
  );
  const addedIds = useMemo(
    () => new Set(diff?.added.map((a) => a.guestId) ?? []),
    [diff]
  );

  const q = query.trim().toLowerCase();

  const filteredGuests = useMemo(() => {
    return event.guests.filter((g) => {
      if (filter === "wheelchair" && !g.wheelchair) return false;
      if (filter === "elder" && !g.noDraught && g.role !== "grandparent" && g.role !== "elder") {
        return false;
      }
      if (filter === "late" && g.rsvpStatus !== "late_add") return false;
      if (filter === "changed" && !movedIds.has(g.guestId) && !addedIds.has(g.guestId)) {
        return false;
      }
      if (filter === "cancelled" && g.rsvpStatus !== "cancelled") return false;

      if (!q) return true;
      const assignedTid = assignmentByGuest.get(g.guestId)?.tableId ?? "";
      return (
        g.name.toLowerCase().includes(q) ||
        g.guestId.toLowerCase().includes(q) ||
        g.familyId.toLowerCase().includes(q) ||
        assignedTid.toLowerCase().includes(q)
      );
    });
  }, [event.guests, filter, q, movedIds, addedIds, assignmentByGuest]);

  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(filteredGuests.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const slice = filteredGuests.slice(start, start + pageSize);
  const end = Math.min(filteredGuests.length, start + slice.length);

  return (
    <section className="flex flex-col gap-lg">
      {/* Filter & Search Bar */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md flex flex-wrap items-center justify-between gap-md">
        <div className="flex flex-wrap items-center gap-xs" role="group" aria-label="Guest list filters">
          {(
            [
              ["all", "All"],
              ["wheelchair", "Wheelchair"],
              ["elder", "Elderly / No-Draught"],
              ["late", "Late RSVP"],
              ["changed", "Moved / Added"],
              ["cancelled", "Cancelled"],
            ] as Array<[GuestFilter, string]>
          ).map(([key, label]) => {
            const pressed = filter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={pressed}
                onClick={() => {
                  setFilter(key);
                  setPage(1);
                }}
                className={`px-md py-xs rounded-full font-label text-label-md transition-colors ${
                  pressed
                    ? "bg-light-primary text-light-on-primary"
                    : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[240px] flex-1 sm:flex-initial">
          <span
            className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search guest name, ID, or family..."
            className="w-full pl-9 pr-3 py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
        </div>
      </div>

      {/* Paginated Guest Table */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  Guest
                </th>
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  Family ID
                </th>
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  Needs
                </th>
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  Assigned Table
                </th>
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  RSVP
                </th>
                <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                  Pin Table
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {slice.map((g) => {
                const assignment = assignmentByGuest.get(g.guestId);
                const isSelected = g.guestId === selectedGuestId;
                const isMoved = movedIds.has(g.guestId);
                const isAdded = addedIds.has(g.guestId);

                return (
                  <tr
                    key={g.guestId}
                    onClick={() => onSelectGuest(g.guestId)}
                    className={`cursor-pointer transition-colors duration-state-change ${
                      isSelected
                        ? "bg-light-primary-tint/50"
                        : "hover:bg-light-surface-container-low"
                    }`}
                  >
                    <td className="px-md py-sm">
                      <div className="flex items-center gap-xs">
                        <span className="font-medium text-body-md text-light-on-surface">
                          {g.name}
                        </span>
                        {isAdded && (
                          <span className="px-xs rounded-sm bg-light-secondary text-light-on-secondary font-label text-label-sm">
                            New
                          </span>
                        )}
                        {isMoved && (
                          <span className="px-xs rounded-sm bg-warning-container text-on-warning-container font-label text-label-sm">
                            Moved
                          </span>
                        )}
                      </div>
                      <span className="text-body-sm text-light-on-surface-variant font-mono capitalize">
                        {g.guestId} &middot; {g.side} &middot; {g.role}
                      </span>
                    </td>

                    <td className="px-md py-sm font-mono text-mono-sm text-light-on-surface-variant">
                      {g.familyId}
                    </td>

                    <td className="px-md py-sm">
                      <div className="flex flex-wrap gap-xs">
                        {g.wheelchair && (
                          <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-primary-tint text-light-on-primary-tint font-label text-label-sm">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              accessible
                            </span>
                            Wheelchair
                          </span>
                        )}
                        {g.noDraught && (
                          <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-warm-zone-container text-on-warm-zone-container font-label text-label-sm">
                            No Draught
                          </span>
                        )}
                        {g.avoidGuestIds.length > 0 && (
                          <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                            Conflict
                          </span>
                        )}
                        {!g.wheelchair && !g.noDraught && g.avoidGuestIds.length === 0 && (
                          <span className="text-body-sm text-light-on-surface-variant">&mdash;</span>
                        )}
                      </div>
                    </td>

                    <td className="px-md py-sm">
                      <span className="inline-flex items-center gap-xs font-mono text-mono-md text-light-primary">
                        {g.pinnedTableId && (
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            push_pin
                          </span>
                        )}
                        {g.rsvpStatus === "cancelled" ? "—" : assignment?.tableId ?? "—"}
                      </span>
                    </td>

                    <td className="px-md py-sm" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={g.rsvpStatus}
                        onChange={(e) => onChangeRsvp(g.guestId, e.target.value as RsvpStatus)}
                        className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="late_add">Late RSVP</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>

                    <td className="px-md py-sm" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={g.pinnedTableId ?? ""}
                        disabled={g.rsvpStatus === "cancelled"}
                        onChange={(e) =>
                          onPinGuest(g.guestId, e.target.value ? e.target.value : null)
                        }
                        className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface disabled:opacity-40 focus:outline-none focus:border-light-primary"
                      >
                        <option value="">Auto</option>
                        {event.tables.map((t) => (
                          <option key={t.tableId} value={t.tableId}>
                            {t.tableId}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-lg py-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-md">
          <p className="text-body-sm text-light-on-surface-variant tabular-nums">
            {filteredGuests.length
              ? `Showing ${start + 1}–${end} of ${filteredGuests.length} guests`
              : "No matching guests"}
          </p>
          <div className="flex items-center gap-sm">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-md py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-md py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
