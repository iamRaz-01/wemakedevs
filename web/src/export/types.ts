import type {
  DoorSource,
  Guest,
  HeaterSource,
  LateRsvpDiffPayload,
  SeatingPlan,
  VenueLayout,
  WeddingEvent,
} from "../types";

export interface ExportCoverSummary {
  eventName: string;
  eventDate: string;
  venueSummary: string;
  summarySentence: string;
  guestsSeated: number;
  activeGuests: number;
  seatUnitsUsed: number;
  totalCapacity: number;
  tablesUsed: number;
  totalTables: number;
  wheelchairGuestsSeated: number;
  wheelchairGuestsTotal: number;
  eldersCount: number;
  separatedPairsApart: number;
  separatedPairsTotal: number;
  unclesStatus: string | null;
  generatedAtText: string;
}

export interface PrintableTableGuestRow {
  guestId: string;
  name: string;
  familyLabel: string;
  role: Guest["role"];
  wheelchair: boolean;
  isElder: boolean;
  isChild: boolean;
  seatUnits: number;
}

export interface PrintableTableCardData {
  tableId: string;
  displayLabel: string;
  zone: "warm" | "neutral" | "draughty";
  zoneLabel: string;
  wheelchairAccessible: boolean;
  seatsUsed: number;
  capacity: number;
  guests: PrintableTableGuestRow[];
  estimatedUnits: number;
}

export interface PrintableSeparationArc {
  id: string;
  label: string;
  fromTableId: string;
  toTableId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  apart: boolean;
}

export interface PrintableHallTableNode {
  tableId: string;
  shortNumber: string;
  x: number;
  y: number;
  zone: "warm" | "neutral" | "draughty";
  zoneCode: "W" | "N" | "D";
  wheelchairAccessible: boolean;
  seatsUsed: number;
  capacity: number;
}

export interface PrintableHallMapData {
  width: number;
  height: number;
  stage: VenueLayout["stage"] | null;
  heaters: HeaterSource[];
  doors: DoorSource[];
  tables: PrintableHallTableNode[];
  separationArcs: PrintableSeparationArc[];
}

export interface PrintableMoveRow {
  guestId: string;
  guestName: string;
  familyLabel: string;
  fromTable: string;
  toTable: string;
  reason: string;
}

export interface PrintableChangesSectionData {
  summaryLine: string;
  addedCount: number;
  movedCount: number;
  removedCount: number;
  unchangedCount: number;
  moveRows: PrintableMoveRow[];
}

export interface PrintableDirectoryEntry {
  guestId: string;
  name: string;
  tableLabel: string;
  cancelled: boolean;
}

export interface PrintableDirectoryGroup {
  letter: string;
  entries: PrintableDirectoryEntry[];
}

export interface ExportSnapshot {
  event: WeddingEvent;
  plan: SeatingPlan;
  diff: LateRsvpDiffPayload | null;
  cover: ExportCoverSummary;
  hallMap: PrintableHallMapData;
  tablePages: PrintableTableCardData[][];
  changes: PrintableChangesSectionData | null;
  directoryGroups: PrintableDirectoryGroup[];
}
