import React, { useEffect, useMemo, useState } from "react";
import { Accessibility, ArrowRight, Ban, Flame, Pin, Search, Users, X } from "lucide-react";
import { getAvatarStyle, getGuestInitials } from "../familyNames";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  SeatingPlan,
  TableSummary,
  WeddingEvent,
  WeddingTable,
} from "../types";

export type WorkspaceTab = "floor" | "guests" | "rules";
type ZoneFilter = "all" | "warm" | "neutral" | "draughty" | "wheelchair" | "impacted";

interface FloorPlanProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  selectedGuestId: string | null;
  drawerTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onSelectGuest: (guestId: string) => void;
  onHighlightCountChange?: (count: number) => void;
}

interface TableDrawerPanelProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  drawerTableId: string | null;
  selectedGuestId: string | null;
  onCloseDrawer: () => void;
  onSelectGuest: (guestId: string) => void;
}

function normalizeZone(zone: string): "warm" | "neutral" | "draughty" {
  if (zone === "draughty" || zone === "draught") return "draughty";
  if (zone === "warm") return "warm";
  return "neutral";
}

function zoneColors(zone: "warm" | "neutral" | "draughty"): {
  fill: string;
  stroke: string;
  label: string;
} {
  if (zone === "warm") {
    return { fill: "var(--zone-warm)", stroke: "var(--bg-page)", label: "Warm apricot" };
  }
  if (zone === "draughty") {
    return { fill: "var(--zone-draughty)", stroke: "var(--border-warm)", label: "Draughty sage" };
  }
  return { fill: "var(--zone-neutral)", stroke: "var(--border-strong)", label: "Neutral sand" };
}

function shortReasonNote(guest: Guest, zone: "warm" | "neutral" | "draughty"): string {
  const first = guest.name.split(" ")[0] ?? guest.name;
  if (guest.wheelchair) {
    return `${first} sits here for wheelchair clearance`;
  }
  if (guest.noDraught && zone === "warm") {
    return `${first} stays warm near the heaters`;
  }
  if (zone === "warm") {
    return `${first} sits in a warm front spot`;
  }
  if (zone === "draughty") {
    return `${first} sits near the south doors`;
  }
  return `${first} sits together with family`;
}

