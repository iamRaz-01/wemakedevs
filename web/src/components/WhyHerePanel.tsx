import React from "react";
import { Accessibility, HelpCircle, Pin, ThermometerSnowflake } from "lucide-react";
import { formatPlainText, getAvatarStyle, getGuestInitials } from "../familyNames";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  SeatingPlan,
  WeddingEvent,
  WeddingTable,
} from "../types";

interface WhyHerePanelProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  selectedGuestId: string | null;
  hasDrawerOpen?: boolean;
  onSelectGuest: (guestId: string) => void;
  onPinGuest: (guestId: string, tableId: string | null) => void;
}

const MUST_HAVE_TIP =
  "Must-haves can never be broken, such as table capacities, wheelchair access, and keeping specific pairs apart.";
const NICE_TO_HAVE_TIP =
  "Nice-to-haves guide the best comfort trade-off—like warm seats for elders and sitting with family—when warm tables are scarce.";

function buildHandwrittenQuote(
  guest: Guest,
  table: WeddingTable | undefined,
  plainExplanation: string
): string {
  const first = guest.name.split(" ")[0] ?? guest.name;
  const lower = plainExplanation.toLowerCase();
  if (guest.wheelchair && table) {
    return `${first} needs wheelchair room, so we saved two cozy spaces at accessible ${table.tableId}.`;
  }
  if ((guest.noDraught || lower.includes("warm")) && table?.zone === "warm") {
    return `${first} feels the winter chill—tucking them near the warm stage heaters keeps them comfortable.`;
  }
  if (lower.includes("away from draughts") || table?.zone === "neutral") {
    return `${first} stays away from the garden door draughts while sitting right with family.`;
  }
  if (table && (table.zone === "draught" || table.zone === "draughty")) {
    return `${first} takes a lively table near the doors so elders can keep the warmest spots.`;
  }
  return plainExplanation;
}

