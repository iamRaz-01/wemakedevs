import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Info, RotateCcw, UserPlus, Wand2 } from "lucide-react";
import {
  API_BASE_URL,
  DEFAULT_EVENT_ID,
  addSeparationConstraint,
  bootstrapEvent,
  createCustomEvent,
  isUsingMockMode,
  pinGuestToTable,
  resetDemoEvent,
  solveSeatingPlan,
  triggerLateRsvp,
  updateGuestRsvpStatus,
} from "./api";
import { AddLateGuestsPanel } from "./components/AddLateGuestsPanel";
import { ConstraintsPanel } from "./components/ConstraintsPanel";
import { CustomDataModal } from "./components/CustomDataModal";
import { FloorPlan, PlumTabToolbar, TableDrawerPanel } from "./components/FloorPlan";
import { GuestList } from "./components/GuestList";
import { PetalShower } from "./components/PetalShower";
import { ScoreCard, buildSummarySentence } from "./components/ScoreCard";
import { WelcomeModal } from "./components/WelcomeModal";
import { WhyHerePanel } from "./components/WhyHerePanel";
import { buildFamilyNameMap } from "./familyNames";
import { ExportMenu } from "./export/ExportMenu";
import type {
  Guest,
  LateRsvpDiffPayload,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
} from "./types";

type ActiveTab = "floor" | "guests" | "rules";

const WELCOME_SEEN_KEY = "bandhan_welcome_seen_v1";
const SHOW_CUSTOM_UPLOAD_BUTTON = true;

function getInitialEventId(): string {
  if (typeof window === "undefined") return DEFAULT_EVENT_ID;
  const fromQuery = new URLSearchParams(window.location.search).get("event")?.trim();
  return fromQuery || DEFAULT_EVENT_ID;
}

function syncEventIdToUrl(eventId: string): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (eventId === DEFAULT_EVENT_ID) {
    url.searchParams.delete("event");
  } else {
    url.searchParams.set("event", eventId);
  }
  window.history.replaceState({}, "", url.toString());
}

function buildTwelveGuestPreset(existingIds: Set<string>): Guest[] {
  const templates: Array<{
    name: string;
    familyId: string;
    role: Guest["role"];
    wheelchair: boolean;
    noDraught: boolean;
  }> = [
    { name: "Dadi Savita Bhatnagar", familyId: "Bhatnagar Late Family", role: "grandparent", wheelchair: true, noDraught: true },
    { name: "Dada Prem Bhatnagar", familyId: "Bhatnagar Late Family", role: "grandparent", wheelchair: false, noDraught: true },
    { name: "Ritu Bhatnagar", familyId: "Bhatnagar Late Family", role: "adult", wheelchair: false, noDraught: false },
    { name: "Alok Bhatnagar", familyId: "Bhatnagar Late Family", role: "adult", wheelchair: false, noDraught: false },
    { name: "Tanya Bhatnagar", familyId: "Bhatnagar Late Family", role: "child", wheelchair: false, noDraught: false },
    { name: "Raghav Bhatnagar", familyId: "Bhatnagar Late Family", role: "child", wheelchair: false, noDraught: false },
    { name: "Mama Vijay Nair", familyId: "Nair Late Family", role: "elder", wheelchair: false, noDraught: true },
    { name: "Mami Rekha Nair", familyId: "Nair Late Family", role: "elder", wheelchair: false, noDraught: true },
    { name: "Karthik Nair", familyId: "Nair Late Family", role: "adult", wheelchair: false, noDraught: false },
    { name: "Neha Nair", familyId: "Nair Late Family", role: "adult", wheelchair: false, noDraught: false },
    { name: "Ishaan Nair", familyId: "Nair Late Family", role: "child", wheelchair: false, noDraught: false },
    { name: "Maya Nair", familyId: "Nair Late Family", role: "child", wheelchair: false, noDraught: false },
  ];

  let seq = 501;
  return templates.map((item) => {
    while (existingIds.has(`LATE12-${seq}`)) {
      seq += 1;
    }
    const gid = `LATE12-${seq}`;
    seq += 1;
    return {
      guestId: gid,
      name: item.name,
      familyId: item.familyId,
      side: "groom",
      role: item.role,
      rsvpStatus: "late_add",
      wheelchair: item.wheelchair,
      noDraught: item.noDraught,
      warmthPreference: item.noDraught ? 2 : 1,
      seatUnits: item.wheelchair ? 2 : 1,
      avoidGuestIds: [],
      pinnedTableId: null,
      tags: ["late-rsvp", ...(item.wheelchair ? ["wheelchair"] : [])],
    };
  });
}

