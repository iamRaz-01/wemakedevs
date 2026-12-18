import React from "react";
import {
  Accessibility,
  ArrowRight,
  Flame,
  Pin,
  Sparkles,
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

  const initials = guest.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <aside className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Indigo Spotlight Header */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 p-4 text-white">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-rose-300" />
            Why Here?
          </span>
          <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-white">
            {guest.guestId}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-rose-500 font-display text-sm font-bold text-white shadow">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold text-white">{guest.name}</h2>
            <p className="text-xs capitalize text-indigo-200">
              {guest.familyId} &middot; {guest.side} side &middot; {guest.role}
            </p>
          </div>
        </div>

        {/* Trait Badges */}
        {(guest.wheelchair ||
          guest.noDraught ||
          guest.warmthPreference === 2 ||
          guest.avoidGuestIds.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {guest.wheelchair && (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 px-2.5 py-0.5 text-[11px] font-medium text-teal-100">
                <Accessibility className="h-3 w-3" /> Wheelchair (2u)
              </span>
            )}
            {guest.noDraught && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-medium text-sky-100">
                <Wind className="h-3 w-3" /> No Draught
              </span>
            )}
            {guest.warmthPreference === 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-100">
                <Flame className="h-3 w-3" /> Warm Priority
              </span>
            )}
            {guest.avoidGuestIds.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-2.5 py-0.5 text-[11px] font-medium text-rose-100">
                <Zap className="h-3 w-3" /> Separation Rule
              </span>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {/* Table Assignment & Rationale */}
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Assigned Table
              </div>
              <div className="font-display text-base font-bold text-slate-900">
                {table ? `${table.label} (${table.tableId})` : "Unseated"}
              </div>
            </div>
            {table && (
              <div className="text-right text-[11px]">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 font-semibold capitalize ${
                    table.zone === "warm"
                      ? "bg-amber-100 text-amber-800"
                      : table.zone === "draught"
                        ? "bg-sky-100 text-sky-800"
                        : "bg-indigo-100 text-indigo-800"
                  }`}
                >
                  {table.zone}
                </span>
                <div className="mt-0.5 text-slate-500">Warmth {table.warmthScore}/10</div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-relaxed text-slate-700">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600">
              Solver Rationale
            </div>
            {assignment?.explanation ?? "Guest currently has no active seat assignment."}
          </div>

          {movedEntry && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <span>Re-seated</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-800">
                  {movedEntry.fromTableId} <ArrowRight className="h-3 w-3" />{" "}
                  {movedEntry.toTableId}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-900">
                {movedEntry.reason}
              </p>
            </div>
          )}

          {addedEntry && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
              <div className="font-semibold">
                Added via Late RSVP &rarr; {addedEntry.toTableId}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-900">
                {addedEntry.reason}
              </p>
            </div>
          )}
        </div>

        {/* Pin Control */}
        <div className="p-4">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Pin className="h-3 w-3 text-indigo-600" />
            Pin Override
          </label>
          <select
            value={guest.pinnedTableId ?? ""}
            disabled={guest.rsvpStatus === "cancelled"}
            onChange={(e) => onPinGuest(guest.guestId, e.target.value ? e.target.value : null)}
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-40"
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
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Users className="h-3 w-3 text-indigo-600" />
            <span>
              {guest.familyId} ({familyMembers.length} members)
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {familyMembers.map((fm) => (
              <button
                key={fm.guestId}
                type="button"
                onClick={() => onSelectGuest(fm.guestId)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  fm.guestId === guest.guestId
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                }`}
              >
                {fm.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