export const TableDrawerPanel: React.FC<TableDrawerPanelProps> = ({
  event,
  plan,
  diff,
  familyNames,
  drawerTableId,
  selectedGuestId,
  onCloseDrawer,
  onSelectGuest,
}) => {
  const guestById = useMemo(
    () => new Map(event.guests.map((g) => [g.guestId, g])),
    [event.guests]
  );
  const tableById = useMemo(
    () => new Map(event.tables.map((t) => [t.tableId, t])),
    [event.tables]
  );
  const summaryByTable = useMemo(
    () => new Map<string, TableSummary>(plan.tableSummaries.map((s) => [s.tableId, s])),
    [plan.tableSummaries]
  );
  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );
  const movedByGuest = useMemo(
    () => new Map((diff?.moved ?? []).map((m) => [m.guestId, m])),
    [diff]
  );
  const addedGuestIds = useMemo(
    () => new Set(diff?.added.map((a) => a.guestId) ?? []),
    [diff]
  );

  const drawerTable = drawerTableId ? tableById.get(drawerTableId) ?? null : null;
  const drawerSummary = drawerTable ? summaryByTable.get(drawerTable.tableId) : undefined;
  const drawerGuests = useMemo(() => {
    if (!drawerSummary) return [];
    return drawerSummary.guestIds
      .map((gid) => guestById.get(gid))
      .filter((g): g is Guest => Boolean(g));
  }, [drawerSummary, guestById]);

  if (!drawerTable) return null;

  return (
    <aside
      aria-label={`Table ${drawerTable.tableId} drawer`}
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[20px] p-md shadow-md flex flex-col gap-sm min-h-0 flex-1 max-h-[380px] min-[900px]:max-h-none"
    >
      <header className="flex items-start justify-between gap-sm border-b border-light-outline-variant pb-sm shrink-0">
        <div className="flex flex-col gap-xs">
          <div className="flex items-center gap-sm flex-wrap">
            <img
              src="/art/diya.png"
              width={44}
              height={48}
              loading="lazy"
              decoding="async"
              alt=""
              aria-hidden="true"
              className="w-10 h-11 sm:w-11 sm:h-12 object-contain shrink-0 pointer-events-none select-none"
            />
            <h2 className="font-headline text-headline-md text-light-on-surface">
              {drawerTable.tableId} · {drawerTable.label}
            </h2>
            <span
              className="px-sm py-0.5 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface"
              style={{ backgroundColor: zoneColors(normalizeZone(drawerTable.zone)).fill }}
            >
              {zoneColors(normalizeZone(drawerTable.zone)).label}
            </span>
          </div>
          <p className="text-body-sm text-light-on-surface-variant tabular-nums">
            {drawerSummary?.seatUnitsUsed ?? 0} of {drawerTable.capacity} seats filled ·{" "}
            {drawerTable.wheelchairAccessible
              ? `Wheelchair accessible (max ${drawerTable.maxWheelchairs})`
              : "Standard seating"}
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseDrawer}
          aria-label="Close table drawer"
          className="p-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto pr-xs scrollbar-thin flex flex-col gap-sm">
        {drawerGuests.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center gap-sm py-lg">
            <img
              src="/art/kalash.png"
              width={48}
              height={64}
              loading="lazy"
              decoding="async"
              alt=""
              aria-hidden="true"
              className="w-12 h-16 object-contain pointer-events-none select-none"
            />
            <p className="text-body-sm text-light-on-surface-variant">
              No guests seated at this table yet.
            </p>
          </div>
        ) : (
          drawerGuests.map((g) => {
            const isSelected = g.guestId === selectedGuestId;
            const moved = movedByGuest.get(g.guestId);
            const isAdded = addedGuestIds.has(g.guestId);
            const assign = assignmentByGuest.get(g.guestId);
            const famLabel = familyNames.get(g.familyId) ?? g.familyId;
            const noteLine = shortReasonNote(g, normalizeZone(drawerTable.zone));
            const initials = getGuestInitials(g.name);
            const avatarStyle = getAvatarStyle(g.name);

            return (
              <button
                key={g.guestId}
                type="button"
                onClick={() => onSelectGuest(g.guestId)}
                className={`w-full text-left rounded-[14px] border px-md py-sm transition-colors flex flex-col gap-xs ${
                  moved
                    ? isSelected
                      ? "bg-rose-soft border-rose ring-1 ring-rose"
                      : "bg-rose-soft/65 border-rose/50 hover:border-rose"
                    : isSelected
                      ? "bg-light-primary-tint border-light-primary ring-1 ring-light-primary"
                      : "bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary"
                }`}
              >
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <span
                      aria-hidden="true"
                      style={avatarStyle}
                      className="w-9 h-9 rounded-full border border-light-outline-variant text-[13px] font-semibold flex items-center justify-center shrink-0"
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <span className="block font-body font-semibold text-body-md text-light-on-surface truncate">
                        {g.name}
                      </span>
                      <span className="block text-[13px] leading-snug text-light-on-surface-variant capitalize truncate">
                        {g.role} · {famLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-xs shrink-0">
                    {g.wheelchair && (
                      <span title="Wheelchair (2 seats)">
                        <Accessibility className="w-4 h-4 text-light-primary" aria-hidden="true" />
                      </span>
                    )}
                    {g.noDraught && (
                      <span title="Prefers warm spot away from doors">
                        <Flame className="w-4 h-4 text-light-primary" aria-hidden="true" />
                      </span>
                    )}
                    {g.avoidGuestIds.length > 0 && (
                      <span title="Must-have: keep apart">
                        <Ban className="w-3.5 h-3.5 text-rose" aria-hidden="true" />
                      </span>
                    )}
                    {assign?.pinned && (
                      <span title="Locked to this table">
                        <Pin className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                      </span>
                    )}
                    {isAdded && (
                      <span className="px-sm py-0.5 rounded-full bg-light-primary text-light-on-primary text-[12px] font-semibold">
                        New
                      </span>
                    )}
                    {moved && (
                      <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-rose text-light-on-primary text-[12px] font-semibold">
                        {moved.fromTableId}
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        {moved.toTableId}
                      </span>
                    )}
                    {!isAdded && !moved && (
                      <span className="text-[13px] text-light-primary font-semibold tabular-nums">
                        {g.seatUnits} {g.seatUnits === 1 ? "seat" : "seats"}
                      </span>
                    )}
                  </div>
                </div>

                <p className="font-body text-[14px] text-light-on-surface-variant pl-[44px] truncate">
                  {noteLine}
                </p>
              </button>
            );
          })
        )}
      </div>

      <p className="text-body-sm text-light-on-surface-variant border-t border-light-outline-variant pt-xs flex items-center gap-xs shrink-0">
        <Users className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
        <span>Select any guest row to read the full explanation below.</span>
      </p>
    </aside>
  );
};

