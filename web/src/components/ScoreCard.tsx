import React from "react";
import {
  Accessibility,
  ArrowRight,
  CheckCircle2,
  Flame,
  ShieldAlert,
  Sparkles,
  Users,
  Wind,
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
  const { metrics } = plan;
  const warmPct =
    metrics.warmRequestsTotal > 0
      ? Math.round((metrics.warmRequestsSatisfied / metrics.warmRequestsTotal) * 100)
      : 100;
  const seatPct =
    metrics.totalCapacity > 0
      ? Math.round((metrics.totalSeatUnitsUsed / metrics.totalCapacity) * 100)
      : 0;

  return (
    <section className="space-y-4">
      {/* 6 Dimensional KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-indigo-600 bg-white p-4 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Solver
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-xl font-bold text-slate-900">
              {plan.solverStatus}
            </span>
            <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              {plan.solveTimeMs}ms
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Plan {plan.planId}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-violet-500 bg-white p-4 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Seated
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <Users className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 font-display text-xl font-bold tabular-nums text-slate-900">
            {metrics.totalGuests} guests
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-slate-500">
            <span>
              {metrics.totalSeatUnitsUsed}/{metrics.totalCapacity} units
            </span>
            <span className="font-semibold text-violet-700">{seatPct}%</span>
          </div>
        </div>

        <div
          className={`rounded-2xl border border-slate-200/80 border-t-4 bg-white p-4 shadow-sm transition hover:shadow-md ${
            metrics.hardViolations === 0 ? "border-t-emerald-500" : "border-t-rose-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Violations
            </span>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                metrics.hardViolations === 0
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              {metrics.hardViolations === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <div
            className={`mt-2 font-display text-xl font-bold tabular-nums ${
              metrics.hardViolations === 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {metrics.hardViolations} hard
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {metrics.familiesSplit} families split
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-teal-500 bg-white p-4 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Wheelchairs
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
              <Accessibility className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 font-display text-xl font-bold tabular-nums text-slate-900">
            {metrics.wheelchairsSeated} seated
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Accessible clearance</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-sky-500 bg-white p-4 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Draught Shield
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <Wind className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 font-display text-xl font-bold tabular-nums text-slate-900">
            {metrics.noDraughtProtected} elders
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Clear of cold doors</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-amber-500 bg-white p-4 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Warm Match
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Flame className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 font-display text-xl font-bold tabular-nums text-slate-900">
            {metrics.warmRequestsSatisfied}
            <span className="text-sm font-medium text-slate-400">
              {" "}
              / {metrics.warmRequestsTotal}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>140 warm cap</span>
            <span className="font-semibold text-amber-700">{warmPct}%</span>
          </div>
        </div>
      </div>

      {/* Vibrant Late-RSVP Re-Solve Diff Card */}
      {diff && (
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-rose-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
                Late RSVP Re-Solved
              </span>
              <span className="text-slate-700">
                <strong className="text-slate-900">{diff.summary.unchangedCount}</strong> guests
                kept in place &middot;{" "}
                <strong className="text-emerald-700">+{diff.summary.addedCount}</strong> added
                &middot; <strong className="text-amber-700">{diff.summary.movedCount}</strong>{" "}
                shifted
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium text-slate-500">Jump to table:</span>
              {diff.summary.tablesImpacted.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onFocusTable(tid)}
                  className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-600 hover:text-white"
                >
                  {tid}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid gap-3 border-t border-indigo-100 pt-3 sm:grid-cols-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-emerald-700">Added:</span>
              {diff.added.map((item) => (
                <button
                  key={item.guestId}
                  type="button"
                  onClick={() => onSelectGuest(item.guestId)}
                  className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900 transition hover:border-emerald-400"
                >
                  + {item.name} ({item.toTableId})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-amber-800">Shifted:</span>
              {diff.moved.map((item) => (
                <button
                  key={item.guestId}
                  type="button"
                  onClick={() => onSelectGuest(item.guestId)}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950 transition hover:border-amber-400"
                >
                  <span>{item.name}</span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-800">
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
