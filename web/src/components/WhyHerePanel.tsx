import React from "react";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  SeatingPlan,
  WeddingEvent,
} from "../types";

interface WhyHerePanelProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  selectedGuestId: string | null;
  onSelectGuest: (guestId: string) => void;
  onPinGuest: (guestId: string, tableId: string | null) => void;
}

export const WhyHerePanel: React.FC<WhyHerePanelProps> = ({
  event,
  plan,
  diff,
  selectedGuestId,
  onSelectGuest,
  onPinGuest,
}) => {
  const guest: Guest | undefined =
    event.guests.find((g) => g.guestId === selectedGuestId) ?? event.guests[0];

  if (!guest) return null;

  const assignment: GuestAssignment | undefined = plan.assignments.find(
    (a) => a.guestId === guest.guestId
  );
  const table = event.tables.find((t) => t.tableId === assignment?.tableId);
  const familyMembers = event.guests.filter((g) => g.familyId === guest.familyId);
  const movedEntry = diff?.moved.find((m) => m.guestId === guest.guestId);
  const addedEntry = diff?.added.find((a) => a.guestId === guest.guestId);

  const zone = table?.zone ?? "neutral";
  const isWarm = zone === "warm";
  const isDraught = zone === "draught" || zone === "draughty";

  const zoneBadgeClass = isWarm
    ? "bg-warm-zone-container text-on-warm-zone-container"
    : isDraught
      ? "bg-draught-zone-container text-on-draught-zone-container"
      : "bg-light-surface-container text-light-on-surface-variant";

  const zoneLabel = isWarm ? "Warm Zone" : isDraught ? "Draughty Zone" : "Neutral Zone";

  return (
    <aside
      aria-label="Why Here Guest Inspector"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-lg shadow-sm flex flex-col gap-lg"
    >
      <div className="flex items-center justify-between gap-sm border-b border-light-outline-variant pb-md">
        <div className="flex items-center gap-xs">
          <span
            className="material-symbols-outlined text-[20px] text-light-primary"
            aria-hidden="true"
          >
            psychology
          </span>
          <h2 className="font-headline text-headline-sm text-light-on-surface">Why Here?</h2>
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">
          {guest.guestId}
        </span>
      </div>

      {/* Guest Header */}
      <div className="flex flex-col gap-xs">
        <h3 className="font-headline text-headline-md text-light-on-surface">{guest.name}</h3>
        <p className="text-body-sm capitalize text-light-on-surface-variant">
          {guest.familyId} &middot; {guest.side} Side &middot; {guest.role}
        </p>

        <div className="flex flex-wrap gap-xs pt-xs">
          {guest.wheelchair && (
            <span className="px-sm py-xs rounded-full bg-light-primary-tint text-light-on-primary-tint font-label text-label-sm">
              Wheelchair (2 units)
            </span>
          )}
          {guest.noDraught && (
            <span className="px-sm py-xs rounded-full bg-warm-zone-container text-on-warm-zone-container font-label text-label-sm">
              No Draught
            </span>
          )}
          {guest.warmthPreference === 2 && (
            <span className="px-sm py-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
              Warm Request
            </span>
          )}
          {guest.avoidGuestIds.length > 0 && (
            <span className="px-sm py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
              Separation Rule
            </span>
          )}
          {addedEntry && (
            <span className="px-sm py-xs rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm">
              New Late RSVP
            </span>
          )}
          {movedEntry && (
            <span className="px-sm py-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
              Moved ({movedEntry.fromTableId} &rarr; {movedEntry.toTableId})
            </span>
          )}
        </div>
      </div>

      {/* Assigned Table Card */}
      <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-md flex flex-col gap-sm">
        <div className="flex items-center justify-between gap-sm">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Assigned Table
          </span>
          <span className={`px-sm py-xs rounded-full font-label text-label-sm ${zoneBadgeClass}`}>
            {zoneLabel}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-sm">
          <p className="font-headline text-headline-sm text-light-on-surface">
            {table ? `${table.tableId} · ${table.label}` : "Unseated"}
          </p>
          {table && (
            <span className="font-mono text-mono-md text-warm-zone tabular-nums">
              Warmth {table.warmthScore}/10
            </span>
          )}
        </div>
      </div>

      {/* Plain-English Solver Rationale */}
      <div className="bg-light-primary-tint border border-light-outline-variant rounded-md p-md flex flex-col gap-xs">
        <div className="flex items-center gap-xs">
          <span
            className="material-symbols-outlined text-[16px] text-light-on-primary-tint"
            aria-hidden="true"
          >
            lightbulb
          </span>
          <span className="font-label text-label-md text-light-on-primary-tint">
            Solver Rationale
          </span>
        </div>
        <p className="text-body-md text-light-on-primary-tint text-pretty">
          {assignment?.explanation ?? "Guest currently has no active seat assignment."}
        </p>
        {movedEntry && (
          <p className="pt-xs border-t border-light-outline-variant/50 text-body-sm text-light-on-primary-tint">
            <strong>Re-solve note:</strong> {movedEntry.reason}
          </p>
        )}
        {addedEntry && (
          <p className="pt-xs border-t border-light-outline-variant/50 text-body-sm text-light-on-primary-tint">
            <strong>Late RSVP note:</strong> {addedEntry.reason}
          </p>
        )}
      </div>

      {/* Manual Pin Override */}
      <div className="flex flex-col gap-xs">
        <label
          htmlFor="inspector-pin-select"
          className="font-label text-label-md text-light-on-surface"
        >
          Manual Pin Override
        </label>
        <select
          id="inspector-pin-select"
          value={guest.pinnedTableId ?? ""}
          disabled={guest.rsvpStatus === "cancelled"}
          onChange={(e) => onPinGuest(guest.guestId, e.target.value ? e.target.value : null)}
          className="w-full px-md py-sm rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-40"
        >
          <option value="">Auto (Solver Optimized)</option>
          {event.tables.map((t) => (
            <option key={t.tableId} value={t.tableId}>
              Pin to {t.tableId} &middot; {t.label} ({t.zone})
            </option>
          ))}
        </select>
      </div>

      {/* Clickable Family Member Chips */}
      <div className="flex flex-col gap-xs">
        <span className="font-label text-label-md text-light-on-surface">
          Family Members (<span className="font-mono">{guest.familyId}</span>)
        </span>
        <div className="flex flex-wrap gap-xs">
          {familyMembers.map((fm) => {
            const active = fm.guestId === guest.guestId;
            const fmAssign = plan.assignments.find((a) => a.guestId === fm.guestId);
            return (
              <button
                key={fm.guestId}
                type="button"
                onClick={() => onSelectGuest(fm.guestId)}
                className={`px-sm py-xs rounded-full border font-label text-label-sm transition-colors ${
                  active
                    ? "bg-light-primary text-light-on-primary border-light-primary"
                    : "bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary"
                }`}
              >
                {fm.name.split(" ")[0]} ({fmAssign?.tableId ?? "—"})
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