export const PlumTabToolbar: React.FC<{
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  guestCount: number;
  highlightedCount: number;
  totalTables: number;
  standalone?: boolean;
}> = ({
  activeTab,
  onTabChange,
  guestCount,
  highlightedCount,
  totalTables,
  standalone = false,
}) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-sm ${
      standalone
        ? "bg-map-panel rounded-[20px] px-lg py-md shadow-md"
        : "pb-sm border-b border-light-surface-bright/15"
    }`}
  >
    <div
      role="tablist"
      aria-label="Workspace views"
      className="flex flex-wrap items-center gap-sm sm:gap-md"
    >
      {(
        [
          ["floor", "Hall map"],
          ["guests", `Guest book (${guestCount})`],
          ["rules", "Rules & comfort"],
        ] as Array<[WorkspaceTab, string]>
      ).map(([key, label]) => {
        const selected = activeTab === key;
        return (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => onTabChange(key)}
            className={`pb-1 font-label text-label-lg border-b-2 transition-colors ${
              selected
                ? "text-light-background border-light-background font-semibold"
                : "text-light-background/75 border-transparent hover:text-light-background hover:border-light-background/40"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>

    {activeTab === "floor" && (
      <span className="text-body-sm text-light-background/80 tabular-nums">
        {highlightedCount} of {totalTables} tables highlighted
      </span>
    )}
  </div>
);