export const WhyHerePanel: React.FC<WhyHerePanelProps> = ({
  event,
  plan,
  diff,
  familyNames,
  selectedGuestId,
  hasDrawerOpen = true,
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
  const familyDisplayName = familyNames.get(guest.familyId) ?? guest.familyId;
  const movedEntry = diff?.moved.find((m) => m.guestId === guest.guestId);
  const addedEntry = diff?.added.find((a) => a.guestId === guest.guestId);

  const zone = table?.zone ?? "neutral";
  const isWarm = zone === "warm";
  const isDraught = zone === "draught" || zone === "draughty";

  const zoneBadgeStyle = isWarm
    ? "bg-warm-zone text-light-on-surface"
    : isDraught
      ? "bg-draught-zone text-light-on-surface"
      : "bg-neutral-zone text-light-on-surface";

  const zoneLabel = isWarm ? "Warm apricot" : isDraught ? "Draughty sage" : "Neutral sand";

  const plainExplanation = assignment?.explanation
    ? formatPlainText(assignment.explanation, familyNames)
    : "Guest does not currently have an active seat.";

  const handwrittenQuote = buildHandwrittenQuote(guest, table, plainExplanation);
  const initials = getGuestInitials(guest.name);
  const avatarStyle = getAvatarStyle(guest.name);

  return (
    <aside
      aria-label="Why Here Guest Inspector"
      className={`relative mt-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg pt-xl shadow-md flex flex-col gap-sm ${
        hasDrawerOpen ? "lg:max-h-[49vh]" : "lg:max-h-[calc(100vh-2.5rem)]"
      }`}
    >
      {/* Decorative Push Pin at Top Center */}
      <div
        aria-hidden="true"
        className="absolute -top-3 left-1/2 -translate-x-1/2 flex flex-col items-center z-10"
      >
        <span className="w-4 h-4 rounded-full bg-light-primary border-2 border-light-surface-container-lowest shadow-sm" />
        <span className="w-0.5 h-2 bg-light-on-surface/50" />
      </div>

      {/* Faint bottom-right Paisley corner ornament clipped cleanly below text */}
      <img
        src="/art/paisley.png"
        width={120}
        height={120}
        loading="lazy"
        decoding="async"
        alt=""
        aria-hidden="true"
        className="hidden sm:block pointer-events-none select-none opacity-[0.06] w-24 h-24 object-contain absolute bottom-1 right-1"
      />

      {/* Header: Why here? + Meera's scrapbook note + Kalash */}
      <div className="relative z-10 flex items-baseline justify-between gap-sm border-b border-light-outline-variant pb-xs flex-wrap shrink-0">
        <h2 className="font-headline text-headline-md text-light-primary">Why here?</h2>
        <span className="inline-flex items-center gap-xs font-body text-body-sm font-medium text-light-on-surface-variant">
          <img
            src="/art/kalash.png"
            width={20}
            height={27}
            loading="lazy"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="w-5 h-[27px] object-contain shrink-0 pointer-events-none select-none"
          />
          <span>Meera&apos;s scrapbook note</span>
        </span>
      </div>

      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto pr-xs scrollbar-thin flex flex-col gap-md">
        {/* Guest Header with Deterministic Initials Circle */}
        <div className="flex items-center gap-md">
          <span
            aria-hidden="true"
            style={avatarStyle}
            className="w-11 h-11 rounded-full border border-light-outline-variant text-label-lg font-bold flex items-center justify-center shrink-0 shadow-sm"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <h3 className="font-body font-semibold text-body-lg text-light-on-surface leading-snug">
              {guest.name}
            </h3>
            <p className="text-body-sm text-light-on-surface-variant capitalize">
              <span className="font-semibold text-light-on-surface">{familyDisplayName}</span> · {guest.role} · {guest.side} side
            </p>
          </div>
        </div>

        {/* Quote in Playfair Display Italic + Full Real Rationale Below in DM Sans */}
        <blockquote className="rounded-[18px] bg-light-surface-container-low border border-light-outline-variant p-md shadow-sm flex flex-col gap-xs">
          <p className="font-headline italic text-[18px] text-light-on-surface leading-snug font-normal">
            &ldquo;{handwrittenQuote}&rdquo;
          </p>
          <p className="text-body-sm text-light-on-surface border-t border-light-outline-variant pt-xs">
            {plainExplanation}
          </p>
          {movedEntry && (
            <p className="text-body-sm text-rose">
              <strong>Moved note:</strong> {formatPlainText(movedEntry.reason, familyNames)}
            </p>
          )}
          {addedEntry && (
            <p className="text-body-sm text-light-on-surface">
              <strong>Arrival note:</strong> {formatPlainText(addedEntry.reason, familyNames)}
            </p>
          )}
        </blockquote>

        {/* Must-have / Nice-to-have Badges */}
        <div className="flex flex-wrap gap-xs">
          {guest.wheelchair && (
            <span
              title={MUST_HAVE_TIP}
              className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm"
            >
              <Accessibility className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
              Must-have: Wheelchair (2 seats)
            </span>
          )}
          {guest.noDraught && (
            <span
              title={NICE_TO_HAVE_TIP}
              className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm"
            >
              <ThermometerSnowflake className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
              Nice-to-have: Away from doors
            </span>
          )}
          {guest.avoidGuestIds.length > 0 && (
            <span
              title={MUST_HAVE_TIP}
              className="sticker-chip px-sm py-xs bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm"
            >
              Must-have: Keep apart
            </span>
          )}
          {addedEntry && (
            <span className="sticker-chip px-sm py-xs bg-light-primary text-light-on-primary border-light-primary font-label text-label-sm">
              Just arrived
            </span>
          )}
          {movedEntry && (
            <span className="sticker-chip px-sm py-xs bg-rose text-light-on-primary border-rose font-label text-label-sm">
              Moved {movedEntry.fromTableId} &rarr; {movedEntry.toTableId}
            </span>
          )}
        </div>

        {/* Assigned Table Box */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[18px] p-md flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <span className="text-body-sm text-light-on-surface-variant">Seated at</span>
            <span className={`px-sm py-0.5 rounded-full border border-light-outline-variant font-label text-label-sm ${zoneBadgeStyle}`}>
              {zoneLabel}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-sm">
            <p className="font-headline text-headline-sm text-light-on-surface">
              {table ? `${table.tableId} · ${table.label}` : "Unseated"}
            </p>
            {table && (
              <span className="text-body-sm font-medium text-light-on-surface tabular-nums">
                Warmth {table.warmthScore}/10
              </span>
            )}
          </div>
        </div>

        {/* Pin Table Override */}
        <div className="flex flex-col gap-xs">
          <label
            htmlFor="inspector-pin-select"
            className="inline-flex items-center gap-xs font-label text-label-md text-light-on-surface"
            title={MUST_HAVE_TIP}
          >
            <Pin className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
            <span>Lock to a table (Must-have)</span>
            <HelpCircle className="w-3.5 h-3.5 text-light-on-surface-variant" aria-hidden="true" />
          </label>
          <select
            id="inspector-pin-select"
            value={guest.pinnedTableId ?? ""}
            disabled={guest.rsvpStatus === "cancelled"}
            onChange={(e) => onPinGuest(guest.guestId, e.target.value ? e.target.value : null)}
            className="w-full px-md py-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-40"
          >
            <option value="">Automatic (best fit)</option>
            {event.tables.map((t) => (
              <option key={t.tableId} value={t.tableId}>
                Lock to {t.tableId} · {t.label} ({t.zone})
              </option>
            ))}
          </select>
        </div>

        {/* Family Members */}
        <div className="flex flex-col gap-xs">
          <span className="font-semibold text-body-md text-light-on-surface">
            {familyDisplayName} ({familyMembers.length})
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
                      : "bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-light-primary"
                  }`}
                >
                  {fm.name.split(" ")[0]} ({fmAssign?.tableId ?? "—"})
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
