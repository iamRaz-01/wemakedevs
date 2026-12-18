import React, { useEffect, useMemo, useState } from "react";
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
  onVisibleCountChange?: (count: number) => void;
}

type ZoneFilter = "all" | "warm" | "neutral" | "draughty" | "wheelchair" | "impacted";

function normalizeZone(zone: string): "warm" | "neutral" | "draughty" {
  if (zone === "draughty" || zone === "draught") return "draughty";
  if (zone === "warm") return "warm";
  return "neutral";
}

function getZoneRowLabel(table: WeddingTable): string {
  const nz = normalizeZone(table.zone);
  if (nz === "warm") return table.warmthScore >= 10 ? "Mandap Front" : "Heater Row";
  if (nz === "draughty") return "South Aisle";
  return table.warmthScore >= 6 ? "Center Pavilion" : "Garden Wing";
}

export const FloorPlan: React.FC<FloorPlanProps> = ({
  event,
  plan,
  diff,
  selectedGuestId,
  focusedTableId,
  onSelectGuest,
  onVisibleCountChange,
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
      if (zoneFilter === "draughty" && nz !== "draughty") return false;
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

  useEffect(() => {
    onVisibleCountChange?.(visibleTables.length);
  }, [visibleTables.length, onVisibleCountChange]);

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
    const shortName = guest.name.split(" ").slice(0, 2).join(" ");

    const chipClass = isSelected
      ? "border-light-primary bg-light-primary-tint text-light-on-primary-tint"
      : isMatch
        ? "border-light-primary bg-light-surface-container-low text-light-on-surface ring-1 ring-light-primary"
        : "border-light-outline-variant bg-light-surface-container-low text-light-on-surface";

    return (
      <button
        key={guest.guestId}
        type="button"
        onClick={() => onSelectGuest(guest.guestId)}
        title={`${guest.name} (${guest.familyId})`}
        className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm border ${chipClass} font-label text-label-sm hover:border-light-primary transition-colors duration-state-change`}
      >
        {guest.wheelchair && (
          <span
            className="material-symbols-outlined text-[13px] text-light-primary"
            title="Wheelchair (2 seat-units)"
            aria-hidden="true"
          >
            accessible
          </span>
        )}
        {isConflict && (
          <span
            className="material-symbols-outlined text-[13px] text-light-secondary"
            title="Separation rule"
            aria-hidden="true"
          >
            block
          </span>
        )}
        {assignment?.pinned && (
          <span
            className="material-symbols-outlined text-[13px] text-light-primary"
            title="Pinned"
            aria-hidden="true"
          >
            push_pin
          </span>
        )}
        <span>{shortName}</span>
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
      </button>
    );
  };

  return (
    <section className="flex flex-col gap-lg">
      {/* Floor Plan Filter & Search Toolbar */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md flex flex-wrap items-center justify-between gap-md">
        <div
          className="flex flex-wrap items-center gap-xs"
          role="group"
          aria-label="Floor plan zone filters"
        >
          {(
            [
              ["all", "All"],
              ["warm", "Warm Zone"],
              ["neutral", "Neutral"],
              ["draughty", "Draughty"],
              ["wheelchair", "Wheelchair Accessible"],
              ["impacted", "Impacted"],
            ] as Array<[ZoneFilter, string]>
          ).map(([key, label]) => {
            const pressed = zoneFilter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={pressed}
                onClick={() => setZoneFilter(key)}
                className={`px-md py-xs rounded-full font-label text-label-md transition-colors duration-state-change ${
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guest, family, or T01–T45..."
            className="w-full pl-9 pr-3 py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
        </div>
      </div>

      {/* North Architectural Header: Mandap / Stage flanked by 2 Patio Heaters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-md items-stretch">
        <div className="md:col-span-3 bg-warm-zone-container border border-light-outline-variant rounded-lg p-md flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-[20px] text-on-warm-zone-container"
            aria-hidden="true"
          >
            local_fire_department
          </span>
          <div>
            <p className="font-label text-label-md text-on-warm-zone-container">
              {event.venue.heaters[0]?.label ?? "Patio Heater West"}
            </p>
            <p className="text-body-sm text-on-warm-zone-container">North-West Radiant Arc</p>
          </div>
        </div>

        <div className="md:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md flex items-center justify-center gap-sm text-center">
          <span
            className="material-symbols-outlined text-[22px] text-light-primary"
            aria-hidden="true"
          >
            temple_hindu
          </span>
          <div>
            <p className="font-headline text-headline-sm text-light-on-surface">
              {event.venue.stage.label} (North)
            </p>
            <p className="text-body-sm text-light-on-surface-variant">
              High-warmth focal rows &middot; T01&ndash;T15
            </p>
          </div>
        </div>

        <div className="md:col-span-3 bg-warm-zone-container border border-light-outline-variant rounded-lg p-md flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-[20px] text-on-warm-zone-container"
            aria-hidden="true"
          >
            local_fire_department
          </span>
          <div>
            <p className="font-label text-label-md text-on-warm-zone-container">
              {event.venue.heaters[1]?.label ?? "Patio Heater East"}
            </p>
            <p className="text-body-sm text-on-warm-zone-container">North-East Radiant Arc</p>
          </div>
        </div>
      </div>

      {/* 45 Interactive Banquet Table Cards */}
      {visibleTables.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg py-2xl text-center text-body-md text-light-on-surface-variant">
          No tables match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md items-stretch">
          {visibleTables.map((table) => {
            const summary = summaryByTable.get(table.tableId);
            const guestIds = summary?.guestIds ?? [];
            const used = summary?.seatUnitsUsed ?? 0;
            const pct = Math.min(100, Math.round((used / table.capacity) * 100));
            const nz = normalizeZone(table.zone);
            const isImpacted = impactedTables.has(table.tableId);
            const isFocused = focusedTableId === table.tableId;

            const zoneBadgeClass =
              nz === "warm"
                ? "bg-warm-zone-container text-on-warm-zone-container"
                : nz === "draughty"
                  ? "bg-draught-zone-container text-on-draught-zone-container"
                  : "bg-light-surface-container text-light-on-surface-variant";
            const zoneLabel = nz === "warm" ? "Warm" : nz === "draughty" ? "Draughty" : "Neutral";

            return (
              <article
                key={table.tableId}
                id={`table-card-${table.tableId}`}
                className={`h-full bg-light-surface-container-lowest border rounded-lg p-md shadow-sm flex flex-col gap-sm transition-shadow ${
                  isImpacted
                    ? "border-light-secondary ring-2 ring-light-secondary/30"
                    : isFocused
                      ? "border-light-primary ring-2 ring-light-primary/30"
                      : "border-light-outline-variant"
                }`}
              >
                <header className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-xs min-w-0">
                    <span className="font-mono text-mono-md font-bold text-light-on-surface">
                      {table.tableId}
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant truncate">
                      {getZoneRowLabel(table)}
                    </span>
                  </div>

                  <div className="flex items-center gap-xs shrink-0">
                    {table.wheelchairAccessible && (
                      <span
                        className="material-symbols-outlined text-[16px] text-light-primary"
                        title={`Wheelchair Accessible (max ${table.maxWheelchairs})`}
                        aria-hidden="true"
                      >
                        accessible
                      </span>
                    )}
                    <span
                      className={`px-sm py-xs rounded-full ${zoneBadgeClass} font-label text-label-sm`}
                    >
                      {zoneLabel}
                    </span>
                  </div>
                </header>

                <div className="flex flex-col gap-xs">
                  <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant tabular-nums">
                    <span>Capacity</span>
                    <span className="font-mono text-mono-sm">
                      {used} / {table.capacity} units
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        used > table.capacity ? "bg-light-error" : "bg-light-primary"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-xs pt-xs">
                  {guestIds.length === 0 ? (
                    <span className="text-body-sm italic text-light-on-surface-variant">
                      Open table
                    </span>
                  ) : (
                    guestIds.map((gid) => {
                      const g = guestById.get(gid);
                      return g ? renderGuestChip(g) : null;
                    })
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* South Footer: 2 Cold Entrance Doors & Legend */}
      <footer className="flex flex-col gap-md">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          <div className="bg-draught-zone-container border border-light-outline-variant rounded-lg p-md flex items-center justify-between gap-sm">
            <div className="flex items-center gap-sm">
              <span
                className="material-symbols-outlined text-[20px] text-on-draught-zone-container"
                aria-hidden="true"
              >
                ac_unit
              </span>
              <div>
                <p className="font-label text-label-md text-on-draught-zone-container">
                  {event.venue.doors[0]?.label ?? "Cold Entrance Door West (South)"}
                </p>
                <p className="text-body-sm text-on-draught-zone-container">
                  Draught corridor &middot; No elders seated here
                </p>
              </div>
            </div>
            <span className="px-sm py-xs rounded-full bg-light-surface-container-lowest text-on-draught-zone-container font-label text-label-sm">
              Draughty
            </span>
          </div>

          <div className="bg-draught-zone-container border border-light-outline-variant rounded-lg p-md flex items-center justify-between gap-sm">
            <div className="flex items-center gap-sm">
              <span
                className="material-symbols-outlined text-[20px] text-on-draught-zone-container"
                aria-hidden="true"
              >
                ac_unit
              </span>
              <div>
                <p className="font-label text-label-md text-on-draught-zone-container">
                  {event.venue.doors[1]?.label ?? "Cold Entrance Door East (South)"}
                </p>
                <p className="text-body-sm text-on-draught-zone-container">
                  Draught corridor &middot; No elders seated here
                </p>
              </div>
            </div>
            <span className="px-sm py-xs rounded-full bg-light-surface-container-lowest text-on-draught-zone-container font-label text-label-sm">
              Draughty
            </span>
          </div>
        </div>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg px-lg py-md flex flex-wrap items-center gap-lg">
          <span className="font-label text-label-md text-light-on-surface">Legend:</span>
          <span className="inline-flex items-center gap-xs text-body-sm text-light-on-surface-variant">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary"
              aria-hidden="true"
            >
              accessible
            </span>
            Wheelchair (2 seat-units)
          </span>
          <span className="inline-flex items-center gap-xs text-body-sm text-light-on-surface-variant">
            <span
              className="material-symbols-outlined text-[16px] text-light-secondary"
              aria-hidden="true"
            >
              block
            </span>
            Conflict Rule
          </span>
          <span className="inline-flex items-center gap-xs text-body-sm text-light-on-surface-variant">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary"
              aria-hidden="true"
            >
              push_pin
            </span>
            Manual Pin
          </span>
          <span className="inline-flex items-center gap-xs text-body-sm text-light-on-surface-variant">
            <span className="px-xs rounded-sm bg-light-secondary text-light-on-secondary font-label text-label-sm">
              New
            </span>
            Late RSVP Added
          </span>
          <span className="inline-flex items-center gap-xs text-body-sm text-light-on-surface-variant">
            <span className="px-xs rounded-sm bg-warning-container text-on-warning-container font-label text-label-sm">
              Moved
            </span>
            Solver Shifted
          </span>
        </div>
      </footer>
    </section>
  );
};