export const FloorPlan: React.FC<FloorPlanProps> = ({
  event,
  plan,
  diff,
  familyNames,
  activeTab,
  onTabChange,
  selectedGuestId,
  drawerTableId,
  onSelectTable,
  onHighlightCountChange,
}) => {
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const guestById = useMemo(
    () => new Map(event.guests.map((g) => [g.guestId, g])),
    [event.guests]
  );
  const tableById = useMemo(
    () => new Map(event.tables.map((t) => [t.tableId, t])),
    [event.tables]
  );
  const summaryByTable = useMemo(
    () => new Map<string, TableSummary>(plan.tableSummaries.map((s) => [s.tableId, s])),
    [plan.tableSummaries]
  );
  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );

  const impactedTables = useMemo(
    () => new Set(diff?.summary.tablesImpacted ?? []),
    [diff]
  );

  const selectedGuestTableId = selectedGuestId
    ? assignmentByGuest.get(selectedGuestId)?.tableId ?? null
    : null;

  const uncleLink = useMemo(() => {
    const uA = guestById.get("G011");
    const uB = guestById.get("G015");
    if (!uA || !uB) return null;
    const tA = tableById.get(assignmentByGuest.get("G011")?.tableId ?? "");
    const tB = tableById.get(assignmentByGuest.get("G015")?.tableId ?? "");
    if (!tA || !tB) return null;
    return {
      uncleA: { guest: uA, table: tA, shortTag: "Chacha Ramesh" },
      uncleB: { guest: uB, table: tB, shortTag: "Mama Suresh" },
      apart: tA.tableId !== tB.tableId,
    };
  }, [guestById, tableById, assignmentByGuest]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const hasFilterOrSearch = zoneFilter !== "all" || trimmedQuery.length > 0;

  const matchingTableIds = useMemo(() => {
    const matched = new Set<string>();
    for (const t of event.tables) {
      const nz = normalizeZone(t.zone);
      if (zoneFilter === "warm" && nz !== "warm") continue;
      if (zoneFilter === "neutral" && nz !== "neutral") continue;
      if (zoneFilter === "draughty" && nz !== "draughty") continue;
      if (zoneFilter === "wheelchair" && !t.wheelchairAccessible) continue;
      if (zoneFilter === "impacted" && !impactedTables.has(t.tableId)) continue;

      if (trimmedQuery) {
        const summary = summaryByTable.get(t.tableId);
        const tableMatch =
          t.tableId.toLowerCase().includes(trimmedQuery) ||
          t.label.toLowerCase().includes(trimmedQuery);
        const guestMatch = (summary?.guestIds ?? []).some((gid) => {
          const g = guestById.get(gid);
          if (!g) return false;
          const famName = (familyNames.get(g.familyId) ?? g.familyId).toLowerCase();
          return (
            g.name.toLowerCase().includes(trimmedQuery) ||
            famName.includes(trimmedQuery) ||
            g.familyId.toLowerCase().includes(trimmedQuery)
          );
        });
        if (!tableMatch && !guestMatch) continue;
      }
      matched.add(t.tableId);
    }
    return matched;
  }, [event.tables, zoneFilter, impactedTables, trimmedQuery, summaryByTable, guestById, familyNames]);

  useEffect(() => {
    onHighlightCountChange?.(matchingTableIds.size);
  }, [matchingTableIds.size, onHighlightCountChange]);

  const moveArrows = useMemo(() => {
    if (!diff?.moved?.length) return [];
    const grouped = new Map<string, { from: WeddingTable; to: WeddingTable; names: string[] }>();
    for (const m of diff.moved) {
      const fromT = tableById.get(m.fromTableId);
      const toT = tableById.get(m.toTableId);
      if (!fromT || !toT || fromT.tableId === toT.tableId) continue;
      const key = `${fromT.tableId}->${toT.tableId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.names.push(m.name);
      } else {
        grouped.set(key, { from: fromT, to: toT, names: [m.name] });
      }
    }
    return Array.from(grouped.values());
  }, [diff, tableById]);

  const svgHeight = useMemo(() => {
    const maxTableY = event.tables.reduce((m, t) => Math.max(m, t.y), 680);
    return Math.max(820, maxTableY + 135);
  }, [event.tables]);

  // Radius 45 ensures every table renders >= 44px across on laptop with bold >= 13px numbers
  const tableRadius = event.tables.length <= 16 ? 50 : 45;

  return (
    <section className="flex flex-col flex-1">
      {/* Dark Emerald Hall Map Panel (#0C3B34) */}
      <div className="bg-map-panel rounded-[20px] p-md sm:p-lg shadow-md flex flex-col gap-md border border-light-primary/20 flex-1">
        {/* Inline Tabs Row */}
        <PlumTabToolbar
          activeTab={activeTab}
          onTabChange={onTabChange}
          guestCount={event.guests.length}
          highlightedCount={matchingTableIds.size}
          totalTables={event.tables.length}
        />

        {/* Inline Outlined Cream Filter Chips (Active: filled cream, dark text) + Search Field */}
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div
            className="flex flex-wrap items-center gap-xs"
            role="group"
            aria-label="Floor plan highlights"
          >
            {(
              [
                ["all", "All tables"],
                ["warm", "Warm"],
                ["neutral", "Neutral"],
                ["draughty", "Draughty"],
                ["wheelchair", "Wheelchair accessible"],
                ...(diff ? ([["impacted", "Changed after RSVP"]] as Array<[ZoneFilter, string]>) : []),
              ] as Array<[ZoneFilter, string]>
            ).map(([key, label]) => {
              const pressed = zoneFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setZoneFilter(key)}
                  className={`px-md py-1 rounded-full border font-label text-label-sm transition-colors ${
                    pressed
                      ? "bg-light-background text-light-on-surface border-light-background font-semibold"
                      : "bg-transparent text-light-background border-light-background/40 hover:border-light-background/75"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:flex-initial sm:w-64">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find guest, family, or table"
              className="w-full pl-9 pr-3 py-1 rounded-full bg-light-surface-bright border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-background"
            />
          </div>
        </div>

        {/* Interactive Hall SVG */}
        <div className="w-full overflow-hidden rounded-[16px]">
          <svg
            viewBox={`0 0 1200 ${svgHeight}`}
            role="img"
            aria-label={`Interactive hall floor plan showing ${event.tables.length} round tables`}
            className="w-full h-auto block select-none"
          >
            <defs>
              <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F6C3A0" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#F6C3A0" stopOpacity="0" />
              </radialGradient>
              <marker
                id="moveArrowHead"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#C9456F" />
              </marker>
            </defs>

            <rect width="1200" height={svgHeight} rx="16" fill="#0C3B34" />

            {/* Soft ambient warmth glow around heaters */}
            {(event.venue.heaters ?? []).map((h) => (
              <g key={h.id}>
                <circle cx={h.x} cy={h.y} r={h.radius || 220} fill="url(#heaterGlow)" />
                <rect
                  x={h.x - 96}
                  y={h.y - 118}
                  width="192"
                  height="28"
                  rx="14"
                  fill="#F6C3A0"
                  stroke="#FFFBF5"
                  strokeOpacity="0.65"
                  strokeWidth="1.5"
                />
                <text
                  x={h.x}
                  y={h.y - 100}
                  textAnchor="middle"
                  fill="#1E2A28"
                  fontSize="12.5"
                  fontWeight="700"
                >
                  Heater · {h.label.replace("Patio Heater ", "")}
                </text>
              </g>
            ))}

            {/* North Mandap / Stage + flanking Diya & Lotus */}
            {event.venue.stage.x >= 95 && (
              <image
                href="/art/diya.png"
                x={event.venue.stage.x - 82}
                y={event.venue.stage.y + 1}
                width={62}
                height={70}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              />
            )}
            {event.venue.stage.x + event.venue.stage.width + 105 <= 1180 && (
              <image
                href="/art/lotus.png"
                x={event.venue.stage.x + event.venue.stage.width + 18}
                y={event.venue.stage.y + 5}
                width={82}
                height={62}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              />
            )}
            <g>
              <rect
                x={event.venue.stage.x}
                y={event.venue.stage.y}
                width={event.venue.stage.width}
                height={event.venue.stage.height}
                rx="20"
                fill="#F1E8D8"
                stroke="#FFFBF5"
                strokeWidth="2"
              />
              <text
                x={event.venue.stage.x + event.venue.stage.width / 2}
                y={event.venue.stage.y + 34}
                textAnchor="middle"
                fill="#1E2A28"
                fontSize="19"
                fontWeight="700"
              >
                {event.venue.stage.label}
              </text>
              <text
                x={event.venue.stage.x + event.venue.stage.width / 2}
                y={event.venue.stage.y + 56}
                textAnchor="middle"
                fill="#1E2A28"
                fontSize="13.5"
                fontWeight="500"
              >
                Warmest tables near stage &amp; heaters
              </text>
            </g>

            {/* South center welcoming Lotus between the two entrance doors */}
            {event.tables.length >= 10 && (
              <image
                href="/art/lotus.png"
                x={561}
                y={svgHeight - 68}
                width={78}
                height={58}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              />
            )}

            {/* South Entrance Doors (draught zones) */}
            {(event.venue.doors ?? []).map((d, idx) => {
              const doorX = d.x ?? (idx === 0 ? 150 : 1050);
              const doorY = svgHeight - 44;
              const labelText = `Door · ${d.label} (Cool draught)`;
              const boxWidth = Math.max(280, Math.min(430, Math.round(labelText.length * 7.6 + 44)));
              const rectX = Math.max(24, Math.min(1176 - boxWidth, doorX - boxWidth / 2));
              return (
                <g key={d.id}>
                  <rect
                    x={rectX}
                    y={doorY - 16}
                    width={boxWidth}
                    height="34"
                    rx="17"
                    fill="#9FC5C8"
                    stroke="#FFFBF5"
                    strokeOpacity="0.65"
                    strokeWidth="1.5"
                  />
                  <text
                    x={rectX + boxWidth / 2}
                    y={doorY + 5}
                    textAnchor="middle"
                    fill="#1E2A28"
                    fontSize="12.5"
                    fontWeight="700"
                  >
                    {labelText}
                  </text>
                </g>
              );
            })}

            {/* 45 Round Tables (exact original coordinates preserved) */}
            {event.tables.map((table) => {
              const summary = summaryByTable.get(table.tableId);
              const used = summary?.seatUnitsUsed ?? 0;
              const nz = normalizeZone(table.zone);
              const colors = zoneColors(nz);
              const isMatched = matchingTableIds.has(table.tableId);
              const isDrawerOpen = drawerTableId === table.tableId;
              const hasSelectedGuest = selectedGuestTableId === table.tableId;
              const isImpacted = impactedTables.has(table.tableId);
              const dimmed = hasFilterOrSearch && !isMatched;
              const isCreamSelected =
                isDrawerOpen || hasSelectedGuest || (hasFilterOrSearch && isMatched);

              return (
                <g
                  key={table.tableId}
                  transform={`translate(${table.x}, ${table.y})`}
                  onClick={() => onSelectTable(table.tableId)}
                  style={{
                    cursor: "pointer",
                    opacity: dimmed ? 0.25 : 1,
                    transition: "opacity 160ms ease-out",
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${table.tableId}, ${colors.label}, ${used} of ${table.capacity} seats${
                    table.wheelchairAccessible ? ", wheelchair accessible" : ""
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectTable(table.tableId);
                    }
                  }}
                >
                  {nz === "warm" && (
                    <circle
                      r={tableRadius + 7}
                      fill="#F6C3A0"
                      fillOpacity="0.24"
                    />
                  )}

                  {/* Selected / Highlighted table ring (Cream #FFFBF5, or Rose #C9456F if moved-impacted) */}
                  {(isCreamSelected || isImpacted) && (
                    <circle
                      r={tableRadius + 7}
                      fill="none"
                      stroke={isImpacted ? "#C9456F" : "#FFFBF5"}
                      strokeWidth="5"
                    />
                  )}

                  <circle
                    r={tableRadius}
                    fill={colors.fill}
                    stroke={
                      isImpacted
                        ? "#C9456F"
                        : isCreamSelected
                          ? "#FFFBF5"
                          : colors.stroke
                    }
                    strokeWidth={isCreamSelected || isImpacted ? 2.5 : 1.75}
                  />

                  <text
                    y={-2}
                    textAnchor="middle"
                    fill="#1E2A28"
                    fontSize="21"
                    fontWeight="700"
                  >
                    {table.tableId}
                  </text>

                  <text
                    y={18}
                    textAnchor="middle"
                    fill="#1E2A28"
                    fontSize="14.5"
                    fontWeight="600"
                  >
                    {used}/{table.capacity}
                  </text>

                  {table.wheelchairAccessible && (
                    <g transform={`translate(${tableRadius - 9}, ${-tableRadius + 9})`}>
                      <circle
                        r="13"
                        fill="#FFFFFF"
                        stroke="#0F5A4F"
                        strokeWidth="2"
                      />
                      <text
                        y="4.5"
                        textAnchor="middle"
                        fill="#0F5A4F"
                        fontSize="13.5"
                        fontWeight="700"
                      >
                        ♿
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Dotted Rose "kept apart" Arc & Name Tags */}
            {uncleLink && uncleLink.apart && (() => {
              const ax = uncleLink.uncleA.table.x;
              const ay = uncleLink.uncleA.table.y;
              const bx = uncleLink.uncleB.table.x;
              const by = uncleLink.uncleB.table.y;
              const sameRow = Math.abs(ay - by) < 60;
              const midX = (ax + bx) / 2;
              const ctrlY = sameRow ? (ay + by) / 2 + 88 : (ay + by) / 2 - 20;
              const labelY = sameRow ? (ay + by) / 2 + 44 : (ay + by) / 2 - 12;
              return (
                <g style={{ pointerEvents: "none" }}>
                  <path
                    d={`M ${ax} ${ay} Q ${midX} ${ctrlY} ${bx} ${by}`}
                    fill="none"
                    stroke="#C9456F"
                    strokeWidth="2.8"
                    strokeDasharray="6 6"
                  />

                  <g transform={`translate(${midX}, ${labelY})`}>
                    <rect
                      x="-48"
                      y="-13"
                      width="96"
                      height="24"
                      rx="12"
                      fill="#FFFFFF"
                      stroke="#C9456F"
                      strokeWidth="1.8"
                    />
                    <text
                      y="4"
                      textAnchor="middle"
                      fill="#C9456F"
                      fontSize="13"
                      fontWeight="700"
                    >
                      kept apart
                    </text>
                  </g>

                  {[uncleLink.uncleA, uncleLink.uncleB].map((u) => (
                    <g
                      key={u.guest.guestId}
                      transform={`translate(${u.table.x}, ${u.table.y + tableRadius + 15})`}
                    >
                      <rect
                        x="-58"
                        y="-11"
                        width="116"
                        height="22"
                        rx="11"
                        fill="#FFFFFF"
                        stroke="#C9456F"
                        strokeWidth="1.5"
                      />
                      <text
                        y="4"
                        textAnchor="middle"
                        fill="#1E2A28"
                        fontSize="12.5"
                        fontWeight="700"
                      >
                        {u.shortTag}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })()}

            {/* Late RSVP Move Trajectory Arrows */}
            {moveArrows.map(({ from, to, names }) => {
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const dist = Math.hypot(dx, dy) || 1;
              const ux = dx / dist;
              const uy = dy / dist;
              const x1 = from.x + ux * (tableRadius + 4);
              const y1 = from.y + uy * (tableRadius + 4);
              const x2 = to.x - ux * (tableRadius + 8);
              const y2 = to.y - uy * (tableRadius + 8);
              const midX = (x1 + x2) / 2 - uy * 26;
              const midY = (y1 + y2) / 2 + ux * 26;
              return (
                <g key={`${from.tableId}-${to.tableId}`} style={{ pointerEvents: "none" }}>
                  <path
                    d={`M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`}
                    fill="none"
                    stroke="#C9456F"
                    strokeWidth="3.2"
                    strokeDasharray="7 4"
                    markerEnd="url(#moveArrowHead)"
                  />
                  <rect
                    x={midX - 42}
                    y={midY - 12}
                    width="84"
                    height="24"
                    rx="12"
                    fill="#C9456F"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <text
                    x={midX}
                    y={midY + 4}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12.5"
                    fontWeight="600"
                  >
                    {names.length} moved
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Clean Hall Legend Inside Dark Emerald Panel */}
        <div className="flex flex-wrap items-center justify-between gap-sm pt-xs text-body-sm text-light-background">
          <div className="flex flex-wrap items-center gap-sm">
            <span className="inline-flex items-center gap-xs px-sm py-1 rounded-full bg-light-background/10 border border-light-background/20">
              <span className="w-3.5 h-3.5 rounded-full bg-warm-zone border border-light-background/50" />
              Warm apricot (near heaters)
            </span>
            <span className="inline-flex items-center gap-xs px-sm py-1 rounded-full bg-light-background/10 border border-light-background/20">
              <span className="w-3.5 h-3.5 rounded-full bg-neutral-zone border border-light-background/50" />
              Neutral sand
            </span>
            <span className="inline-flex items-center gap-xs px-sm py-1 rounded-full bg-light-background/10 border border-light-background/20">
              <span className="w-3.5 h-3.5 rounded-full bg-draught-zone border border-light-background/50" />
              Draughty sage (near doors)
            </span>
            <span className="inline-flex items-center gap-xs px-sm py-1 rounded-full bg-light-background/10 border border-light-background/20">
              <Accessibility className="w-4 h-4 text-draught-zone" aria-hidden="true" />
              Wheelchair accessible
            </span>
            {uncleLink && (
              <span className="inline-flex items-center gap-xs px-sm py-1 rounded-full bg-light-background/10 border border-light-background/20">
                <span className="inline-block w-4 border-t-2 border-dashed border-rose" />
                Uncles kept apart
              </span>
            )}
          </div>
          <span className="text-body-sm text-light-background/80">
            Tap any table to inspect its guests
          </span>
        </div>
      </div>
    </section>
  );
};
