import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { formatPlainText } from "../familyNames";
import type { LateRsvpDiffPayload, SeatingPlan, WeddingEvent } from "../types";

interface ScoreCardProps {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  onSelectGuest: (guestId: string) => void;
  onFocusTable: (tableId: string) => void;
}

export const ScoreCard: React.FC<ScoreCardProps> = ({
  event,
  plan,
  diff,
  familyNames,
  onSelectGuest,
  onFocusTable,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [diffExpanded, setDiffExpanded] = useState(true);
  const { metrics } = plan;

  const warmCapacity = useMemo(
    () =>
      event.tables
        .filter((t) => t.zone === "warm")
        .reduce((sum, t) => sum + t.capacity, 0),
    [event.tables]
  );

  const summarySentence = useMemo(() => {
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
  }, [event.guests, metrics, plan.assignments]);

  return (
    <div className="flex flex-col gap-md">
      {/* Scrapbook Summary Banner + Collapsed "Behind the scenes" */}
      <section
        aria-label="Seating Summary"
        className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-xl px-lg py-md shadow-sm flex flex-col gap-sm"
      >
        <span
          aria-hidden="true"
          className="washi-tape washi-tape-sage hidden sm:block absolute -top-2 left-8 rounded-sm -rotate-1"
        />
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-start sm:items-center gap-sm min-w-0">
            <CheckCircle2
              className="w-5 h-5 text-success shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <p className="text-body-lg font-medium text-light-on-background text-pretty">
              {summarySentence}
            </p>
          </div>

          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            className="sticker-chip inline-flex items-center gap-xs px-md py-xs bg-light-surface-container text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-high shrink-0"
          >
            <span>Behind the scenes</span>
            {detailsOpen ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {detailsOpen && (
          <div className="pt-sm border-t border-light-outline-variant grid grid-cols-2 sm:grid-cols-4 gap-md text-body-sm">
            <div className="bg-light-surface-container-low rounded-md px-md py-sm">
              <span className="text-light-on-surface-variant block">Planner status &amp; speed</span>
              <span className="font-semibold text-light-on-surface tabular-nums">
                {plan.solverStatus} · {plan.solveTimeMs} ms
              </span>
            </div>
            <div className="bg-light-surface-container-low rounded-md px-md py-sm">
              <span className="text-light-on-surface-variant block">Hall capacity filled</span>
              <span className="font-semibold text-light-on-surface tabular-nums">
                {metrics.totalSeatUnitsUsed} / {metrics.totalCapacity} seats
              </span>
            </div>
            <div className="bg-light-surface-container-low rounded-md px-md py-sm">
              <span className="text-light-on-surface-variant block">Away from cold doors</span>
              <span className="font-semibold text-light-on-surface tabular-nums">
                {metrics.noDraughtProtected} elders cozy
              </span>
            </div>
            <div className="bg-light-surface-container-low rounded-md px-md py-sm">
              <span className="text-light-on-surface-variant block">Warm seats matched</span>
              <span className="font-semibold text-light-on-surface tabular-nums">
                {metrics.warmRequestsSatisfied} of {metrics.warmRequestsTotal} requests ({warmCapacity} warm)
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Late RSVP Minimal-Move Note Banner */}
      {diff && (
        <section
          aria-label="Late RSVP changes summary"
          className="bg-light-surface-container border border-light-outline-variant rounded-xl px-lg py-md shadow-sm flex flex-col gap-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex items-center gap-sm flex-wrap">
              <span className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-primary text-light-on-primary border-light-primary font-label text-label-sm">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Plan refreshed</span>
              </span>
              <p className="text-body-lg font-semibold text-light-on-background tabular-nums">
                {diff.summary.addedCount} {diff.summary.addedCount === 1 ? "guest" : "guests"} added,
                only {diff.summary.movedCount} moved
                {diff.summary.removedCount > 0 ? ` (${diff.summary.removedCount} cancelled)` : ""}
              </p>
              <span className="font-hand text-hand-sm text-light-secondary">
                ({diff.summary.unchangedCount} stayed right where they were!)
              </span>
            </div>

            <div className="flex items-center gap-xs flex-wrap">
              {diff.summary.tablesImpacted.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onFocusTable(tid)}
                  className="sticker-chip px-sm py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:border-light-primary"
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
                        className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:border-light-primary"
                      >
                        <span className="px-xs rounded-full bg-light-secondary text-light-on-secondary">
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
                        className="sticker-chip inline-flex items-center gap-xs px-sm py-xs bg-warm-zone-container font-label text-label-sm text-light-on-surface hover:border-light-primary"
                      >
                        <span className="font-semibold">{item.name}</span>
                        <span className="text-light-on-surface-variant">{item.fromTableId}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                        <span className="font-semibold text-light-primary">{item.toTableId}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
