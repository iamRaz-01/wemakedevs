import mockEventJson from "../mock/event.json";
import mockSolvedPlanJson from "../mock/solved-plan.json";
import mockLateRsvpJson from "../mock/late-rsvp-diff.json";
import type {
  BootstrapResponse,
  Guest,
  LateRsvpDiffPayload,
  LateRsvpResponse,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
} from "./types";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000")
  .trim()
  .replace(/\/$/, "");
const FORCE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const ALLOW_MOCK_FALLBACK = import.meta.env.VITE_ALLOW_MOCK_FALLBACK !== "false";

export const API_BASE_URL = RAW_BASE_URL || "http://localhost:8000";
export const USE_MOCK_DATA = FORCE_MOCK;
export const DEFAULT_EVENT_ID = (import.meta.env.VITE_EVENT_ID ?? "shaadi-2026-winter").trim();

const AUTH_STORAGE_KEY = "bandhan_runtime_bearer_token";
let runtimeAuthToken =
  typeof window !== "undefined" ? window.sessionStorage.getItem(AUTH_STORAGE_KEY) ?? "" : "";

export function getAuthToken(): string {
  return runtimeAuthToken;
}

export function setAuthToken(token: string): void {
  runtimeAuthToken = token.trim();
  if (typeof window !== "undefined") {
    if (runtimeAuthToken) {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, runtimeAuthToken);
    } else {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }
}

let activeMockFallback = FORCE_MOCK;

