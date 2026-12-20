import { useEffect, useState } from "react";
import { KeyRound, LayoutGrid, RotateCcw, ShieldCheck, UserPlus, Users, Wand2 } from "lucide-react";
import {
  API_BASE_URL,
  addSeparationConstraint,
  bootstrapEvent,
  getAuthToken,
  isUsingMockMode,
  pinGuestToTable,
  resetDemoEvent,
  setAuthToken,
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

type ActiveTab = "floor" | "guests" | "rules";

export function App() {
  const [event, setEvent] = useState<WeddingEvent | null>(null);
  const [plan, setPlan] = useState<SeatingPlan | null>(null);
  const [diff, setDiff] = useState<LateRsvpDiffPayload | null>(null);
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>("G001");
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("floor");
  const [visibleTablesCount, setVisibleTablesCount] = useState<number>(45);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authTokenInput, setAuthTokenInput] = useState<string>(() => getAuthToken());

  const handleAuthTokenChange = (nextToken: string) => {
    setAuthTokenInput(nextToken);
    setAuthToken(nextToken);
    if (errorMsg && errorMsg.toLowerCase().includes("bearer token")) {
      setErrorMsg(null);
    }
  };

  useEffect(() => {
    document.title = "Bandhan · Shaadi Seating Solver";
    let active = true;
    bootstrapEvent()
      .then((res) => {
        if (!active) return;
        setEvent(res.event);
        setPlan(res.plan);
        setDiff(res.diff);
        setVisibleTablesCount(res.event.tables.length);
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
    setActiveTab("floor");
    requestAnimationFrame(() => {
      document.getElementById(`table-card-${tableId}`)?.scrollIntoView({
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
      setFocusedTableId(res.diff.summary.tablesImpacted[0] ?? null);
      setActiveTab("floor");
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
      const res = await pinGuestToTable(event.eventId, guestId, tableId);
      setEvent(res.event);
      setPlan(res.plan);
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
      if (res.diff) setDiff(res.diff);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add separation rule.");
    }
  };

  if (!event || !plan) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background text-light-on-background">
        <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-xl py-lg shadow-sm">
          {errorMsg ? (
            <span className="text-body-md font-medium text-light-error">{errorMsg}</span>
          ) : (
            <span className="font-headline text-headline-md">
              Loading Shaadi Seating Solver...
            </span>
          )}
        </div>
      </div>
    );
  }

  const usingMock = isUsingMockMode();

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background font-body">
      {/* Top Application Bar */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-[1600px] mx-auto px-xl py-md flex flex-wrap items-center justify-between gap-lg">
          <div className="flex items-center gap-md">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-light-primary to-light-primary-container text-light-on-primary flex items-center justify-center shrink-0 shadow-sm border border-light-outline-variant/40">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 32 32"
                fill="none"
                className="w-6 h-6"
                aria-hidden="true"
              >
                <path
                  d="M16 6.5C18.2 10.6 20.4 13.4 20.4 16.8C20.4 19.3 18.4 21.4 16 21.4C13.6 21.4 11.6 19.3 11.6 16.8C11.6 13.4 13.8 10.6 16 6.5Z"
                  fill="#FFEDE7"
                />
                <path
                  d="M6.8 12.8C9.6 13.7 12.1 15.9 12.7 18.7C10.5 19.9 7.7 19.1 6.5 16.8C5.7 15.3 5.9 13.9 6.8 12.8Z"
                  fill="#FFEDE7"
                  fillOpacity="0.82"
                />
                <path
                  d="M25.2 12.8C22.4 13.7 19.9 15.9 19.3 18.7C21.5 19.9 24.3 19.1 25.5 16.8C26.3 15.3 26.1 13.9 25.2 12.8Z"
                  fill="#FFEDE7"
                  fillOpacity="0.82"
                />
                <path
                  d="M6.5 23.8C9.6 26.2 12.8 27.3 16 27.3C19.2 27.3 22.4 26.2 25.5 23.8"
                  stroke="#FCD34D"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="16" cy="4.2" r="1.4" fill="#FCD34D" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-sm flex-wrap">
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Bandhan
                </h1>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  &middot; Shaadi Seating Solver
                </span>
                <span
                  title={
                    usingMock
                      ? "Using /web/mock/*.json fallback fixtures"
                      : `Connected to ${API_BASE_URL}`
                  }
                  className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-surface-container border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      usingMock ? "bg-warning" : "bg-success"
                    }`}
                  />
                  <span>{usingMock ? "Mock Fallback" : `Live API (${API_BASE_URL})`}</span>
                </span>
              </div>
              <p className="text-body-sm text-light-on-surface-variant">
                {event.name} &middot; {event.date}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-sm flex-wrap">
            <div
              className="inline-flex items-center gap-xs px-sm py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant"
              title="Runtime Bearer token for protected write operations (stored in sessionStorage only)"
            >
              <KeyRound
                className={`w-3.5 h-3.5 ${
                  authTokenInput.trim() ? "text-success" : "text-light-on-surface-variant"
                }`}
                aria-hidden="true"
              />
              <input
                type="password"
                value={authTokenInput}
                onChange={(e) => handleAuthTokenChange(e.target.value)}
                placeholder="API Bearer token"
                aria-label="API Bearer token"
                autoComplete="off"
                className="w-36 bg-transparent text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:outline-none"
              />
              {authTokenInput && (
                <button
                  type="button"
                  onClick={() => handleAuthTokenChange("")}
                  className="text-label-sm text-light-on-surface-variant hover:text-light-on-surface px-1"
                  title="Clear Bearer token"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSolve}
              className="inline-flex items-center justify-center gap-xs px-md py-sm rounded-md bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-50"
            >
              <Wand2 className="w-4 h-4" aria-hidden="true" />
              <span>{busyAction === "solve" ? "Solving..." : "Re-Solve"}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleLateRsvp}
              className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>
                {busyAction === "late" ? "Re-Solving..." : "Late RSVP (+5 Malhotra Family)"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-xs px-md py-sm rounded-md bg-transparent text-light-on-surface-variant font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-xl py-lg flex flex-col gap-lg">
        {errorMsg && (
          <div className="rounded-lg border border-light-outline-variant bg-light-error-container px-lg py-md text-body-md font-medium text-light-on-error-container">
            {errorMsg}
          </div>
        )}

        {/* Top KPI Score Strip + Expandable Late RSVP Diff Banner */}
        <ScoreCard
          plan={plan}
          diff={diff}
          onSelectGuest={(gid) => setSelectedGuestId(gid)}
          onFocusTable={focusTable}
        />

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div
            role="tablist"
            aria-label="Workspace views"
            className="inline-flex items-center gap-xs p-xs rounded-lg bg-light-surface-container border border-light-outline-variant"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "floor"}
              onClick={() => setActiveTab("floor")}
              className={`inline-flex items-center gap-sm px-lg py-sm rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                activeTab === "floor"
                  ? "bg-light-surface-container-lowest text-light-primary shadow-sm"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>Hall Floor Plan</span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "guests"}
              onClick={() => setActiveTab("guests")}
              className={`inline-flex items-center gap-sm px-lg py-sm rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                activeTab === "guests"
                  ? "bg-light-surface-container-lowest text-light-primary shadow-sm"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Guest List ({event.guests.length})</span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "rules"}
              onClick={() => setActiveTab("rules")}
              className={`inline-flex items-center gap-sm px-lg py-sm rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                activeTab === "rules"
                  ? "bg-light-surface-container-lowest text-light-primary shadow-sm"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Constraints &amp; Rules</span>
            </button>
          </div>

          {activeTab === "floor" && (
            <p className="text-body-sm text-light-on-surface-variant tabular-nums">
              Showing {visibleTablesCount} of {event.tables.length} banquet tables
            </p>
          )}
        </div>

        {/* Main Split Layout: Primary Workspace + Persistent Right Inspector Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-lg min-w-0">
            {activeTab === "floor" && (
              <FloorPlan
                event={event}
                plan={plan}
                diff={diff}
                selectedGuestId={selectedGuestId}
                focusedTableId={focusedTableId}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onVisibleCountChange={setVisibleTablesCount}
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

            {activeTab === "rules" && (
              <ConstraintsPanel
                event={event}
                plan={plan}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onAddSeparation={handleAddSeparation}
                onUnpinGuest={(gid) => handlePinGuest(gid, null)}
              />
            )}
          </div>

          <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24">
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
      </main>
    </div>
  );
}

export default App;
