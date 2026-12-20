import React, { useMemo, useState } from "react";
import { Accessibility, Ban, Flame, Pin, Search } from "lucide-react";
import { getAvatarStyle, getGuestInitials } from "../familyNames";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
  WeddingTable,
} from "../types";
import { PlumTabToolbar, type WorkspaceTab } from "./FloorPlan";

interface GuestListProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  highlightedCount: number;
  selectedGuestId: string | null;
  onSelectGuest: (guestId: string) => void;
  onChangeRsvp: (guestId: string, status: RsvpStatus) => void;
  onPinGuest: (guestId: string, tableId: string | null) => void;
}

type GuestFilter = "all" | "wheelchair" | "elder" | "late" | "changed" | "cancelled";

const PAGE_BATCH = 40;
const TAPE_CLASSES = [
  "washi-tape",
  "washi-tape washi-tape-sage",
  "washi-tape washi-tape-mint",
  "washi-tape washi-tape-sand",
];
const CARD_TILTS = [
  "sm:-rotate-[1.4deg]",
  "sm:rotate-[1.2deg]",
  "sm:-rotate-[0.8deg]",
  "sm:rotate-[1.4deg]",
];

function shortMoodNote(guest: Guest, table: WeddingTable | undefined): string {
  const first = guest.name.split(" ")[0] ?? guest.name;
  if (guest.rsvpStatus === "cancelled") {
    return `${first} marked unable to attend`;
  }
  if (guest.wheelchair) {
    return table
      ? `${first} sits at accessible ${table.tableId}`
      : `${first} needs accessible room`;
  }
  if (guest.noDraught && table?.zone === "warm") {
    return `${first} stays cozy near the heaters`;
  }
  if (table?.zone === "warm") {
    return `${first} enjoys a warm front spot`;
  }
  if (table?.zone === "draught" || table?.zone === "draughty") {
    return `${first} sits near the breezy doors`;
  }
  return `${first} sits together with family`;
}