export function App() {
  const [activeEventId, setActiveEventId] = useState<string>(() => getInitialEventId());
  const [event, setEvent] = useState<WeddingEvent | null>(null);
  const [plan, setPlan] = useState<SeatingPlan | null>(null);
  const [diff, setDiff] = useState<LateRsvpDiffPayload | null>(null);
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>("G001");
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("floor");
  const [highlightedCount, setHighlightedCount] = useState<number>(45);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hallMapFocusRef = useRef<HTMLDivElement | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [lateFormOpen, setLateFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [petalBurstKey, setPetalBurstKey] = useState(0);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(WELCOME_SEEN_KEY) !== "true";
    } catch {
      return true;
    }
  });

  const dismissWelcome = () => {
    setWelcomeOpen(false);
    try {
      window.sessionStorage.setItem(WELCOME_SEEN_KEY, "true");
    } catch {
      // Ignore storage failures so splash shows next load
    }
  };

  const existingGuestIds = useMemo(
    () => new Set(event?.guests.map((g) => g.guestId) ?? []),
    [event]
  );

  const familyNames = useMemo(
    () => buildFamilyNameMap(event?.guests ?? []),
    [event?.guests]
  );

  useEffect(() => {
    document.title = "Bandhan · Wedding Seating Planner";
    let active = true;
    bootstrapEvent(activeEventId)
      .then((res) => {
        if (!active) return;
        setEvent(res.event);
        setPlan(res.plan);
        setDiff(res.diff);
        setHighlightedCount(res.event.tables.length);
        setFocusedTableId(res.event.tables[0]?.tableId ?? null);
        setSelectedGuestId(res.event.guests[0]?.guestId ?? null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load wedding event.");
      });
    return () => {
      active = false;
    };
  }, [activeEventId]);

  const focusTable = (tableId: string) => {
    setFocusedTableId(tableId);
    setActiveTab("floor");
  };

  const handleSolve = async () => {
    if (!event) return;
    setBusyAction("solve");
    setErrorMsg(null);
    try {
      const nextPlan = await solveSeatingPlan(event.eventId);
      setPlan(nextPlan);
      setActiveTab("floor");
      setPetalBurstKey((k) => k + 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Reshuffle failed.");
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
      setPetalBurstKey((k) => k + 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Late RSVP re-solve failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTwelvePresetRsvp = async () => {
    if (!event) return;
    setBusyAction("late12");
    setErrorMsg(null);
    try {
      const twelveGuests = buildTwelveGuestPreset(existingGuestIds);
      const res = await triggerLateRsvp(event.eventId, twelveGuests);
      const refreshed = await bootstrapEvent(event.eventId);
      setEvent(refreshed.event);
      setPlan(res.newPlan);
      setDiff(res.diff);
      setSelectedGuestId(res.diff.added[0]?.guestId ?? twelveGuests[0].guestId);
      setFocusedTableId(res.diff.summary.tablesImpacted[0] ?? null);
      setActiveTab("floor");
      setPetalBurstKey((k) => k + 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "12-guest late RSVP failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCustomLateGuests = async (addedGuests: Guest[]) => {
    if (!event) return;
    setErrorMsg(null);
    const res = await triggerLateRsvp(event.eventId, addedGuests);
    const refreshed = await bootstrapEvent(event.eventId);
    setEvent(refreshed.event);
    setPlan(res.newPlan);
    setDiff(res.diff);
    setSelectedGuestId(res.diff.added[0]?.guestId ?? addedGuests[0]?.guestId ?? null);
    setFocusedTableId(res.diff.summary.tablesImpacted[0] ?? null);
    setActiveTab("floor");
    setPetalBurstKey((k) => k + 1);
  };

  const handleLoadCustomEvent = async (parsedPayload: unknown) => {
    const created = await createCustomEvent(parsedPayload);
    const nextPlan = await solveSeatingPlan(created.eventId);
    const refreshed = await bootstrapEvent(created.eventId);
    syncEventIdToUrl(created.eventId);
    setActiveEventId(created.eventId);
    setEvent(refreshed.event);
    setPlan(nextPlan);
    setDiff(null);
    setFocusedTableId(refreshed.event.tables[0]?.tableId ?? null);
    setHighlightedCount(refreshed.event.tables.length);
    setSelectedGuestId(refreshed.event.guests[0]?.guestId ?? null);
    setActiveTab("floor");
    setErrorMsg(null);
    window.requestAnimationFrame(() => {
      hallMapFocusRef.current?.focus();
      hallMapFocusRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const handleReset = async () => {
    if (!event) return;
    setBusyAction("reset");
    setErrorMsg(null);
    try {
      syncEventIdToUrl(DEFAULT_EVENT_ID);
      setActiveEventId(DEFAULT_EVENT_ID);
      const res = await resetDemoEvent(DEFAULT_EVENT_ID);
      setEvent(res.event);
      setPlan(res.plan);
      setDiff(null);
      setFocusedTableId(res.event.tables[0]?.tableId ?? null);
      setHighlightedCount(res.event.tables.length);
      setSelectedGuestId(res.event.guests[0]?.guestId ?? "G001");
      setLateFormOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Start over failed.");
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
      setErrorMsg(err instanceof Error ? err.message : "Failed to update locked seat.");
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
      setErrorMsg(err instanceof Error ? err.message : "Failed to add keep-apart rule.");
    }
  };

  if (!event || !plan) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background text-light-on-background p-md">
        <div className="rounded-[20px] border border-light-outline-variant bg-light-surface-container-lowest px-xl py-lg shadow-md flex flex-col items-center gap-md text-center">
          {errorMsg ? (
            <>
              <span className="text-body-md font-medium text-light-primary">{errorMsg}</span>
              {activeEventId !== DEFAULT_EVENT_ID && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    syncEventIdToUrl(DEFAULT_EVENT_ID);
                    setActiveEventId(DEFAULT_EVENT_ID);
                  }}
                  className="px-lg py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Return to reception plan
                </button>
              )}
            </>
          ) : (
            <span className="font-headline text-headline-md text-light-primary">
              Opening wedding seating plan...
            </span>
          )}
        </div>
      </div>
    );
  }

  const usingMock = isUsingMockMode();
  const summarySentence = buildSummarySentence(event, plan);
  const subtitleLine =
    event.eventId === DEFAULT_EVENT_ID
      ? "Aarav & Meera · Winter Reception · 20 Dec 2026"
      : `${event.name} · ${event.date}`;

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background font-body overflow-x-hidden">
      <PetalShower burstKey={petalBurstKey} />
      <WelcomeModal open={welcomeOpen} onClose={dismissWelcome} />

      {/* Thin 40px full-width top garland */}
      <div
        aria-hidden="true"
        className="w-full h-[40px] overflow-hidden flex items-start justify-center pointer-events-none select-none shrink-0"
      >
        {[0, 1, 2, 3, 4, 5].map((tile) => (
          <img
            key={tile}
            src="/art/garland.png"
            width={229}
            height={40}
            loading="eager"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="h-[40px] w-auto max-w-none shrink-0"
          />
        ))}
      </div>

      {/* Slim header bar (~72px) */}
      <header className="w-full">
        <div className="max-w-[1440px] w-full mx-auto px-md sm:px-lg min-h-[72px] py-sm flex items-center justify-between gap-md">
          <div className="flex items-center gap-md min-w-0">
            <div
              aria-hidden="true"
              className="w-[40px] h-[40px] rounded-[12px] bg-light-primary-tint border border-light-outline-variant flex items-center justify-center shrink-0"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 32 32"
                fill="none"
                className="w-6 h-6 text-light-primary"
                aria-hidden="true"
              >
                <path
                  d="M6 26V14C6 9 10.5 5 16 5C21.5 5 26 9 26 14V26"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="15" r="2.2" fill="var(--zone-warm)" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8.5 24C9 20.5 10.5 19 12 19C13.5 19 15 20.5 15.5 24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="20" cy="14" r="2.2" fill="var(--zone-neutral)" stroke="currentColor" strokeWidth="1.4" />
                <path d="M16.5 24C17 20.5 18.5 19 20 19C21.5 19 23 20.5 23.5 24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-md gap-y-xs min-w-0">
              <h1 className="font-brand italic text-[30px] leading-none font-semibold text-light-primary tracking-[-0.01em]">
                Bandhan
              </h1>
              <p className="text-[14px] text-light-on-surface-variant">
                {subtitleLine}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWelcomeOpen(true)}
            className="text-[14px] font-medium text-light-primary hover:underline underline-offset-4 shrink-0"
          >
            How it works
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-md sm:px-lg pb-xl flex flex-col gap-lg">
        {/* White Rounded Summary & Actions Card */}
        <section
          aria-label="Reception summary and actions"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[20px] p-md sm:p-lg shadow-md flex flex-col gap-md"
        >
          <div className="flex items-start sm:items-center gap-sm min-w-0">
            <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <p className="text-[16px] leading-snug text-light-on-surface">{summarySentence}</p>
          </div>

          <div className="pt-md border-t border-light-outline-variant flex flex-wrap lg:flex-nowrap items-start justify-between gap-md">
            <div className="flex flex-col gap-xs items-start min-w-0 max-w-full lg:shrink-0">
              {event.eventId === DEFAULT_EVENT_ID ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLateRsvp}
                  className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-full bg-light-primary hover:bg-light-primary-container text-light-on-primary font-label text-label-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {busyAction === "late" ? "Making room..." : "Mausi's family just landed"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setLateFormOpen((v) => !v)}
                  className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-full bg-light-primary hover:bg-light-primary-container text-light-on-primary font-label text-label-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Mausi&apos;s family just landed</span>
                </button>
              )}
              <p className="text-[14px] text-light-on-surface-variant">
                Adds late arrivals and moves as few guests as possible
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-md lg:pt-xs">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSolve}
                className="inline-flex items-center justify-center gap-sm px-md py-sm rounded-full border-2 border-light-primary bg-transparent text-light-primary font-label text-label-md hover:bg-light-primary-tint transition-colors disabled:opacity-50"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>{busyAction === "solve" ? "Reshuffling..." : "Reshuffle seating"}</span>
              </button>

              {petalBurstKey > 0 && busyAction === null && (
                <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-primary-tint border border-light-outline-variant text-[14px] font-medium text-light-primary">
                  <img
                    src="/art/lotus.png"
                    width={32}
                    height={24}
                    loading="lazy"
                    decoding="async"
                    alt=""
                    aria-hidden="true"
                    className="w-8 h-6 object-contain shrink-0 pointer-events-none select-none"
                  />
                  <span>Seating updated</span>
                </span>
              )}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTwelvePresetRsvp}
                className="text-[14px] font-medium text-light-primary hover:underline underline-offset-4 disabled:opacity-50"
              >
                {busyAction === "late12" ? "Adding 12..." : "+12 guests preset"}
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setLateFormOpen((v) => !v)}
                className="text-[14px] font-medium text-light-primary hover:underline underline-offset-4 disabled:opacity-50"
              >
                Add late guests...
              </button>

              {SHOW_CUSTOM_UPLOAD_BUTTON && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setCustomModalOpen(true)}
                  className="text-[14px] font-medium text-light-primary hover:underline underline-offset-4 disabled:opacity-50"
                >
                  Try your own data
                </button>
              )}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleReset}
                title="Start over from the original 400-guest reception plan"
                className="inline-flex items-center gap-xs text-[14px] font-medium text-light-primary hover:underline underline-offset-4 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{busyAction === "reset" ? "Starting over..." : "Start over"}</span>
              </button>

              <ExportMenu
                event={event}
                plan={plan}
                diff={diff}
                familyNames={familyNames}
                disabled={busyAction !== null}
              />
            </div>
          </div>
        </section>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-[20px] border border-rose/40 bg-rose-soft px-lg py-md text-body-md font-medium text-light-on-surface"
          >
            {errorMsg}
          </div>
        )}

        {/* Inline Add Late Guests Form */}
        <AddLateGuestsPanel
          open={lateFormOpen}
          onClose={() => setLateFormOpen(false)}
          existingGuestIds={existingGuestIds}
          onSubmitLateGuests={handleCustomLateGuests}
        />

        {/* Late RSVP Minimal-Move Diff Note (only visible after a late arrival change) */}
        <ScoreCard
          event={event}
          plan={plan}
          diff={diff}
          familyNames={familyNames}
          onSelectGuest={(gid) => setSelectedGuestId(gid)}
          onFocusTable={focusTable}
        />

        {/* Two-Column Grid (24px gap, 62% left / 38% sticky right, single-column under 900px) */}
        <div className="grid grid-cols-1 min-[900px]:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] gap-[24px] items-stretch">
          <div
            ref={hallMapFocusRef}
            tabIndex={-1}
            className="min-w-0 flex flex-col gap-md focus:outline-none"
          >
            {activeTab === "rules" && (
              <PlumTabToolbar
                standalone
                activeTab={activeTab}
                onTabChange={setActiveTab}
                guestCount={event.guests.length}
                highlightedCount={highlightedCount}
                totalTables={event.tables.length}
              />
            )}

            {activeTab === "floor" && (
              <FloorPlan
                event={event}
                plan={plan}
                diff={diff}
                familyNames={familyNames}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                selectedGuestId={selectedGuestId}
                drawerTableId={focusedTableId}
                onSelectTable={(tid) => setFocusedTableId(tid)}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onHighlightCountChange={setHighlightedCount}
              />
            )}

            {activeTab === "guests" && (
              <GuestList
                event={event}
                plan={plan}
                diff={diff}
                familyNames={familyNames}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                highlightedCount={highlightedCount}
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
                familyNames={familyNames}
                onSelectGuest={(gid) => setSelectedGuestId(gid)}
                onAddSeparation={handleAddSeparation}
                onUnpinGuest={(gid) => handlePinGuest(gid, null)}
              />
            )}
          </div>

          <div
            id="why-here-panel"
            className="min-[900px]:sticky min-[900px]:top-md min-[900px]:max-h-[calc(100vh-2rem)] min-w-0 flex flex-col gap-[24px]"
          >
            <TableDrawerPanel
              event={event}
              plan={plan}
              diff={diff}
              familyNames={familyNames}
              drawerTableId={focusedTableId}
              selectedGuestId={selectedGuestId}
              onCloseDrawer={() => setFocusedTableId(null)}
              onSelectGuest={(gid) => setSelectedGuestId(gid)}
            />

            <WhyHerePanel
              event={event}
              plan={plan}
              diff={diff}
              familyNames={familyNames}
              selectedGuestId={selectedGuestId}
              onSelectGuest={(gid) => setSelectedGuestId(gid)}
              onPinGuest={handlePinGuest}
            />
          </div>
        </div>
      </main>

      {/* Quiet Footer with Small "Details" Popover */}
      <footer className="max-w-[1440px] w-full mx-auto px-md sm:px-lg py-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-md text-body-sm text-light-on-surface-variant">
        <div className="flex items-center gap-sm">
          <img
            src="/art/diya.png"
            width={32}
            height={36}
            loading="lazy"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="w-7 h-8 sm:w-8 sm:h-9 object-contain shrink-0 pointer-events-none select-none"
          />
          <img
            src="/art/lotus.png"
            width={40}
            height={30}
            loading="lazy"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="w-9 h-[27px] sm:w-10 sm:h-[30px] object-contain shrink-0 pointer-events-none select-none"
          />
          <span>
            Bandhan · {event.name} · {event.date}
          </span>
        </div>

        <div className="relative">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            className="sticker-chip inline-flex items-center gap-xs px-md py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:border-light-primary"
          >
            <Info className="w-4 h-4 text-light-primary" aria-hidden="true" />
            <span>Details · {usingMock ? "Offline sample" : "Live planner"}</span>
          </button>

          {detailsOpen && (
            <div className="absolute bottom-full right-0 mb-sm w-72 max-w-[calc(100vw-2rem)] rounded-[20px] border border-light-outline-variant bg-light-surface-container-lowest p-md shadow-lg z-40 flex flex-col gap-xs text-body-sm">
              <div className="flex items-center justify-between">
                <span className="text-light-on-surface-variant">Connection</span>
                <span className="inline-flex items-center gap-xs font-semibold text-light-on-surface">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      usingMock ? "bg-warm-zone" : "bg-light-primary"
                    }`}
                  />
                  {usingMock ? "Mock Fallback" : "Live API"}
                </span>
              </div>
              <p className="text-body-sm text-light-on-surface-variant break-all">
                {usingMock ? "Using /web/mock/*.json fixtures" : API_BASE_URL}
              </p>
              <div className="border-t border-light-outline-variant pt-xs mt-xs flex flex-col gap-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">Solver</span>
                  <span className="font-semibold text-light-on-surface">
                    {plan.solverStatus} ({plan.solveTimeMs} ms)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">Seats used</span>
                  <span className="font-semibold text-light-on-surface">
                    {plan.metrics.totalSeatUnitsUsed} / {plan.metrics.totalCapacity} seats
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </footer>

      <CustomDataModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onLoadCustomEvent={handleLoadCustomEvent}
      />
    </div>
  );
}

export default App;
