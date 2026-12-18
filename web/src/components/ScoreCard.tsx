import React, { useState } from "react";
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
            <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
              verified
            </span>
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
            <span
              className="material-symbols-outlined text-[18px] text-light-primary"
              aria-hidden="true"
            >
              groups
            </span>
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
            <span
              className={`material-symbols-outlined text-[18px] ${
                metrics.hardViolations === 0 ? "text-success" : "text-light-error"
              }`}
              aria-hidden="true"
            >
              gavel
            </span>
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
            <span
              className="material-symbols-outlined text-[18px] text-light-primary"
              aria-hidden="true"
            >
              accessible
            </span>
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
            <span
              className="material-symbols-outlined text-[18px] text-warm-zone"
              aria-hidden="true"
            >
              shield
            </span>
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
            <span
              className="material-symbols-outlined text-[18px] text-warm-zone"
              aria-hidden="true"
            >
              local_fire_department
            </span>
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
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  bolt
                </span>
                <span>Late RSVP Re-Solved</span>
              </span>
              <span className="font-label text-label-lg text-light-on-secondary-container tabular-nums">
                {diff.summary.unchangedCount} unchanged &middot; +{diff.summary.addedCount} added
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
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {diffExpanded ? "expand_less" : "expand_more"}
                </span>
              </button>
            </div>
          </div>

          {diffExpanded && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-md pt-sm border-t border-light-outline-variant">
              <div className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-light-on-secondary-container">
                  Added Late Family (+{diff.added.length})
                </span>
                <div className="flex flex-wrap gap-xs">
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
                </div>
              </div>

              <div className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-light-on-secondary-container">
                  Shifted Guests ({diff.moved.length} minimal-perturbation moves)
                </span>
                <div className="flex flex-wrap gap-xs">
                  {diff.moved.map((item) => (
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
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
};
