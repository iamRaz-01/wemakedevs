import mockEventJson from "../mock/event.json";
import mockSolvedPlanJson from "../mock/solved-plan.json";
import mockLateRsvpJson from "../mock/late-rsvp-diff.json";
import type {
  BootstrapResponse,
  CreateCustomEventResponse,
  Guest,
  LateRsvpDiffPayload,
  LateRsvpResponse,
  RsvpStatus,
  SeatingPlan,
  WeddingEvent,
  WeddingTable,
} from "./types";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000")
  .trim()
  .replace(/\/$/, "");
const FORCE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const ALLOW_MOCK_FALLBACK = import.meta.env.VITE_ALLOW_MOCK_FALLBACK !== "false";

export const API_BASE_URL = RAW_BASE_URL || "http://localhost:8000";
export const USE_MOCK_DATA = FORCE_MOCK;
export const DEFAULT_EVENT_ID = (import.meta.env.VITE_EVENT_ID ?? "shaadi-2026-winter").trim();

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

const mockStores = new Map<string, MockStoreState>([[DEFAULT_EVENT_ID, mockStore]]);

function getMockState(eventId: string): MockStoreState {
  const found = mockStores.get(eventId);
  if (!found) {
    throw new ApiHttpError(404, `Event '${eventId}' was not found or expired after 24 hours.`);
  }
  return found;
}

