import React from "react";
import {
  Accessibility,
  ArrowRight,
  Flame,
  Pin,
  Users,
  Wind,
  Zap,
} from "lucide-react";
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

  return (
    <aside className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(43,6,16,0.05)]">
      {/* Header & Guest Identity */}
      <div className="p-4">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          <span>Why Here</span>
          <span className="font-mono text-stone-500">{guest.guestId}</span>
        </div>

        <h2 className="mt-1.5 font-display text-xl font-bold leading-snug text-maroon-900">
          {guest.name}
        </h2>
        <p className="mt-0.5 text-xs capitalize text-stone-600">
          {guest.familyId} &middot; {guest.side} side &middot; {guest.role}
        </p>

        {/* Trait tags */}
        {(guest.wheelchair ||
          guest.noDraught ||
          guest.warmthPreference === 2 ||
          guest.avoidGuestIds.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {guest.wheelchair && (
              <span className="inline-flex items-center gap-1 rounded-full border border-maroon-200 bg-maroon-50 px-2.5 py-0.5 text-[11px] font-medium text-maroon-900">
                <Accessibility className="h-3 w-3" /> Wheelchair (2u)
              </span>
            )}
            {guest.noDraught && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-900">
                <Wind className="h-3 w-3" /> No Draught
              </span>
            )}
            {guest.warmthPreference === 2 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                <Flame className="h-3 w-3" /> Warm Priority
              </span>
            )}
            {guest.avoidGuestIds.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
                <Zap className="h-3 w-3" /> Separation Rule
              </span>
            )}
          </div>
        )}
      </div>

      {/* Table Placement & Solver Rationale */}
      <div className="space-y-3 p-4">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              Table
            </div>
            <div className="mt-0.5 font-display text-base font-bold text-stone-900">
              {table ? `${table.label} (${table.tableId})` : "Unseated"}
            </div>
          </div>
          {table && (
            <div className="text-right text-[11px] text-stone-600">
              <div className="capitalize font-semibold text-stone-800">{table.zone} zone</div>
              <div>Warmth {table.warmthScore}/10</div>
            </div>
          )}
        </div>

        <blockquote className="border-l-2 border-gold-500 pl-3 text-xs leading-relaxed text-stone-700">
          {assignment?.explanation ?? "Guest currently has no active seat assignment."}
        </blockquote>

        {movedEntry && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <div className="flex items-center gap-1.5 font-semibold">
              <span>Re-seated</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-900">
                {movedEntry.fromTableId} <ArrowRight className="h-3 w-3" /> {movedEntry.toTableId}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-900">
              {movedEntry.reason}
            </p>
          </div>
        )}

        {addedEntry && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
            <div className="font-semibold">Added via Late RSVP &rarr; {addedEntry.toTableId}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-900">
              {addedEntry.reason}
            </p>
          </div>
        )}
      </div>

      {/* Pin Control */}
      <div className="p-4">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          <Pin className="h-3 w-3 text-gold-600" />
          Pin Override
        </label>
        <select
          value={guest.pinnedTableId ?? ""}
          disabled={guest.rsvpStatus === "cancelled"}
          onChange={(e) => onPinGuest(guest.guestId, e.target.value ? e.target.value : null)}
          className="mt-2 w-full rounded-lg border border-stone-200 bg-ivory px-3 py-1.5 text-xs text-stone-800 focus:border-maroon-700 focus:outline-none disabled:opacity-40"
        >
          <option value="">Auto-assign by solver</option>
          {event.tables.map((t) => (
            <option key={t.tableId} value={t.tableId}>
              {t.tableId} &middot; {t.zone} ({t.wheelchairAccessible ? "Accessible" : "Standard"})
            </option>
          ))}
        </select>
      </div>

      {/* Family Members */}
      <div className="p-4">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          <Users className="h-3 w-3" />
          <span>
            {guest.familyId} ({familyMembers.length})
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {familyMembers.map((fm) => (
            <button
              key={fm.guestId}
              type="button"
              onClick={() => onSelectGuest(fm.guestId)}
              className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                fm.guestId === guest.guestId
                  ? "border-maroon-900 bg-maroon-900 text-white font-semibold"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300"
              }`}
            >
              {fm.name}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
