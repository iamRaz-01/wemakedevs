import React, { useMemo, useState } from "react";
import { Accessibility, Flame, Pin, Search, Wind, Zap } from "lucide-react";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  SeatingPlan,
  TableSummary,
  WeddingEvent,
  WeddingTable,
} from "../types";

interface FloorPlanProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  selectedGuestId: string | null;
  focusedTableId: string | null;
  onSelectGuest: (guestId: string) => void;
}

type ZoneFilter = "all" | "warm" | "neutral" | "draught" | "wheelchair" | "impacted";

function normalizeZone(zone: string): "warm" | "neutral" | "draught" {
  if (zone === "draughty" || zone === "draught") return "draught";
  if (zone === "warm") return "warm";
  return "neutral";
}

export const FloorPlan: React.FC<FloorPlanProps> = ({
  event,
  plan,
  diff,
  selectedGuestId,
  focusedTableId,
  onSelectGuest,
}) => {
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const guestById = useMemo(
    () => new Map(event.guests.map((g) => [g.guestId, g])),
    [event.guests]
  );
  const summaryByTable = useMemo(
    () => new Map<string, TableSummary>(plan.tableSummaries.map((s) => [s.tableId, s])),
    [plan.tableSummaries]
  );
  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );

  const movedGuestIds = useMemo(
    () => new Set(diff?.moved.map((m) => m.guestId) ?? []),
    [diff]
  );
  const addedGuestIds = useMemo(
    () => new Set(diff?.added.map((a) => a.guestId) ?? []),
    [diff]
  );
  const impactedTables = useMemo(
    () => new Set(diff?.summary.tablesImpacted ?? []),
    [diff]
  );

  const orderedTables = useMemo(() => {
    return [...event.tables].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  }, [event.tables]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const visibleTables = useMemo(() => {
    return orderedTables.filter((t) => {
      const nz = normalizeZone(t.zone);
      if (zoneFilter === "warm" && nz !== "warm") return false;
      if (zoneFilter === "neutral" && nz !== "neutral") return false;
      if (zoneFilter === "draught" && nz !== "draught") return false;
      if (zoneFilter === "wheelchair" && !t.wheelchairAccessible) return false;
      if (zoneFilter === "impacted" && !impactedTables.has(t.tableId)) return false;

      if (trimmedQuery) {
        const summary = summaryByTable.get(t.tableId);
        const tableMatch =
          t.tableId.toLowerCase().includes(trimmedQuery) ||
          t.label.toLowerCase().includes(trimmedQuery);
        const guestMatch = (summary?.guestIds ?? []).some((gid) => {
          const g = guestById.get(gid);
          return (
            g &&
            (g.name.toLowerCase().includes(trimmedQuery) ||
              g.guestId.toLowerCase().includes(trimmedQuery) ||
              g.familyId.toLowerCase().includes(trimmedQuery))
          );
        });
        return tableMatch || guestMatch;
      }
      return true;
    });
  }, [orderedTables, zoneFilter, impactedTables, trimmedQuery, summaryByTable, guestById]);

  const getTableClasses = (table: WeddingTable, isImpacted: boolean, isFocused: boolean) => {
    const nz = normalizeZone(table.zone);
    let classes =
      nz === "warm"
        ? "border-amber-300 bg-[#FFFDF8]"
        : nz === "draught"
          ? "border-sky-200 bg-[#F7FAFC]"
          : "border-stone-200 bg-white";

    if (isImpacted) {
      classes += " ring-2 ring-gold-500 border-gold-500 shadow-sm";
    } else if (isFocused) {
      classes += " ring-2 ring-maroon-800 border-maroon-800 shadow-sm";
    }
    return classes;
  };

  const renderGuestChip = (guest: Guest) => {
    const isSelected = guest.guestId === selectedGuestId;
    const isMoved = movedGuestIds.has(guest.guestId);
    const isAdded = addedGuestIds.has(guest.guestId);
    const isMatch =
      trimmedQuery.length > 0 &&
      (guest.name.toLowerCase().includes(trimmedQuery) ||
        guest.guestId.toLowerCase().includes(trimmedQuery) ||
        guest.familyId.toLowerCase().includes(trimmedQuery));
    const assignment = assignmentByGuest.get(guest.guestId);
    const isConflict = guest.avoidGuestIds.length > 0;

    let style =
      "border-stone-200 bg-stone-50 text-stone-800 hover:border-maroon-700/50 hover:bg-maroon-50 hover:text-maroon-900";
    if (isAdded) {
      style = "border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold";
    } else if (isMoved) {
      style = "border-amber-400 bg-amber-50 text-amber-950 font-semibold";
    } else if (guest.role === "grandparent") {
      style = "border-maroon-200 bg-maroon-50 text-maroon-950 font-medium";
    }

    if (isSelected) {
      style = "border-maroon-900 bg-maroon-900 text-white font-semibold shadow-sm";
    } else if (isMatch) {
      style += " ring-2 ring-gold-500";
    }

    return (
      <button
        key={guest.guestId}
        type="button"
        onClick={() => onSelectGuest(guest.guestId)}
        title={`${guest.name} (${guest.familyId})`}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] leading-4 transition ${style}`}
      >
        {guest.wheelchair && (
          <Accessibility
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-gold-300" : "text-maroon-700"}`}
          />
        )}
        {isConflict && (
          <Zap
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-gold-300" : "text-rose-600"}`}
          />
        )}
        {assignment?.pinned && (
          <Pin
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-gold-300" : "text-gold-600"}`}
          />
        )}
        <span className="max-w-[115px] truncate">{guest.name}</span>
        {isAdded && (
          <span
            className={`text-[9px] font-bold uppercase ${
              isSelected ? "text-emerald-200" : "text-emerald-700"
            }`}
          >
            New
          </span>
        )}
        {isMoved && (
          <span
            className={`text-[9px] font-bold uppercase ${
              isSelected ? "text-amber-200" : "text-amber-700"
            }`}
          >
            Moved
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All"],
              ["warm", "Warm"],
              ["neutral", "Neutral"],
              ["draught", "Draughty"],
              ["wheelchair", "Accessible"],
              ...(diff ? [["impacted", "Impacted"]] : []),
            ] as Array<[ZoneFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setZoneFilter(key)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                zoneFilter === key
                  ? "bg-maroon-900 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:text-stone-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[230px]">
          <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guest, family, or table..."
            className="w-full rounded-full border border-stone-200 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-800 placeholder:text-stone-400 focus:border-maroon-700 focus:outline-none"
          />
        </div>
      </div>

      {/* Hall Container */}
      <div className="rounded-2xl border border-stone-200 bg-white/80 p-4 shadow-[0_1px_3px_rgba(43,6,16,0.04)] sm:p-5">
        {/* Architectural North Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Flame className="h-3.5 w-3.5 text-amber-600" />
            <span>{event.venue.heaters[0]?.label ?? "North-West Heater"}</span>
          </div>

          <div className="rounded-full border border-gold-400 bg-maroon-900 px-5 py-1 font-display text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-sm">
            {event.venue.stage.label}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Flame className="h-3.5 w-3.5 text-amber-600" />
            <span>{event.venue.heaters[1]?.label ?? "North-East Heater"}</span>
          </div>
        </div>

        {/* 45 Tables Grid */}
        {visibleTables.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-500">
            No tables match the current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleTables.map((table) => {
              const summary = summaryByTable.get(table.tableId);
              const guestIds = summary?.guestIds ?? [];
              const seatUnitsUsed = summary?.seatUnitsUsed ?? 0;
              const nz = normalizeZone(table.zone);
              const isImpacted = impactedTables.has(table.tableId);
              const isFocused = focusedTableId === table.tableId;
              const fillPct = Math.min(100, Math.round((seatUnitsUsed / table.capacity) * 100));

              return (
                <div
                  key={table.tableId}
                  id={`table-${table.tableId}`}
                  className={`flex flex-col rounded-xl border p-3.5 transition ${getTableClasses(
                    table,
                    isImpacted,
                    isFocused
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-maroon-900">
                        {table.label}
                      </span>
                      <span className="text-[11px] font-medium text-stone-500">
                        {table.tableId}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          nz === "warm"
                            ? "text-amber-700"
                            : nz === "draught"
                              ? "text-sky-700"
                              : "text-stone-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            nz === "warm"
                              ? "bg-amber-500"
                              : nz === "draught"
                                ? "bg-sky-500"
                                : "bg-stone-400"
                          }`}
                        />
                        {nz === "warm" ? "Warm" : nz === "draught" ? "Draughty" : "Neutral"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-stone-600">
                      {table.wheelchairAccessible && (
                        <span
                          title={`Wheelchair accessible (max ${table.maxWheelchairs})`}
                          className="inline-flex items-center text-maroon-800"
                        >
                          <Accessibility className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="tabular-nums font-semibold text-stone-700">
                        {seatUnitsUsed}/{table.capacity}
                      </span>
                    </div>
                  </div>

                  {/* Subtle occupancy bar */}
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className={`h-full rounded-full ${
                        seatUnitsUsed > table.capacity
                          ? "bg-rose-500"
                          : nz === "warm"
                            ? "bg-gold-500"
                            : nz === "draught"
                              ? "bg-sky-500"
                              : "bg-stone-400"
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>

                  {/* Guest Chips */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {guestIds.length === 0 ? (
                      <span className="text-[11px] italic text-stone-400">Open table</span>
                    ) : (
                      guestIds.map((gid) => {
                        const g = guestById.get(gid);
                        return g ? renderGuestChip(g) : null;
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Quiet South Doors & Legend Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 text-xs text-stone-600">
          <div className="inline-flex items-center gap-1.5 font-medium text-sky-800">
            <Wind className="h-3.5 w-3.5 text-sky-600" />
            <span>{event.venue.doors[0]?.label ?? "Main Entrance"} (Draught)</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <Accessibility className="h-3.5 w-3.5 text-maroon-700" /> Wheelchair (2 units)
            </span>
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-rose-500" /> Separated Rule
            </span>
            <span className="inline-flex items-center gap-1">
              <Pin className="h-3.5 w-3.5 text-gold-600" /> Pinned
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 font-medium text-sky-800">
            <Wind className="h-3.5 w-3.5 text-sky-600" />
            <span>{event.venue.doors[1]?.label ?? "Courtyard Door"} (Draught)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
