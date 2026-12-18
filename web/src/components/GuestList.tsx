import React, { useMemo, useState } from "react";
import { Accessibility, Flame, Pin, Search, Wind, Zap } from "lucide-react";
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

type GuestFilter = "all" | "wheelchair" | "nodraught" | "late_add" | "moved" | "cancelled";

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
      if (filter === "nodraught" && !g.noDraught) return false;
      if (filter === "late_add" && g.rsvpStatus !== "late_add") return false;
      if (filter === "moved" && !movedIds.has(g.guestId) && !addedIds.has(g.guestId)) return false;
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

  return (
    <div className="space-y-4">
      {/* Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", `All (${event.guests.length})`],
              ["wheelchair", "Wheelchair"],
              ["nodraught", "Elderly / No-Draught"],
              ["late_add", "Late RSVP"],
              ...(diff ? [["moved", "Moved / Added"]] : []),
              ["cancelled", "Cancelled"],
            ] as Array<[GuestFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, ID, family, or table..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Guest Directory Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[640px] overflow-auto scrollbar-thin">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Family</th>
                <th className="px-4 py-3">Needs</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">RSVP</th>
                <th className="px-4 py-3">Pin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredGuests.map((g) => {
                const assignment = assignmentByGuest.get(g.guestId);
                const isSelected = g.guestId === selectedGuestId;
                const isMoved = movedIds.has(g.guestId);
                const isAdded = addedIds.has(g.guestId);

                return (
                  <tr
                    key={g.guestId}
                    onClick={() => onSelectGuest(g.guestId)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? "bg-indigo-50/90"
                        : isAdded
                          ? "bg-emerald-50/50 hover:bg-emerald-50"
                          : isMoved
                            ? "bg-amber-50/50 hover:bg-amber-50"
                            : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className="font-mono text-[10px] font-medium text-slate-400">
                          {g.guestId}
                        </span>
                        <span>{g.name}</span>
                        {isAdded && (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                            New
                          </span>
                        )}
                        {isMoved && (
                          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                            Moved
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] capitalize text-slate-500">
                        {g.side} &middot; {g.role}
                      </div>
                    </td>

                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                      {g.familyId}
                    </td>

                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {g.wheelchair && (
                          <span title="Wheelchair (2 seat-units)">
                            <Accessibility className="h-3.5 w-3.5 text-teal-600" />
                          </span>
                        )}
                        {g.noDraught && (
                          <span title="No draught">
                            <Wind className="h-3.5 w-3.5 text-sky-600" />
                          </span>
                        )}
                        {g.warmthPreference === 2 && (
                          <span title="Warm table priority">
                            <Flame className="h-3.5 w-3.5 text-amber-500" />
                          </span>
                        )}
                        {g.avoidGuestIds.length > 0 && (
                          <span title="Separation rule">
                            <Zap className="h-3.5 w-3.5 text-rose-500" />
                          </span>
                        )}
                        {!g.wheelchair &&
                          !g.noDraught &&
                          g.warmthPreference !== 2 &&
                          g.avoidGuestIds.length === 0 && (
                            <span className="text-[11px] text-slate-300">&mdash;</span>
                          )}
                      </div>
                    </td>

                    <td className="px-4 py-2.5 font-mono font-semibold text-indigo-700">
                      {g.rsvpStatus === "cancelled" ? (
                        <span className="font-sans font-normal italic text-slate-400">
                          Unseated
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {assignment?.tableId ?? "—"}
                          {g.pinnedTableId && <Pin className="h-3 w-3 text-indigo-500" />}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={g.rsvpStatus}
                        onChange={(e) => onChangeRsvp(g.guestId, e.target.value as RsvpStatus)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="late_add">Late RSVP</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>

                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={g.pinnedTableId ?? ""}
                        disabled={g.rsvpStatus === "cancelled"}
                        onChange={(e) =>
                          onPinGuest(g.guestId, e.target.value ? e.target.value : null)
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-800 disabled:opacity-40 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      >
                        <option value="">Auto</option>
                        {event.tables.map((t) => (
                          <option key={t.tableId} value={t.tableId}>
                            {t.tableId} ({t.zone})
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
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
          Showing {filteredGuests.length} of {event.guests.length} guests
        </div>
      </div>
    </div>
  );
};
