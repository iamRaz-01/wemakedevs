import React from "react";
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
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
  const { metrics } = plan;
  const warmPct =
    metrics.warmRequestsTotal > 0
      ? Math.round((metrics.warmRequestsSatisfied / metrics.warmRequestsTotal) * 100)
      : 100;

  return (
    <section className="space-y-3">
      {/* Unified Editorial Metric Strip */}
      <div className="grid grid-cols-2 divide-y divide-stone-200/80 rounded-2xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(43,6,16,0.05)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Solver
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-lg font-bold text-maroon-900">
              {plan.solverStatus}
            </span>
            <span className="text-xs font-semibold text-gold-700">{plan.solveTimeMs} ms</span>
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">{plan.planId}</div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Guests Seated
          </div>
          <div className="mt-1 font-display text-lg font-bold tabular-nums text-stone-900">
            {metrics.totalGuests}
          </div>
          <div className="mt-0.5 text-[11px] tabular-nums text-stone-500">
            {metrics.totalSeatUnitsUsed} / {metrics.totalCapacity} seat-units
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Violations
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            {metrics.hardViolations === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            )}
            <span
              className={`font-display text-lg font-bold tabular-nums ${
                metrics.hardViolations === 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {metrics.hardViolations}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">
            {metrics.familiesSplit} families split
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Wheelchairs
          </div>
          <div className="mt-1 font-display text-lg font-bold tabular-nums text-stone-900">
            {metrics.wheelchairsSeated} seated
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">Accessible tables</div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Draught Shield
          </div>
          <div className="mt-1 font-display text-lg font-bold tabular-nums text-stone-900">
            {metrics.noDraughtProtected} elders
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">Away from doors</div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Warm Requests
          </div>
          <div className="mt-1 font-display text-lg font-bold tabular-nums text-maroon-900">
            {metrics.warmRequestsSatisfied}{" "}
            <span className="text-sm font-normal text-stone-500">
              / {metrics.warmRequestsTotal}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">{warmPct}% (140 warm cap)</div>
        </div>
      </div>

      {/* Calm, High-Contrast Late-RSVP Diff Strip */}
      {diff && (
        <div className="rounded-2xl border border-gold-400 bg-gold-50 px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="rounded-full bg-maroon-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Late RSVP Re-Solved
              </span>
              <span className="text-stone-700">
                <strong className="text-stone-900">{diff.summary.unchangedCount}</strong>{" "}
                unchanged &middot;{" "}
                <strong className="text-emerald-700">+{diff.summary.addedCount}</strong> added
                &middot; <strong className="text-amber-800">{diff.summary.movedCount}</strong>{" "}
                moved
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-stone-600">Impacted:</span>
              {diff.summary.tablesImpacted.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onFocusTable(tid)}
                  className="rounded-md border border-gold-500 bg-white px-2.5 py-0.5 text-xs font-semibold text-maroon-900 transition hover:bg-maroon-900 hover:text-white"
                >
                  {tid}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-gold-300/70 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-emerald-800">Added:</span>
              {diff.added.map((item) => (
                <button
                  key={item.guestId}
                  type="button"
                  onClick={() => onSelectGuest(item.guestId)}
                  className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-900 transition hover:border-emerald-600"
                >
                  + {item.name} ({item.toTableId})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-amber-900">Moved:</span>
              {diff.moved.map((item) => (
                <button
                  key={item.guestId}
                  type="button"
                  onClick={() => onSelectGuest(item.guestId)}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-amber-950 transition hover:border-amber-600"
                >
                  <span>{item.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800">
                    {item.fromTableId} <ArrowRight className="h-2.5 w-2.5" /> {item.toTableId}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
