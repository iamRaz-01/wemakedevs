import React, { useMemo, useState } from "react";
import { Accessibility, Flame, Pin, Search, Sparkles, Wind, Zap } from "lucide-react";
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
        ? "border-amber-200/90 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-50/50 via-white to-white"
        : nz === "draught"
          ? "border-sky-200/90 border-l-4 border-l-sky-500 bg-gradient-to-br from-sky-50/50 via-white to-white"
          : "border-slate-200 border-l-4 border-l-indigo-400 bg-white";

    if (isImpacted) {
      classes += " ring-2 ring-rose-500 shadow-md";
    } else if (isFocused) {
      classes += " ring-2 ring-indigo-600 shadow-md";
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
      "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900";
    if (isAdded) {
      style = "border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold";
    } else if (isMoved) {
      style = "border-amber-300 bg-amber-50 text-amber-950 font-semibold";
    } else if (guest.role === "grandparent") {
      style = "border-indigo-200 bg-indigo-50/80 text-indigo-900 font-medium";
    }

    if (isSelected) {
      style = "border-indigo-600 bg-indigo-600 text-white font-semibold shadow-sm";
    } else if (isMatch) {
      style += " ring-2 ring-rose-500";
    }

    return (
      <button
        key={guest.guestId}
        type="button"
        onClick={() => onSelectGuest(guest.guestId)}
        title={`${guest.name} (${guest.familyId})`}
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] leading-4 transition ${style}`}
      >
        {guest.wheelchair && (
          <Accessibility
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-teal-200" : "text-teal-600"}`}
          />
        )}
        {isConflict && (
          <Zap
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-rose-200" : "text-rose-500"}`}
          />
        )}
        {assignment?.pinned && (
          <Pin
            className={`h-3 w-3 shrink-0 ${isSelected ? "text-amber-200" : "text-indigo-500"}`}
          />
        )}
        <span className="max-w-[112px] truncate">{guest.name}</span>
        {isAdded && (
          <span
            className={`rounded px-1 text-[9px] font-bold uppercase ${
              isSelected ? "bg-emerald-500 text-white" : "bg-emerald-600 text-white"
            }`}
          >
            New
          </span>
        )}
        {isMoved && (
          <span
            className={`rounded px-1 text-[9px] font-bold uppercase ${
              isSelected ? "bg-amber-500 text-white" : "bg-amber-500 text-white"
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
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All Tables"],
              ["warm", "Warm Zone"],
              ["neutral", "Neutral"],
              ["draught", "Draughty"],
              ["wheelchair", "Wheelchair"],
              ...(diff ? [["impacted", "Impacted"]] : []),
            ] as Array<[ZoneFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setZoneFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                zoneFilter === key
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guest, family, or T04..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Architectural Hall Floor Canvas */}
      <div className="rounded-3xl border border-slate-200/90 bg-white/90 p-4 shadow-sm sm:p-5">
        {/* North Heaters & Mandap / Stage */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/60 bg-gradient-to-r from-amber-50/80 via-indigo-50/60 to-amber-50/80 p-3">
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-300/70 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-sm">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span>{event.venue.heaters[0]?.label ?? "North-West Heater"}</span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-slate-900 via-indigo-900 to-violet-900 px-6 py-2 font-display text-xs font-bold uppercase tracking-[0.18em] text-white shadow-md">
            <Sparkles className="h-3.5 w-3.5 text-rose-300" />
            <span>{event.venue.stage.label}</span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-300/70 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-sm">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span>{event.venue.heaters[1]?.label ?? "North-East Heater"}</span>
          </div>
        </div>

        {/* 45 Tables Grid */}
        {visibleTables.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No tables match the current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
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
                  className={`flex flex-col rounded-2xl border p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${getTableClasses(
                    table,
                    isImpacted,
                    isFocused
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                          nz === "warm"
                            ? "bg-amber-100 text-amber-800"
                            : nz === "draught"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {table.tableId.replace("T", "")}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-sm font-bold text-slate-900">
                            {table.label}
                          </span>
                          {nz === "warm" && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              <Flame className="h-2.5 w-2.5" /> Warm
                            </span>
                          )}
                          {nz === "draught" && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                              <Wind className="h-2.5 w-2.5" /> Draughty
                            </span>
                          )}
                          {nz === "neutral" && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Neutral
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      {table.wheelchairAccessible && (
                        <span
                          title={`Wheelchair accessible (max ${table.maxWheelchairs})`}
                          className="inline-flex items-center gap-0.5 rounded-md bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-700"
                        >
                          <Accessibility className="h-3 w-3" />
                        </span>
                      )}
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                        {seatUnitsUsed}/{table.capacity}
                      </span>
                    </div>
                  </div>

                  {/* Occupancy Meter */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        seatUnitsUsed > table.capacity
                          ? "bg-rose-500"
                          : nz === "warm"
                            ? "bg-amber-500"
                            : nz === "draught"
                              ? "bg-sky-500"
                              : "bg-indigo-500"
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>

                  {/* Guest Pills */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {guestIds.length === 0 ? (
                      <span className="text-[11px] italic text-slate-400">Open table</span>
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

        {/* South Cold Doors & Legend */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200/70 bg-sky-50/50 px-4 py-2.5 text-xs">
          <div className="inline-flex items-center gap-1.5 font-semibold text-sky-800">
            <Wind className="h-3.5 w-3.5 text-sky-600" />
            <span>{event.venue.doors[0]?.label ?? "Main Entrance"} (Draught Zone)</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Accessibility className="h-3.5 w-3.5 text-teal-600" /> Wheelchair (2u)
            </span>
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-rose-500" /> Separated
            </span>
            <span className="inline-flex items-center gap-1">
              <Pin className="h-3.5 w-3.5 text-indigo-500" /> Pinned
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 font-semibold text-sky-800">
            <Wind className="h-3.5 w-3.5 text-sky-600" />
            <span>{event.venue.doors[1]?.label ?? "Courtyard Door"} (Draught Zone)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
