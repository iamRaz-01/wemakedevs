export type ZoneType = "warm" | "neutral" | "draught" | "draughty";

export type GuestRole = "grandparent" | "elder" | "adult" | "child" | "vip";
export type GuestSide = "bride" | "groom" | "mutual";
export type RsvpStatus = "confirmed" | "late_add" | "cancelled";

export interface HeaterSource {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
}

export interface DoorSource {
  id: string;
  label: string;
  x: number;
  y: number;
  draughtRadius: number;
}

export interface VenueLayout {
  width: number;
  height: number;
  stage: {
    label: string;
    x: number;
    y: number;
    width: number;
    height: number;
  };
  heaters: HeaterSource[];
  doors: DoorSource[];
}

export interface WeddingTable {
  tableId: string;
  label: string;
  capacity: number;
  x: number;
  y: number;
  zone: ZoneType;
  warmthScore: number;
  draughtRisk: boolean;
  wheelchairAccessible: boolean;
  maxWheelchairs: number;
}

export interface Guest {
  guestId: string;
  name: string;
  familyId: string;
  side: GuestSide;
  role: GuestRole;
  rsvpStatus: RsvpStatus;
  wheelchair: boolean;
  noDraught: boolean;
  warmthPreference: 0 | 1 | 2;
  seatUnits: number;
  avoidGuestIds: string[];
  pinnedTableId: string | null;
  tags: string[];
}

export interface WeddingEvent {
  eventId: string;
  name: string;
  date: string;
  latestPlanId: string | null;
  isCustom?: boolean;
  expiresAt?: string;
  venue: VenueLayout;
  tables: WeddingTable[];
  guests: Guest[];
  constraints?: {
    separate_pairs?: Array<[string, string]>;
    keep_together?: string[];
  };
}

export interface ApiDetailItem {
  code?: string;
  detail: string;
}

export interface CreateCustomEventResponse {
  eventId: string;
  expiresAt?: string;
  warnings: ApiDetailItem[];
  summary: Record<string, number>;
  event: WeddingEvent;
}

export interface PlanMetrics {
  totalGuests: number;
  totalSeatUnitsUsed: number;
  totalCapacity: number;
  hardViolations: number;
  familiesSplit: number;
  warmRequestsTotal: number;
  warmRequestsSatisfied: number;
  noDraughtProtected: number;
  wheelchairsSeated: number;
}

export interface TableSummary {
  tableId: string;
  guestIds: string[];
  seatUnitsUsed: number;
  capacity: number;
  wheelchairCount: number;
  zone: ZoneType;
  warmthScore: number;
}

export interface GuestAssignment {
  guestId: string;
  tableId: string;
  seatUnits: number;
  pinned: boolean;
  satisfaction: "high" | "medium" | "low";
  explanation: string;
}

export interface SeatingPlan {
  planId: string;
  eventId: string;
  createdAt: string;
  solverStatus: string;
  solveTimeMs: number;
  metrics: PlanMetrics;
  tableSummaries: TableSummary[];
  assignments: GuestAssignment[];
}

export interface LateRsvpAddedItem {
  guestId: string;
  name: string;
  familyId: string;
  toTableId: string;
  reason: string;
}

export interface LateRsvpMovedItem {
  guestId: string;
  name: string;
  familyId: string;
  fromTableId: string;
  toTableId: string;
  reason: string;
}

export interface LateRsvpDiffPayload {
  previousPlanId: string;
  newPlanId: string;
  summary: {
    addedCount: number;
    removedCount: number;
    movedCount: number;
    unchangedCount: number;
    tablesImpacted: string[];
  };
  added: LateRsvpAddedItem[];
  removed: Array<{
    guestId: string;
    name: string;
    familyId?: string;
    fromTableId: string | null;
    reason?: string;
  }>;
  moved: LateRsvpMovedItem[];
}

export interface LateRsvpResponse {
  previousPlanId: string;
  newPlan: SeatingPlan;
  diff: LateRsvpDiffPayload;
}

export interface BootstrapResponse {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
}