export function isUsingMockMode(): boolean {
  return FORCE_MOCK || activeMockFallback;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// Default simulated late-RSVP family matching /web/mock/late-rsvp-diff.json
export const DEFAULT_LATE_RSVP_FAMILY: Guest[] = [
  {
    guestId: "G401",
    name: "Bua Sunita Malhotra",
    familyId: "FAM-099",
    side: "groom",
    role: "elder",
    rsvpStatus: "late_add",
    wheelchair: true,
    noDraught: true,
    warmthPreference: 2,
    seatUnits: 2,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: ["late-rsvp", "wheelchair", "no-draught", "warm-priority"],
  },
  {
    guestId: "G402",
    name: "Fufaji Rajeev Malhotra",
    familyId: "FAM-099",
    side: "groom",
    role: "elder",
    rsvpStatus: "late_add",
    wheelchair: false,
    noDraught: true,
    warmthPreference: 2,
    seatUnits: 1,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: ["late-rsvp", "no-draught", "warm-priority"],
  },
  {
    guestId: "G403",
    name: "Nikhil Malhotra",
    familyId: "FAM-099",
    side: "groom",
    role: "adult",
    rsvpStatus: "late_add",
    wheelchair: false,
    noDraught: false,
    warmthPreference: 1,
    seatUnits: 1,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: ["late-rsvp"],
  },
  {
    guestId: "G404",
    name: "Sonal Malhotra",
    familyId: "FAM-099",
    side: "groom",
    role: "adult",
    rsvpStatus: "late_add",
    wheelchair: false,
    noDraught: false,
    warmthPreference: 1,
    seatUnits: 1,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: ["late-rsvp"],
  },
  {
    guestId: "G405",
    name: "Aarohi Malhotra",
    familyId: "FAM-099",
    side: "groom",
    role: "child",
    rsvpStatus: "late_add",
    wheelchair: false,
    noDraught: true,
    warmthPreference: 2,
    seatUnits: 1,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: ["late-rsvp", "no-draught"],
  },
];

interface MockStoreState {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  lateApplied: boolean;
}

const mockStore: MockStoreState = {
  event: deepClone(mockEventJson as WeddingEvent),
  plan: deepClone(mockSolvedPlanJson as SeatingPlan),
  diff: null,
  lateApplied: false,
};

class ApiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { headers: initHeaders, ...restInit } = init ?? {};
  const method = (restInit.method ?? "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const authHeaders: Record<string, string> =
    isMutation && runtimeAuthToken ? { Authorization: `Bearer ${runtimeAuthToken}` } : {};

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...restInit,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(initHeaders ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    let msg = text || `HTTP ${response.status} on ${path}`;
    try {
      const parsed = JSON.parse(text) as {
        message?: string;
        conflicts?: Array<{ detail?: string }>;
      };
      if (parsed.message) {
        const extra = parsed.conflicts?.map((c) => c.detail).filter(Boolean).join(" ");
        msg = extra ? `${parsed.message} ${extra}` : parsed.message;
      }
    } catch {
      // keep raw text
    }
    throw new ApiHttpError(response.status, msg);
  }
  return (await response.json()) as T;
}

async function withMockFallback<T>(liveCall: () => Promise<T>, mockCall: () => Promise<T>): Promise<T> {
  if (FORCE_MOCK || activeMockFallback) {
    return mockCall();
  }
  try {
    return await liveCall();
  } catch (err) {
    // Only fall back on network/connection errors (not 4xx/5xx API validation errors)
    if (ALLOW_MOCK_FALLBACK && !(err instanceof ApiHttpError)) {
      activeMockFallback = true;
      return mockCall();
    }
    throw err;
  }
}

function recomputeMockPlanFromState(basePlan: SeatingPlan, event: WeddingEvent): SeatingPlan {
  const plan = deepClone(basePlan);
  const tableById = new Map(event.tables.map((t) => [t.tableId, t]));
  const guestById = new Map(event.guests.map((g) => [g.guestId, g]));

  // Keep only active guests & honor manual pins
  const activeAssignments = plan.assignments
    .filter((a) => {
      const g = guestById.get(a.guestId);
      return g && g.rsvpStatus !== "cancelled";
    })
    .map((a) => {
      const g = guestById.get(a.guestId)!;
      if (g.pinnedTableId && tableById.has(g.pinnedTableId) && g.pinnedTableId !== a.tableId) {
        const target = tableById.get(g.pinnedTableId)!;
        return {
          ...a,
          tableId: g.pinnedTableId,
          pinned: true,
          explanation: `Manually pinned to ${target.label} (${target.zone} zone, warmth ${target.warmthScore}/10).`,
        };
      }
      return {
        ...a,
        pinned: g.pinnedTableId !== null,
      };
    });

  // Ensure any newly uncancelled active guest has an assignment
  const assignedIds = new Set(activeAssignments.map((a) => a.guestId));
  for (const g of event.guests) {
    if (g.rsvpStatus !== "cancelled" && !assignedIds.has(g.guestId)) {
      const fallbackTid = g.pinnedTableId ?? (g.wheelchair ? "T02" : "T15");
      const t = tableById.get(fallbackTid) ?? event.tables[0];
      activeAssignments.push({
        guestId: g.guestId,
        tableId: t.tableId,
        seatUnits: g.seatUnits,
        pinned: g.pinnedTableId !== null,
        satisfaction: "high",
        explanation: `Assigned to ${t.label} (${t.zone} zone, warmth ${t.warmthScore}/10) after RSVP confirmation.`,
      });
    }
  }

  const guestsPerTable = new Map<string, Guest[]>();
  for (const t of event.tables) guestsPerTable.set(t.tableId, []);
  for (const a of activeAssignments) {
    const g = guestById.get(a.guestId);
    if (g) guestsPerTable.get(a.tableId)?.push(g);
  }

  let hardViolations = 0;
  let warmSatisfied = 0;
  let warmTotal = 0;
  let noDraughtProtected = 0;
  let wheelchairsSeated = 0;

  const familyTables = new Map<string, Set<string>>();
  for (const a of activeAssignments) {
    const g = guestById.get(a.guestId)!;
    const t = tableById.get(a.tableId)!;
    if (!familyTables.has(g.familyId)) familyTables.set(g.familyId, new Set());
    familyTables.get(g.familyId)!.add(t.tableId);

    if (g.warmthPreference === 2) {
      warmTotal++;
      if (t.zone === "warm") warmSatisfied++;
    }
    if (g.noDraught && !t.draughtRisk) noDraughtProtected++;
    if (g.noDraught && t.draughtRisk) hardViolations++;
    if (g.wheelchair && t.wheelchairAccessible) wheelchairsSeated++;
    if (g.wheelchair && !t.wheelchairAccessible) hardViolations++;
  }

  const tableSummaries = event.tables.map((t) => {
    const gs = guestsPerTable.get(t.tableId) ?? [];
    const seatUnitsUsed = gs.reduce((sum, g) => sum + g.seatUnits, 0);
    const wcCount = gs.filter((g) => g.wheelchair).length;
    if (seatUnitsUsed > t.capacity) hardViolations++;
    if (wcCount > t.maxWheelchairs) hardViolations++;
    const ids = new Set(gs.map((g) => g.guestId));
    for (const g of gs) {
      if (g.avoidGuestIds.some((av) => ids.has(av))) hardViolations++;
    }
    return {
      tableId: t.tableId,
      guestIds: gs.map((g) => g.guestId),
      seatUnitsUsed,
      capacity: t.capacity,
      wheelchairCount: wcCount,
      zone: t.zone,
      warmthScore: t.warmthScore,
    };
  });

  const familiesSplit = Array.from(familyTables.values()).filter((s) => s.size > 1).length;

  plan.assignments = activeAssignments;
  plan.tableSummaries = tableSummaries;
  plan.metrics = {
    totalGuests: activeAssignments.length,
    totalSeatUnitsUsed: tableSummaries.reduce((s, t) => s + t.seatUnitsUsed, 0),
    totalCapacity: event.tables.reduce((s, t) => s + t.capacity, 0),
    hardViolations,
    familiesSplit,
    warmRequestsTotal: warmTotal,
    warmRequestsSatisfied: warmSatisfied,
    noDraughtProtected,
    wheelchairsSeated,
  };
  return plan;
}

export async function bootstrapEvent(
  eventId: string = DEFAULT_EVENT_ID
): Promise<BootstrapResponse> {
  return withMockFallback(
    async () => {
      const event = await fetchJson<WeddingEvent>(`/api/events/${eventId}`);
      const plan = event.latestPlanId
        ? await fetchJson<SeatingPlan>(`/api/events/${eventId}/plans/${event.latestPlanId}`)
        : await fetchJson<SeatingPlan>(`/api/events/${eventId}/solve`, {
            method: "POST",
            body: JSON.stringify({}),
          });
      return { event, plan, diff: null };
    },
    async () => ({
      event: deepClone(mockStore.event),
      plan: deepClone(mockStore.plan),
      diff: mockStore.diff ? deepClone(mockStore.diff) : null,
    })
  );
}

export async function solveSeatingPlan(
  eventId: string = DEFAULT_EVENT_ID
): Promise<SeatingPlan> {
  return withMockFallback(
    () =>
      fetchJson<SeatingPlan>(`/api/events/${eventId}/solve`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    async () => {
      await new Promise((r) => setTimeout(r, 250));
      mockStore.plan = recomputeMockPlanFromState(mockStore.plan, mockStore.event);
      return deepClone(mockStore.plan);
    }
  );
}

export async function triggerLateRsvp(
  eventId: string = DEFAULT_EVENT_ID,
  addGuests: Guest[] = DEFAULT_LATE_RSVP_FAMILY,
  cancelGuestIds: string[] = []
): Promise<LateRsvpResponse> {
  return withMockFallback(
    () =>
      fetchJson<LateRsvpResponse>(`/api/events/${eventId}/rsvp/late`, {
        method: "POST",
        body: JSON.stringify({
          basePlanId: null,
          stabilityPenaltyPerMove: 500,
          addGuests,
          cancelGuestIds,
        }),
      }),
    async () => {
      await new Promise((r) => setTimeout(r, 300));
      const fixture = deepClone(mockLateRsvpJson as LateRsvpResponse);
      if (!mockStore.lateApplied) {
        const existingIds = new Set(mockStore.event.guests.map((g) => g.guestId));
        for (const g of addGuests) {
          if (!existingIds.has(g.guestId)) {
            mockStore.event.guests.push(deepClone(g));
          }
        }
        mockStore.lateApplied = true;
      }
      mockStore.plan = recomputeMockPlanFromState(fixture.newPlan, mockStore.event);
      mockStore.diff = fixture.diff;
      mockStore.event.latestPlanId = mockStore.plan.planId;
      return {
        previousPlanId: fixture.previousPlanId,
        newPlan: deepClone(mockStore.plan),
        diff: deepClone(fixture.diff),
      };
    }
  );
}

export async function pinGuestToTable(
  eventId: string,
  guestId: string,
  pinnedTableId: string | null
): Promise<BootstrapResponse> {
  return withMockFallback(
    async () => {
      await fetchJson(`/api/events/${eventId}/guests/${guestId}/pin`, {
        method: "PATCH",
        body: JSON.stringify({ pinnedTableId }),
      });
      const plan = await fetchJson<SeatingPlan>(`/api/events/${eventId}/solve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const event = await fetchJson<WeddingEvent>(`/api/events/${eventId}`);
      return { event, plan, diff: null };
    },
    async () => {
      const g = mockStore.event.guests.find((x) => x.guestId === guestId);
      if (g) g.pinnedTableId = pinnedTableId;
      mockStore.plan = recomputeMockPlanFromState(mockStore.plan, mockStore.event);
      return {
        event: deepClone(mockStore.event),
        plan: deepClone(mockStore.plan),
        diff: mockStore.diff ? deepClone(mockStore.diff) : null,
      };
    }
  );
}

export async function updateGuestRsvpStatus(
  eventId: string,
  guestId: string,
  rsvpStatus: RsvpStatus
): Promise<BootstrapResponse> {
  return withMockFallback(
    async () => {
      if (rsvpStatus === "cancelled") {
        const res = await fetchJson<LateRsvpResponse>(`/api/events/${eventId}/rsvp/late`, {
          method: "POST",
          body: JSON.stringify({
            basePlanId: null,
            stabilityPenaltyPerMove: 500,
            addGuests: [],
            cancelGuestIds: [guestId],
          }),
        });
        const event = await fetchJson<WeddingEvent>(`/api/events/${eventId}`);
        return { event, plan: res.newPlan, diff: res.diff };
      }

      await fetchJson(`/api/events/${eventId}/guests/${guestId}/rsvp`, {
        method: "PATCH",
        body: JSON.stringify({ rsvpStatus }),
      });
      const plan = await fetchJson<SeatingPlan>(`/api/events/${eventId}/solve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const event = await fetchJson<WeddingEvent>(`/api/events/${eventId}`);
      return { event, plan, diff: null };
    },
    async () => {
      const g = mockStore.event.guests.find((x) => x.guestId === guestId);
      if (g) g.rsvpStatus = rsvpStatus;
      mockStore.plan = recomputeMockPlanFromState(mockStore.plan, mockStore.event);
      return {
        event: deepClone(mockStore.event),
        plan: deepClone(mockStore.plan),
        diff: mockStore.diff ? deepClone(mockStore.diff) : null,
      };
    }
  );
}

export async function addSeparationConstraint(
  eventId: string,
  guestAId: string,
  guestBId: string
): Promise<BootstrapResponse> {
  return withMockFallback(
    async () => {
      const res = await fetchJson<LateRsvpResponse>(`/api/events/${eventId}/rsvp/late`, {
        method: "POST",
        body: JSON.stringify({
          basePlanId: null,
          stabilityPenaltyPerMove: 500,
          addGuests: [],
          cancelGuestIds: [],
          addSeparatePairs: [[guestAId, guestBId]],
        }),
      });
      const event = await fetchJson<WeddingEvent>(`/api/events/${eventId}`);
      return { event, plan: res.newPlan, diff: res.diff };
    },
    async () => {
      const a = mockStore.event.guests.find((x) => x.guestId === guestAId);
      const b = mockStore.event.guests.find((x) => x.guestId === guestBId);
      if (a && b && a.guestId !== b.guestId) {
        if (!a.avoidGuestIds.includes(b.guestId)) a.avoidGuestIds.push(b.guestId);
        if (!b.avoidGuestIds.includes(a.guestId)) b.avoidGuestIds.push(a.guestId);
      }
      mockStore.plan = recomputeMockPlanFromState(mockStore.plan, mockStore.event);
      return {
        event: deepClone(mockStore.event),
        plan: deepClone(mockStore.plan),
        diff: mockStore.diff ? deepClone(mockStore.diff) : null,
      };
    }
  );
}

export async function resetDemoEvent(
  eventId: string = DEFAULT_EVENT_ID
): Promise<BootstrapResponse> {
  return withMockFallback(
    async () => {
      await fetchJson(`/api/events/${eventId}/reset`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      return bootstrapEvent(eventId);
    },
    async () => {
      mockStore.event = deepClone(mockEventJson as WeddingEvent);
      mockStore.plan = deepClone(mockSolvedPlanJson as SeatingPlan);
      mockStore.diff = null;
      mockStore.lateApplied = false;
      return {
        event: deepClone(mockStore.event),
        plan: deepClone(mockStore.plan),
        diff: null,
      };
    }
  );
}