export class ApiHttpError extends Error {
  status: number;
  details: string[];
  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { headers: initHeaders, ...restInit } = init ?? {};

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...restInit,
    headers: {
      "Content-Type": "application/json",
      ...(initHeaders ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    let msg = text || `HTTP ${response.status} on ${path}`;
    let details: string[] = [];
    try {
      const parsed = JSON.parse(text) as {
        message?: string;
        errors?: Array<{ detail?: string }>;
        conflicts?: Array<{ detail?: string }>;
      };
      details = Array.from(
        new Set(
          [...(parsed.conflicts ?? []), ...(parsed.errors ?? [])]
            .map((c) => c.detail)
            .filter((d): d is string => Boolean(d))
        )
      );
      if (parsed.message) {
        msg = parsed.message;
      }
    } catch {
      // keep raw text
    }
    throw new ApiHttpError(response.status, msg, details);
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
      const accessible = event.tables.find((x) => x.wheelchairAccessible)?.tableId;
      const fallbackTid =
        g.pinnedTableId ?? (g.wheelchair && accessible ? accessible : event.tables[0]?.tableId ?? "T01");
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

export async function createCustomEvent(
  payload: unknown
): Promise<CreateCustomEventResponse> {
  return withMockFallback(
    () =>
      fetchJson<CreateCustomEventResponse>(`/api/events`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    async () => {
      const raw = payload as Record<string, unknown>;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new ApiHttpError(400, "Event payload must be a JSON object.");
      }
      const rawTables = raw.tables as Array<Record<string, unknown>> | undefined;
      const rawGuests = raw.guests as Array<Record<string, unknown>> | undefined;
      if (!Array.isArray(rawTables) || rawTables.length === 0) {
        throw new ApiHttpError(400, "tables is required and must be a non-empty JSON array.");
      }
      if (!Array.isArray(rawGuests) || rawGuests.length === 0) {
        throw new ApiHttpError(400, "guests is required and must be a non-empty JSON array.");
      }
      if (rawTables.length > 60) {
        throw new ApiHttpError(400, `Custom events are limited to 60 tables (received ${rawTables.length}).`);
      }
      if (rawGuests.length > 500) {
        throw new ApiHttpError(400, `Custom events are limited to 500 guests (received ${rawGuests.length}).`);
      }

      const errs: string[] = [];
      const seenTables = new Map<string, number>();
      const tables: WeddingTable[] = [];
      rawTables.forEach((t, idx) => {
        if (!t || typeof t !== "object") {
          errs.push(`tables[${idx}] must be a JSON object.`);
          return;
        }
        const rawTid = t.tableId ?? t.table_id ?? t.id;
        const tid = rawTid != null ? String(rawTid).trim() : "";
        if (!tid) {
          errs.push(`tables[${idx}].tableId (or table_id) is required.`);
          return;
        }
        if (seenTables.has(tid)) {
          errs.push(`duplicate tableId "${tid}" at tables[${seenTables.get(tid)}] and tables[${idx}]`);
          return;
        }
        seenTables.set(tid, idx);
        const cap = t.capacity;
        if (typeof cap !== "number" || !Number.isInteger(cap) || cap < 1) {
          errs.push(`tables[${idx}].capacity ("${tid}") is required and must be a positive integer.`);
          return;
        }
        const zoneRaw = String(t.zone ?? "neutral").trim().toLowerCase();
        if (!["warm", "neutral", "draught", "draughty"].includes(zoneRaw)) {
          errs.push(`tables[${idx}].zone ("${tid}") must be "warm", "neutral", or "draughty".`);
          return;
        }
        const uiZone = (zoneRaw === "draughty" ? "draught" : zoneRaw) as WeddingTable["zone"];
        const acc = Boolean(t.wheelchairAccessible ?? t.wheelchair_accessible ?? false);
        tables.push({
          tableId: tid,
          label: String(t.label ?? `Table ${idx + 1}`),
          capacity: cap,
          x: Number(t.x ?? 180 + (idx % 5) * 210),
          y: Number(t.y ?? 170 + Math.floor(idx / 5) * 140),
          zone: uiZone,
          warmthScore: Number(t.warmthScore ?? (uiZone === "warm" ? 10 : uiZone === "draught" ? 1 : 5)),
          draughtRisk: Boolean(t.draughtRisk ?? uiZone === "draught"),
          wheelchairAccessible: acc,
          maxWheelchairs: Number(t.maxWheelchairs ?? t.max_wheelchairs ?? (acc ? 2 : 0)),
        });
      });

      const seenGuests = new Map<string, number>();
      const guests: Guest[] = [];
      rawGuests.forEach((g, idx) => {
        if (!g || typeof g !== "object") {
          errs.push(`guests[${idx}] must be a JSON object.`);
          return;
        }
        const rawGid = g.guestId ?? g.guest_id ?? g.id;
        const gid = rawGid != null ? String(rawGid).trim() : "";
        if (!gid) {
          errs.push(`guests[${idx}].guestId (or guest_id) is required.`);
          return;
        }
        if (seenGuests.has(gid)) {
          errs.push(`duplicate guestId "${gid}" at guests[${seenGuests.get(gid)}] and guests[${idx}]`);
          return;
        }
        seenGuests.set(gid, idx);
        const name = typeof g.name === "string" ? g.name.trim() : "";
        if (!name) {
          errs.push(`guests[${idx}].name is required.`);
          return;
        }
        if (g.age !== undefined && g.age !== null && (typeof g.age !== "number" || Number.isNaN(g.age) || g.age < 0)) {
          errs.push(`guests[${idx}].age must be a number.`);
          return;
        }
        const wc = Boolean(g.wheelchair ?? g.needs_wheelchair ?? false);
        const nd = Boolean(g.noDraught ?? g.cold_sensitive ?? g.coldSensitive ?? false);
        guests.push({
          guestId: gid,
          name,
          familyId: String(g.familyId ?? g.family_id ?? "FAM-SOLO"),
          side: (g.side as Guest["side"]) ?? "mutual",
          role: (g.role as Guest["role"]) ?? (nd ? "elder" : "adult"),
          rsvpStatus: (g.rsvpStatus as RsvpStatus) ?? "confirmed",
          wheelchair: wc,
          noDraught: nd,
          warmthPreference: (g.warmthPreference as 0 | 1 | 2) ?? (nd ? 2 : 1),
          seatUnits: Number(g.seatUnits ?? (wc ? 2 : 1)),
          avoidGuestIds: Array.isArray(g.avoidGuestIds) ? g.avoidGuestIds.map(String) : [],
          pinnedTableId: (g.pinnedTableId ?? g.pinned_table_id ?? null) as string | null,
          tags: Array.isArray(g.tags) ? g.tags.map(String) : [],
        });
      });

      const activeGuests = guests.filter((g) => g.rsvpStatus !== "cancelled");
      const totalUnits = activeGuests.reduce((s, g) => s + g.seatUnits, 0);
      const totalCap = tables.reduce((s, t) => s + t.capacity, 0);
      if (totalCap > 0 && totalUnits > totalCap) {
        errs.push(`total guests (${activeGuests.length}, requiring ${totalUnits} seat-units) exceed total seats (${totalCap})`);
      }
      const wcGuests = activeGuests.filter((g) => g.wheelchair);
      const wcCap = tables
        .filter((t) => t.wheelchairAccessible && t.capacity >= 2)
        .reduce((s, t) => s + t.maxWheelchairs, 0);
      if (wcGuests.length > wcCap) {
        if (wcCap === 0) {
          errs.push(`guest "${wcGuests[0].guestId}" is a wheelchair user but no accessible table exists`);
        } else {
          errs.push(`${wcGuests.length} wheelchair guests require accessible tables, but accessible tables allow at most ${wcCap}`);
        }
      }
      if (errs.length > 0) {
        throw new ApiHttpError(400, errs[0], errs);
      }

      const eventId = `custom-${Math.random().toString(16).slice(2, 12)}`;
      const eventObj: WeddingEvent = {
        eventId,
        name: String(raw.name ?? "Custom Wedding Seating Event"),
        date: String(raw.date ?? new Date().toISOString().slice(0, 10)),
        latestPlanId: "plan-001",
        isCustom: true,
        venue: (raw.venue as WeddingEvent["venue"]) ?? deepClone((mockEventJson as WeddingEvent).venue),
        tables,
        guests,
      };
      const initPlan = recomputeMockPlanFromState(
        {
          planId: "plan-001",
          eventId,
          createdAt: new Date().toISOString(),
          solverStatus: "FEASIBLE",
          solveTimeMs: 120,
          metrics: {
            totalGuests: guests.length,
            totalSeatUnitsUsed: guests.reduce((s, x) => s + x.seatUnits, 0),
            totalCapacity: tables.reduce((s, x) => s + x.capacity, 0),
            hardViolations: 0,
            familiesSplit: 0,
            warmRequestsTotal: 0,
            warmRequestsSatisfied: 0,
            noDraughtProtected: 0,
            wheelchairsSeated: 0,
          },
          tableSummaries: [],
          assignments: [],
        },
        eventObj
      );
      mockStores.set(eventId, { event: eventObj, plan: initPlan, diff: null, lateApplied: false });
      return {
        eventId,
        warnings: [],
        summary: { activeGuests: guests.length },
        event: deepClone(eventObj),
      };
    }
  );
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
    async () => {
      const st = getMockState(eventId);
      return {
        event: deepClone(st.event),
        plan: deepClone(st.plan),
        diff: st.diff ? deepClone(st.diff) : null,
      };
    }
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
      const st = getMockState(eventId);
      st.plan = recomputeMockPlanFromState(st.plan, st.event);
      return deepClone(st.plan);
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
      const st = getMockState(eventId);
      if (eventId === DEFAULT_EVENT_ID && addGuests === DEFAULT_LATE_RSVP_FAMILY && cancelGuestIds.length === 0) {
        const fixture = deepClone(mockLateRsvpJson as LateRsvpResponse);
        if (!st.lateApplied) {
          const existingIds = new Set(st.event.guests.map((g) => g.guestId));
          for (const g of addGuests) {
            if (!existingIds.has(g.guestId)) st.event.guests.push(deepClone(g));
          }
          st.lateApplied = true;
        }
        st.plan = recomputeMockPlanFromState(fixture.newPlan, st.event);
        st.diff = fixture.diff;
        st.event.latestPlanId = st.plan.planId;
        return {
          previousPlanId: fixture.previousPlanId,
          newPlan: deepClone(st.plan),
          diff: deepClone(fixture.diff),
        };
      }

      const prevCount = st.event.guests.filter((g) => g.rsvpStatus !== "cancelled").length;
      const existingIds = new Set(st.event.guests.map((g) => g.guestId));
      const addedItems = [];
      for (const g of addGuests) {
        if (!existingIds.has(g.guestId)) {
          st.event.guests.push(deepClone(g));
          existingIds.add(g.guestId);
        }
      }
      st.plan = recomputeMockPlanFromState(st.plan, st.event);
      const assignMap = new Map(st.plan.assignments.map((a) => [a.guestId, a.tableId]));
      for (const g of addGuests) {
        const tid = assignMap.get(g.guestId) ?? st.event.tables[0]?.tableId ?? "T01";
        addedItems.push({
          guestId: g.guestId,
          name: g.name,
          familyId: g.familyId,
          toTableId: tid,
          reason: `Late RSVP placed at ${tid} while keeping prior assignments anchored.`,
        });
      }
      const nextDiff: LateRsvpDiffPayload = {
        previousPlanId: st.plan.planId,
        newPlanId: "plan-custom-rsvp",
        summary: {
          addedCount: addedItems.length,
          removedCount: cancelGuestIds.length,
          movedCount: 0,
          unchangedCount: prevCount,
          tablesImpacted: Array.from(new Set(addedItems.map((i) => i.toTableId))),
        },
        added: addedItems,
        removed: [],
        moved: [],
      };
      st.diff = nextDiff;
      return {
        previousPlanId: st.plan.planId,
        newPlan: deepClone(st.plan),
        diff: deepClone(nextDiff),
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
      const st = getMockState(eventId);
      const g = st.event.guests.find((x) => x.guestId === guestId);
      if (g) g.pinnedTableId = pinnedTableId;
      st.plan = recomputeMockPlanFromState(st.plan, st.event);
      return {
        event: deepClone(st.event),
        plan: deepClone(st.plan),
        diff: st.diff ? deepClone(st.diff) : null,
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
      const st = getMockState(eventId);
      const g = st.event.guests.find((x) => x.guestId === guestId);
      if (g) g.rsvpStatus = rsvpStatus;
      st.plan = recomputeMockPlanFromState(st.plan, st.event);
      return {
        event: deepClone(st.event),
        plan: deepClone(st.plan),
        diff: st.diff ? deepClone(st.diff) : null,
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
      const st = getMockState(eventId);
      const a = st.event.guests.find((x) => x.guestId === guestAId);
      const b = st.event.guests.find((x) => x.guestId === guestBId);
      if (a && b && a.guestId !== b.guestId) {
        if (!a.avoidGuestIds.includes(b.guestId)) a.avoidGuestIds.push(b.guestId);
        if (!b.avoidGuestIds.includes(a.guestId)) b.avoidGuestIds.push(a.guestId);
      }
      st.plan = recomputeMockPlanFromState(st.plan, st.event);
      return {
        event: deepClone(st.event),
        plan: deepClone(st.plan),
        diff: st.diff ? deepClone(st.diff) : null,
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
