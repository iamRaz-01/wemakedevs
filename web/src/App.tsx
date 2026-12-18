import { useEffect, useState } from "react";
import {
  LayoutGrid,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import {
  API_BASE_URL,
  USE_MOCK_DATA,
  addSeparationConstraint,
  bootstrapEvent,
  pinGuestToTable,
  resetDemoEvent,
  solveSeatingPlan,
  triggerLateRsvp,
  updateGuestRsvpStatus,
} from "./api";
import { ConstraintsPanel } from "./components/ConstraintsPanel";
import { FloorPlan } from "./components/FloorPlan";
import { GuestList } from "./components/GuestList";
import { ScoreCard } from "./components/ScoreCard";
import { WhyHerePanel } from "./components/WhyHerePanel";
import type {
  LateRsvpDiffPayload,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
} from "./types";

type ActiveTab = "floorplan" | "guests" | "constraints";

export function App() {
  const [event, setEvent] = useState<WeddingEvent | null>(null);
  const [plan, setPlan] = useState<SeatingPlan | null>(null);
  const [diff, setDiff] = useState<LateRsvpDiffPayload | null>(null);
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>("G001");
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("floorplan");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    bootstrapEvent()
      .then((res) => {
        if (!active) return;
        setEvent(res.event);
        setPlan(res.plan);
        setDiff(res.diff);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load wedding event.");
      });
    return () => {
      active = false;
    };
  }, []);

  const focusTable = (tableId: string) => {
    setFocusedTableId(tableId);
    setActiveTab("floorplan");
    requestAnimationFrame(() => {
      document.getElementById(`table-${tableId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  };

  const handleSolve = async () => {
    if (!event) return;
    setBusyAction("solve");
    setErrorMsg(null);
    try {
      const nextPlan = await solveSeatingPlan(event.eventId);
      setPlan(nextPlan);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Solve failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLateRsvp = async () => {
    if (!event) return;
    setBusyAction("late");
    setErrorMsg(null);
    try {
      const res = await triggerLateRsvp(event.eventId);
      const refreshed = await bootstrapEvent(event.eventId);
      setEvent(refreshed.event);
      setPlan(res.newPlan);
      setDiff(res.diff);
      setSelectedGuestId(res.diff.added[0]?.guestId ?? "G401");
      const firstImpacted = res.diff.summary.tablesImpacted[0] ?? null;
      setFocusedTableId(firstImpacted);
      setActiveTab("floorplan");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Late RSVP re-solve failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = async () => {
    if (!event) return;
    setBusyAction("reset");
    setErrorMsg(null);
    try {
      const res = await resetDemoEvent(event.eventId);
      setEvent(res.event);
      setPlan(res.plan);
      setDiff(null);
      setFocusedTableId(null);
      setSelectedGuestId("G001");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePinGuest = async (guestId: string, tableId: string | null) => {
    if (!event) return;
    setErrorMsg(null);
    try {
      const updatedEvent = await pinGuestToTable(event.eventId, guestId, tableId);
      const refreshed = await bootstrapEvent(event.eventId);
      setEvent(updatedEvent);
      setPlan(refreshed.plan);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update pin.");
    }
  };

  const handleChangeRsvp = async (guestId: string, status: RsvpStatus) => {
    if (!event) return;
    setErrorMsg(null);
    try {
      const res = await updateGuestRsvpStatus(event.eventId, guestId, status);
      setEvent(res.event);
      setPlan(res.plan);
      setDiff(res.diff);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update RSVP.");
    }
  };

  const handleAddSeparation = async (guestAId: string, guestBId: string) => {
    if (!event) return;
    setErrorMsg(null);
    try {
      const res = await addSeparationConstraint(event.eventId, guestAId, guestBId);
      setEvent(res.event);
      setPlan(res.plan);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add separation rule.");
    }
  };

  if (!event || !plan) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory text-maroon-900">
        <div className="rounded-2xl border border-stone-200 bg-white px-6 py-4 shadow-sm">
          {errorMsg ? (
            <span className="text-sm font-medium text-rose-700">{errorMsg}</span>
          ) : (
            <span className="font-display text-lg">Loading Shaadi Seating Solver...</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory text-stone-800">
      {/* Crisp Maroon & Gold Header with High-Contrast White / Light-Gold Text */}
      <header className="border-b-2 border-gold-500 bg-maroon-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-300/40 bg-maroon-950 text-gold-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-xl font-bold tracking-tight text-white">
                  Shaadi Seating Solver
                </h1>
                <span className="rounded-full border border-gold-300/40 bg-maroon-950 px-2.5 py-0.5 text-[11px] font-medium text-gold-200">
                  {USE_MOCK_DATA ? "Mock Mode" : `Live · ${API_BASE_URL}`}
                </span>
              </div>
              <p className="text-xs text-gold-100/90">
                {event.name} &middot; {event.date}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSolve}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold-300/40 bg-maroon-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-maroon-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-gold-300" />
              {busyAction === "solve" ? "Solving..." : "Re-Solve"}
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleLateRsvp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gold-400 px-3.5 py-1.5 text-xs font-bold text-maroon-950 shadow-sm transition hover:bg-gold-300 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {busyAction === "late" ? "Re-Solving..." : "Late RSVP (+5 Family)"}
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-gold-100 transition hover:bg-maroon-800 hover:text-white disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1480px] space-y-5 px-5 py-6 sm:px-8">
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        <ScoreCard
          plan={plan}
          diff={diff}
          onSelectGuest={(gid) => setSelectedGuestId(gid)}
          onFocusTable={focusTable}
        />

        {/* Clean Pill/Underline Tabs */}
        <div className="flex flex-wrap items-center gap-6 border-b border-stone-200">
          {(
            [
              ["floorplan", `Floor Plan (${event.tables.length})`, LayoutGrid],
              ["guests", `Guest List (${event.guests.length})`, Users],
              ["constraints", "Constraints", ShieldCheck],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`inline-flex items-center gap-2 border-b-2 pb-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-maroon-900 text-maroon-900"
                    : "border-transparent text-stone-500 hover:text-stone-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Workspace + Sticky "Why Here?" Inspector */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9">
            {activeTab === "floorplan" && (
              <FloorPlan
                event={event}
                plan={plan}
                diff={diff}
                selectedGuestId={selectedGuestId}
                focusedTableId={focusedTableId}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
              />
            )}

            {activeTab === "guests" && (
              <GuestList
                event={event}
                plan={plan}
                diff={diff}
                selectedGuestId={selectedGuestId}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onChangeRsvp={handleChangeRsvp}
                onPinGuest={handlePinGuest}
              />
            )}

            {activeTab === "constraints" && (
              <ConstraintsPanel
                event={event}
                plan={plan}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onAddSeparation={handleAddSeparation}
                onUnpinGuest={(gid) => handlePinGuest(gid, null)}
              />
            )}
          </div>

          <div className="lg:col-span-4 xl:col-span-3">
            <div className="lg:sticky lg:top-5">
              <WhyHerePanel
                event={event}
                plan={plan}
                diff={diff}
                selectedGuestId={selectedGuestId}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onPinGuest={handlePinGuest}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
