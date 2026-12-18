import React, { useState } from "react";
import {
  Accessibility,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Flame,
  Scale,
  Shield,
  Users,
  Zap,
} from "lucide-react";
import type { LateRsvpDiffPayload, SeatingPlan } from "../types";

interface ScoreCardProps {
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  onSelectGuest: (guestId: string) => void;
  onFocusTable: (tableId: string) => void;
}

export const ScoreCard: React.FC<ScoreCardProps> = ({
  plan,
  diff,
  onSelectGuest,
  onFocusTable,
}) => {
  const [diffExpanded, setDiffExpanded] = useState(true);
  const { metrics } = plan;

  return (
    <>
      {/* Top KPI Score Strip (6 Metrics) */}
      <section
        aria-label="Solver Key Performance Indicators"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Solver Status &amp; Speed
            </span>
            <BadgeCheck className="w-[18px] h-[18px] text-success shrink-0" aria-hidden="true" />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {plan.solverStatus} &middot; {plan.solveTimeMs} ms
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Guests Seated &amp; Capacity
            </span>
            <Users className="w-[18px] h-[18px] text-light-primary shrink-0" aria-hidden="true" />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {metrics.totalGuests} guests &middot; {metrics.totalSeatUnitsUsed} /{" "}
            {metrics.totalCapacity} units
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Hard Violations &amp; Splits
            </span>
            <Scale
              className={`w-[18px] h-[18px] shrink-0 ${
                metrics.hardViolations === 0 ? "text-success" : "text-light-error"
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {metrics.hardViolations} violations &middot; {metrics.familiesSplit} families split
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Wheelchairs Seated
            </span>
            <Accessibility
              className="w-[18px] h-[18px] text-light-primary shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {metrics.wheelchairsSeated} seated at accessible tables
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Draught Shielded
            </span>
            <Shield className="w-[18px] h-[18px] text-warm-zone shrink-0" aria-hidden="true" />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {metrics.noDraughtProtected} elders away from doors
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col justify-between gap-xs">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Warm Requests Satisfied
            </span>
            <Flame className="w-[18px] h-[18px] text-warm-zone shrink-0" aria-hidden="true" />
          </div>
          <p className="font-headline text-headline-sm text-light-on-surface tabular-nums text-balance">
            {metrics.warmRequestsSatisfied} / {metrics.warmRequestsTotal} &middot; 140 warm cap
          </p>
        </article>
      </section>

      {/* Expandable "Late RSVP Re-Solved" Diff Banner */}
      {diff && (
        <section
          aria-label="Late RSVP Re-Solved Diff Summary"
          className="bg-light-secondary-container border border-light-outline-variant rounded-lg p-md shadow-sm flex flex-col gap-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex items-center gap-sm flex-wrap">
              <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm">
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Late RSVP Re-Solved</span>
              </span>
              <span className="font-label text-label-lg text-light-on-secondary-container tabular-nums">
                {diff.summary.unchangedCount} unchanged &middot; +{diff.summary.addedCount} added
                {diff.summary.removedCount > 0 ? ` · -${diff.summary.removedCount} dropped` : ""}{" "}
                &middot; {diff.summary.movedCount} shifted
              </span>
            </div>

            <div className="flex items-center gap-sm flex-wrap">
              <span className="text-body-sm text-light-on-secondary-container">
                Impacted tables:
              </span>
              {diff.summary.tablesImpacted.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onFocusTable(tid)}
                  className="px-sm py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface hover:border-light-primary transition-colors"
                >
                  {tid}
                </button>
              ))}
              <button
                type="button"
                aria-expanded={diffExpanded}
                onClick={() => setDiffExpanded((v) => !v)}
                className="inline-flex items-center gap-xs px-sm py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span>{diffExpanded ? "Collapse details" : "Expand details"}</span>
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
                <span className="font-label text-label-sm text-light-on-secondary-container">
                  Added Guests (+{diff.added.length})
                  {diff.removed.length > 0 ? ` / Dropped (-${diff.removed.length})` : ""}
                </span>
                <div className="flex flex-wrap gap-xs">
                  {diff.added.length === 0 && diff.removed.length === 0 && (
                    <span className="text-body-sm text-light-on-secondary-container">
                      No guest additions or dropouts.
                    </span>
                  )}
                  {diff.added.map((item) => (
                    <button
                      key={item.guestId}
                      type="button"
                      onClick={() => onSelectGuest(item.guestId)}
                      className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary"
                    >
                      <span className="px-xs rounded-sm bg-light-secondary text-light-on-secondary">
                        +New
                      </span>
                      <span>
                        {item.name} &rarr; {item.toTableId}
                      </span>
                    </button>
                  ))}
                  {diff.removed.map((item) => (
                    <button
                      key={item.guestId}
                      type="button"
                      onClick={() => onSelectGuest(item.guestId)}
                      className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary"
                    >
                      <span className="px-xs rounded-sm bg-light-error-container text-light-on-error-container">
                        Dropped
                      </span>
                      <span>
                        {item.name} ({item.fromTableId ?? "—"})
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-light-on-secondary-container">
                  Shifted Guests ({diff.moved.length} minimal-perturbation moves)
                </span>
                <div className="flex flex-wrap gap-xs">
                  {diff.moved.length === 0 ? (
                    <span className="text-body-sm text-light-on-secondary-container">
                      Zero existing guests had to move.
                    </span>
                  ) : (
                    diff.moved.map((item) => (
                      <button
                        key={item.guestId}
                        type="button"
                        onClick={() => onSelectGuest(item.guestId)}
                        className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary"
                      >
                        <span>{item.name}:</span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {item.fromTableId} &rarr; {item.toTableId}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
};
