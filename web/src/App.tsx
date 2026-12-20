import { useEffect, useMemo, useState } from "react";
import {
  FileJson,
  HelpCircle,
  Info,
  LayoutGrid,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wand2,
} from "lucide-react";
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
import { FloorPlan } from "./components/FloorPlan";
import { GuestList } from "./components/GuestList";
import { GarlandDivider, PaisleyCorner } from "./components/Ornaments";
import { PetalShower } from "./components/PetalShower";
import { ScoreCard } from "./components/ScoreCard";
import { WelcomeModal } from "./components/WelcomeModal";
import { WhyHerePanel } from "./components/WhyHerePanel";
import { buildFamilyNameMap } from "./familyNames";
import type {
  Guest,
  LateRsvpDiffPayload,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
} from "./types";

type ActiveTab = "floor" | "guests" | "rules";

const WELCOME_SEEN_KEY = "bandhan_welcome_seen_v1";
const SHOW_CUSTOM_UPLOAD_BUTTON = false;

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
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [lateFormOpen, setLateFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [petalBurstKey, setPetalBurstKey] = useState(0);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(WELCOME_SEEN_KEY) !== "true";
    } catch {
      return true;
    }
  });

  const dismissWelcome = () => {
    setWelcomeOpen(false);
    try {
      window.localStorage.setItem(WELCOME_SEEN_KEY, "true");
    } catch {
      // Ignore storage failures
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
    document.title = "Bandhan · Wedding Seating Scrapbook";
    let active = true;
    bootstrapEvent(activeEventId)
      .then((res) => {
        if (!active) return;
        setEvent(res.event);
        setPlan(res.plan);
        setDiff(res.diff);
        setHighlightedCount(res.event.tables.length);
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
    setFocusedTableId(null);
    setHighlightedCount(refreshed.event.tables.length);
    setSelectedGuestId(refreshed.event.guests[0]?.guestId ?? null);
    setActiveTab("floor");
    setErrorMsg(null);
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
      setFocusedTableId(null);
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
      <div className="min-h-screen flex items-center justify-center bg-light-background text-light-on-background p-lg">
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest px-xl py-lg shadow-md flex flex-col items-center gap-md text-center">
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
              Opening the wedding seating scrapbook...
            </span>
          )}
        </div>
      </div>
    );
  }

  const usingMock = isUsingMockMode();

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background font-body overflow-x-hidden">
      <PetalShower burstKey={petalBurstKey} />
      <WelcomeModal open={welcomeOpen} onClose={dismissWelcome} />

      {/* Scrapbook Invitation Header Card */}
      <div className="max-w-[1440px] w-full mx-auto px-lg sm:px-xl pt-lg">
        <header className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl px-lg sm:px-xl py-lg shadow-md overflow-hidden">
          <PaisleyCorner className="hidden sm:block absolute -top-2 left-0 w-16 h-16 text-light-primary/20" />
          <PaisleyCorner flip className="hidden sm:block absolute -top-2 right-0 w-16 h-16 text-accent/20" />

          <div className="relative flex flex-wrap items-center justify-between gap-lg">
            <div className="flex items-center gap-md min-w-0">
              {/* Arched Mandap Couple Emblem */}
              <div className="w-14 h-14 rounded-xl bg-blush-soft border border-blush flex items-center justify-center shrink-0 shadow-sm">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 40 40"
                  fill="none"
                  className="w-9 h-9 text-light-primary"
                  aria-hidden="true"
                >
                  <path
                    d="M7 33V17C7 10.5 13 6 20 6C27 6 33 10.5 33 17V33"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <circle cx="15" cy="18" r="2.6" fill="var(--blush)" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M10.5 30C11 25 13 23 15 23C17 23 19 25 19.5 30" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="25" cy="17" r="2.6" fill="var(--zone-neutral)" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M20.5 30C21 25 23 23 25 23C27 23 29 25 29.5 30" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-sm flex-wrap">
                  <h1 className="font-headline text-display-md text-light-primary leading-none">
                    Bandhan
                  </h1>
                  <span className="sticker-chip px-md py-xs bg-blush-soft border-blush text-light-on-surface font-label text-label-sm">
                    {event.name}
                  </span>
                </div>
                <p className="font-hand text-hand-md text-accent mt-xs leading-snug">
                  With love &amp; warm chai, seating the {event.guests.length} cherished guests of Aarav &amp; Meera
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              <span className="sticker-chip px-md py-xs bg-light-surface-container-low text-light-on-surface-variant text-body-sm">
                {event.date}
              </span>
              <button
                type="button"
                onClick={() => setWelcomeOpen(true)}
                className="sticker-chip inline-flex items-center gap-xs px-md py-xs bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-blush-soft"
              >
                <HelpCircle className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>How it works</span>
              </button>
            </div>
          </div>
        </header>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-lg sm:px-xl py-lg flex flex-col gap-lg">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-light-outline-variant bg-light-error-container px-lg py-md text-body-md font-medium text-light-on-error-container"
          >
            {errorMsg}
          </div>
        )}

        {/* Scrapbook Action Strip */}
        <section
          aria-label="Hall actions"
          className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-lg shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-md"
        >
          <div className="flex flex-col gap-xs">
            <div className="flex flex-wrap items-center gap-sm">
              {event.eventId === DEFAULT_EVENT_ID ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLateRsvp}
                  className="inline-flex items-center justify-center gap-xs px-xl py-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors shadow-sm disabled:opacity-50"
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
                  className="inline-flex items-center justify-center gap-xs px-xl py-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors shadow-sm disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Mausi&apos;s family just landed</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTwelvePresetRsvp}
                className="sticker-chip inline-flex items-center justify-center gap-xs px-md py-sm bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-blush-soft disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>{busyAction === "late12" ? "Adding 12..." : "+12 guests preset"}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setLateFormOpen((v) => !v)}
                className="sticker-chip inline-flex items-center justify-center gap-xs px-md py-sm bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-blush-soft disabled:opacity-50"
              >
                <span>Add late guests...</span>
              </button>
            </div>
            <p className="text-body-sm text-light-on-surface-variant">
              Adds late arrivals and moves as few guests as possible
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-sm">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSolve}
              className="sticker-chip inline-flex items-center justify-center gap-xs px-lg py-sm bg-light-secondary text-light-on-secondary border-light-secondary font-label text-label-md hover:opacity-95 disabled:opacity-50"
            >
              <Wand2 className="w-4 h-4" aria-hidden="true" />
              <span>{busyAction === "solve" ? "Reshuffling..." : "Reshuffle seating"}</span>
            </button>

            {SHOW_CUSTOM_UPLOAD_BUTTON && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setCustomModalOpen(true)}
                className="sticker-chip inline-flex items-center justify-center gap-xs px-md py-sm bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-blush-soft disabled:opacity-50"
              >
                <FileJson className="w-4 h-4" aria-hidden="true" />
                <span>Try your own data</span>
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleReset}
              title="Start over from the original 400-guest reception plan"
              className="sticker-chip inline-flex items-center justify-center gap-xs px-lg py-sm bg-blush text-light-on-surface border-blush font-label text-label-md hover:opacity-90 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{busyAction === "reset" ? "Starting over..." : "Start over"}</span>
            </button>
          </div>
        </section>

        {/* Inline Add Late Guests Form */}
        <AddLateGuestsPanel
          open={lateFormOpen}
          onClose={() => setLateFormOpen(false)}
          existingGuestIds={existingGuestIds}
          onSubmitLateGuests={handleCustomLateGuests}
        />

        {/* Summary Banner + Collapsed "Behind the scenes" + Late RSVP Notes */}
        <ScoreCard
          event={event}
          plan={plan}
          diff={diff}
          familyNames={familyNames}
          onSelectGuest={(gid) => setSelectedGuestId(gid)}
          onFocusTable={focusTable}
        />

        <GarlandDivider />

        {/* Sticker Tabs (Peacock Teal active chip) */}
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div
            role="tablist"
            aria-label="Workspace views"
            className="flex flex-wrap items-center gap-sm"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "floor"}
              onClick={() => setActiveTab("floor")}
              className={`sticker-chip inline-flex items-center gap-xs px-lg py-sm font-label text-label-md ${
                activeTab === "floor"
                  ? "bg-accent text-light-on-primary border-accent"
                  : "bg-light-surface-container-lowest text-light-on-surface hover:bg-blush-soft"
              }`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>Hall map</span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "guests"}
              onClick={() => setActiveTab("guests")}
              className={`sticker-chip inline-flex items-center gap-xs px-lg py-sm font-label text-label-md ${
                activeTab === "guests"
                  ? "bg-accent text-light-on-primary border-accent"
                  : "bg-light-surface-container-lowest text-light-on-surface hover:bg-blush-soft"
              }`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Guest book ({event.guests.length})</span>
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={activeTab === "rules"}
              onClick={() => setActiveTab("rules")}
              className={`sticker-chip inline-flex items-center gap-xs px-lg py-sm font-label text-label-md ${
                activeTab === "rules"
                  ? "bg-accent text-light-on-primary border-accent"
                  : "bg-light-surface-container-lowest text-light-on-surface hover:bg-blush-soft"
              }`}
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Rules &amp; comfort</span>
            </button>
          </div>

          {activeTab === "floor" && (
            <p className="font-hand text-hand-md text-accent tabular-nums">
              {highlightedCount} of {event.tables.length} tables highlighted
            </p>
          )}
        </div>

        {/* Workspace Split: Hall / Guests / Rules + Pinned "Why here?" Note */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-lg min-w-0">
            {activeTab === "floor" && (
              <FloorPlan
                event={event}
                plan={plan}
                diff={diff}
                familyNames={familyNames}
                selectedGuestId={selectedGuestId}
                focusedTableId={focusedTableId}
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

          <div id="why-here-panel" className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-8 min-w-0">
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
      <footer className="max-w-[1440px] w-full mx-auto px-lg sm:px-xl py-lg border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-md text-body-sm text-light-on-surface-variant">
        <span>
          Bandhan · {event.name} · {event.date}
        </span>

        <div className="relative">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            className="sticker-chip inline-flex items-center gap-xs px-md py-xs bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:border-accent"
          >
            <Info className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Details · {usingMock ? "Offline sample" : "Live planner"}</span>
          </button>

          {detailsOpen && (
            <div className="absolute bottom-full right-0 mb-sm w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-md shadow-lg z-40 flex flex-col gap-xs text-body-sm">
              <div className="flex items-center justify-between">
                <span className="text-light-on-surface-variant">Connection</span>
                <span className="inline-flex items-center gap-xs font-semibold text-light-on-surface">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      usingMock ? "bg-warm-zone" : "bg-light-secondary"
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