export const GuestList: React.FC<GuestListProps> = ({
  event,
  plan,
  diff,
  familyNames,
  activeTab,
  onTabChange,
  highlightedCount,
  selectedGuestId,
  onSelectGuest,
  onChangeRsvp,
  onPinGuest,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GuestFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH);

  const assignmentByGuest = useMemo(
    () => new Map<string, GuestAssignment>(plan.assignments.map((a) => [a.guestId, a])),
    [plan.assignments]
  );
  const tableById = useMemo(
    () => new Map(event.tables.map((t) => [t.tableId, t])),
    [event.tables]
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
      const famName = (familyNames.get(g.familyId) ?? g.familyId).toLowerCase();
      return (
        g.name.toLowerCase().includes(q) ||
        famName.includes(q) ||
        g.familyId.toLowerCase().includes(q) ||
        assignedTid.toLowerCase().includes(q)
      );
    });
  }, [event.guests, filter, q, movedIds, addedIds, assignmentByGuest, familyNames]);

  const visibleSlice = filteredGuests.slice(0, visibleCount);
  const remaining = Math.max(0, filteredGuests.length - visibleSlice.length);

  return (
    <section className="flex flex-col gap-lg">
      {/* Unified Deep Emerald Toolbar (matches Hall map header smoothly) */}
      <div className="bg-map-panel rounded-[26px] p-md sm:p-lg shadow-lg flex flex-col gap-md border border-light-primary/20">
        <PlumTabToolbar
          activeTab={activeTab}
          onTabChange={onTabChange}
          guestCount={event.guests.length}
          highlightedCount={highlightedCount}
          totalTables={event.tables.length}
        />

        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div
            className="flex flex-wrap items-center gap-xs"
            role="group"
            aria-label="Guest list filters"
          >
            {(
              [
                ["all", "All guests"],
                ["wheelchair", "Wheelchair"],
                ["elder", "Elders & comfort"],
                ["late", "Late arrivals"],
                ["changed", "Moved or added"],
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
                    setVisibleCount(PAGE_BATCH);
                  }}
                  className={`px-md py-1 rounded-full border font-label text-label-sm transition-colors ${
                    pressed
                      ? "bg-light-primary text-light-on-primary border-light-background/70"
                      : "bg-transparent text-light-background border-light-background/35 hover:border-light-background/70"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:flex-initial sm:w-72">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_BATCH);
              }}
              placeholder="Search guest, family, or table"
              className="w-full pl-9 pr-3 py-1 rounded-full bg-light-surface-bright border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>
        </div>

        <p className="text-body-sm text-light-background/80 tabular-nums">
          {filteredGuests.length
            ? `Showing ${visibleSlice.length} of ${filteredGuests.length} guest notes`
            : "No matching guest notes"}
        </p>
      </div>

      {/* Masonry Mood Board (1 col mobile, 2 cols tablet, 3 cols wide) */}
      {visibleSlice.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-xl shadow-md text-center text-body-md text-light-on-surface">
          No guests match the selected filter and search query.
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 xl:columns-3 gap-lg space-y-lg pt-md px-sm">
          {visibleSlice.map((g, idx) => {
            const assignment = assignmentByGuest.get(g.guestId);
            const table = assignment ? tableById.get(assignment.tableId) : undefined;
            const isSelected = g.guestId === selectedGuestId;
            const isMoved = movedIds.has(g.guestId);
            const isAdded = addedIds.has(g.guestId);
            const familyLabel = familyNames.get(g.familyId) ?? g.familyId;
            const tiltClass = `${CARD_TILTS[idx % CARD_TILTS.length]} sm:hover:rotate-0`;
            const tapeClass = TAPE_CLASSES[idx % TAPE_CLASSES.length];
            const quoteLine = shortMoodNote(g, table);
            const initials = getGuestInitials(g.name);
            const avatarStyle = getAvatarStyle(g.name);

            return (
              <article
                key={g.guestId}
                onClick={() => onSelectGuest(g.guestId)}
                className={`relative break-inside-avoid inline-block w-full mt-sm cursor-pointer rounded-[22px] border px-md pt-lg pb-md shadow-md transition-all flex flex-col gap-sm ${tiltClass} ${
                  isMoved
                    ? isSelected
                      ? "bg-rose-soft border-rose ring-2 ring-rose/30"
                      : "bg-rose-soft/65 border-rose/60 hover:border-rose"
                    : isSelected
                      ? "bg-light-primary-tint border-light-primary ring-2 ring-light-primary/25"
                      : "bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary"
                }`}
              >
                {/* Washi Tape Strip */}
                <span
                  aria-hidden="true"
                  className={`${tapeClass} absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm`}
                />

                {/* Guest Identity + Table Tag */}
                <div className="flex items-start justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <span
                      aria-hidden="true"
                      style={avatarStyle}
                      className="w-9 h-9 rounded-full border border-light-outline-variant text-label-sm font-bold flex items-center justify-center shrink-0"
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-body font-semibold text-body-md text-light-on-surface leading-snug">
                        {g.name}
                      </h3>
                      <p className="text-body-sm text-light-on-surface-variant capitalize">
                        <span className="font-semibold text-light-on-surface">{familyLabel}</span> · {g.role}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-body-sm font-semibold text-light-primary shrink-0 tabular-nums">
                    {g.pinnedTableId && <Pin className="w-3.5 h-3.5" aria-hidden="true" />}
                    {g.rsvpStatus === "cancelled" ? "—" : assignment?.tableId ?? "—"}
                  </span>
                </div>

                {/* Quote in Playfair Display Italic */}
                <p className="font-headline italic text-[17px] leading-snug text-light-primary font-normal">
                  &ldquo;{quoteLine}&rdquo;
                </p>

                {/* Status / Needs Stickers */}
                <div className="flex flex-wrap items-center gap-xs">
                  {isAdded && (
                    <span className="px-sm py-0.5 rounded-full bg-light-primary text-light-on-primary text-label-sm">
                      New
                    </span>
                  )}
                  {isMoved && (
                    <span className="px-sm py-0.5 rounded-full bg-rose text-light-on-primary text-label-sm">
                      Moved
                    </span>
                  )}
                  {g.wheelchair && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface text-label-sm">
                      <Accessibility className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                      Wheelchair
                    </span>
                  )}
                  {g.noDraught && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-warm-zone-container/45 border border-light-outline-variant text-light-on-surface text-label-sm">
                      <Flame className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                      Warm &amp; quiet
                    </span>
                  )}
                  {g.avoidGuestIds.length > 0 && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-light-surface-container-low border border-rose/45 text-rose text-label-sm">
                      <Ban className="w-3.5 h-3.5 text-rose" aria-hidden="true" />
                      Keep apart
                    </span>
                  )}
                </div>

                {/* Inline RSVP & Pin Controls */}
                <div
                  className="pt-xs border-t border-light-outline-variant grid grid-cols-2 gap-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    aria-label={`RSVP status for ${g.name}`}
                    value={g.rsvpStatus}
                    onChange={(e) => onChangeRsvp(g.guestId, e.target.value as RsvpStatus)}
                    className="w-full min-w-0 px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="late_add">Late RSVP</option>
                    <option value="cancelled">Cancelled</option>
                  </select>

                  <select
                    aria-label={`Lock table for ${g.name}`}
                    value={g.pinnedTableId ?? ""}
                    disabled={g.rsvpStatus === "cancelled"}
                    onChange={(e) =>
                      onPinGuest(g.guestId, e.target.value ? e.target.value : null)
                    }
                    className="w-full min-w-0 px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface disabled:opacity-40 focus:outline-none focus:border-light-primary"
                  >
                    <option value="">Automatic</option>
                    {event.tables.map((t) => (
                      <option key={t.tableId} value={t.tableId}>
                        {t.tableId}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Show More Button (renders 40 at a time) */}
      {remaining > 0 && (
        <div className="flex justify-center pt-xs">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_BATCH)}
            className="px-xl py-sm rounded-full bg-light-primary text-light-background font-label text-label-md hover:bg-light-primary-container transition-colors shadow-sm"
          >
            Show more ({Math.min(PAGE_BATCH, remaining)} more · {remaining} left)
          </button>
        </div>
      )}
    </section>
  );
};
