import React, { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { formatPlainText } from "../familyNames";
import type { LateRsvpDiffPayload, SeatingPlan, WeddingEvent } from "../types";

export function buildSummarySentence(event: WeddingEvent, plan: SeatingPlan): string {
  const { metrics } = plan;
  const activeCount = metrics.totalGuests;
  const peacePart =
    metrics.hardViolations === 0
      ? "Peace at every table."
      : `${metrics.hardViolations} must-have ${metrics.hardViolations === 1 ? "issue" : "issues"} need fixing.`;

  const assignMap = new Map(plan.assignments.map((a) => [a.guestId, a.tableId]));
  const ramesh = event.guests.find((g) => g.guestId === "G011");
  const suresh = event.guests.find((g) => g.guestId === "G015");
  let unclePart = "";
  if (ramesh && suresh) {
    const tA = assignMap.get("G011");
    const tB = assignMap.get("G015");
    unclePart =
      tA && tB && tA !== tB
        ? " Both uncles are on opposite sides of the hall."
        : " Both uncles still share a table.";
  } else if (metrics.familiesSplit === 0) {
    unclePart = " Every family is seated together.";
  } else {
    unclePart = ` ${metrics.familiesSplit} ${metrics.familiesSplit === 1 ? "family" : "families"} split across tables.`;
  }

  const wcTotal = event.guests.filter(
    (g) => g.wheelchair && g.rsvpStatus !== "cancelled"
  ).length;
  let wcPart = "";
  if (wcTotal > 0) {
    wcPart =
      metrics.wheelchairsSeated >= wcTotal
        ? " Every wheelchair guest has room."
        : ` ${metrics.wheelchairsSeated} of ${wcTotal} wheelchair guests have accessible seats.`;
  }

  return `All ${activeCount} guests seated. ${peacePart}${unclePart}${wcPart}`;
}

interface ScoreCardProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  onSelectGuest: (guestId: string) => void;
  onFocusTable: (tableId: string) => void;
}

export const ScoreCard: React.FC<ScoreCardProps> = ({
  diff,
  familyNames,
  onSelectGuest,
  onFocusTable,
}) => {
  const [diffExpanded, setDiffExpanded] = useState(true);

  if (!diff) return null;

  return (
    <section
      aria-label="Late RSVP changes summary"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] px-lg py-md shadow-md flex flex-col gap-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-center gap-sm flex-wrap">
          <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Plan refreshed</span>
          </span>
          <p className="text-body-lg font-semibold text-light-on-background tabular-nums">
            {diff.summary.addedCount} {diff.summary.addedCount === 1 ? "guest" : "guests"} added,
            only {diff.summary.movedCount} moved
            {diff.summary.removedCount > 0 ? ` (${diff.summary.removedCount} cancelled)` : ""}
          </p>
          <span className="text-body-sm text-light-on-surface-variant">
            ({diff.summary.unchangedCount} stayed at their table)
          </span>
        </div>

        <div className="flex items-center gap-xs flex-wrap">
          {diff.summary.tablesImpacted.map((tid) => (
            <button
              key={tid}
              type="button"
              onClick={() => onFocusTable(tid)}
              className="sticker-chip px-sm py-xs bg-light-surface-container-low font-label text-label-sm text-light-primary hover:border-light-primary"
            >
              {tid}
            </button>
          ))}
          <button
            type="button"
            aria-expanded={diffExpanded}
            onClick={() => setDiffExpanded((v) => !v)}
            className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
          >
            <span>{diffExpanded ? "Hide notes" : "Show notes"}</span>
            {diffExpanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {diffExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-md pt-sm border-t border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Guests entering ({diff.added.length})
            </span>
            <div className="flex flex-wrap gap-xs">
              {diff.added.length === 0 ? (
                <span className="text-body-sm text-light-on-surface-variant">
                  No new guests added.
                </span>
              ) : (
                diff.added.map((item) => (
                  <button
                    key={item.guestId}
                    type="button"
                    onClick={() => {
                      onSelectGuest(item.guestId);
                      onFocusTable(item.toTableId);
                    }}
                    title={formatPlainText(item.reason, familyNames)}
                    className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-surface-container-low font-label text-label-sm text-light-on-surface hover:border-light-primary"
                  >
                    <span className="px-xs rounded-full bg-light-primary text-light-on-primary">
                      New
                    </span>
                    <span>
                      {item.name} ({familyNames.get(item.familyId) ?? item.familyId})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                    <span className="font-semibold text-light-primary">{item.toTableId}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Guests shifted ({diff.moved.length})
            </span>
            <div className="flex flex-wrap gap-xs">
              {diff.moved.length === 0 ? (
                <span className="text-body-sm text-light-on-surface-variant">
                  No seated guests had to shift.
                </span>
              ) : (
                diff.moved.map((item) => (
                  <button
                    key={item.guestId}
                    type="button"
                    onClick={() => {
                      onSelectGuest(item.guestId);
                      onFocusTable(item.toTableId);
                    }}
                    title={formatPlainText(item.reason, familyNames)}
                    className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-rose-soft font-label text-label-sm text-light-on-surface border-rose/50 hover:border-rose"
                  >
                    <span className="font-semibold text-light-on-surface">{item.name}</span>
                    <span className="text-light-on-surface-variant">{item.fromTableId}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose" aria-hidden="true" />
                    <span className="font-semibold text-rose">{item.toTableId}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
