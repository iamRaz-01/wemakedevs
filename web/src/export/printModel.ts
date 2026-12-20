import { buildSummarySentence } from "../components/ScoreCard";
import { formatPlainText } from "../familyNames";
import type {
  Guest,
  GuestAssignment,
  LateRsvpDiffPayload,
  SeatingPlan,
  TableSummary,
  WeddingEvent,
  WeddingTable,
} from "../types";
import { formatGenerationTimestamp } from "./sanitize";
import type {
  ExportCoverSummary,
  ExportSnapshot,
  PrintableChangesSectionData,
  PrintableDirectoryEntry,
  PrintableDirectoryGroup,
  PrintableHallMapData,
  PrintableMoveRow,
  PrintableSeparationArc,
  PrintableTableCardData,
  PrintableTableGuestRow,
} from "./types";

function normalizeZone(zone?: string): "warm" | "neutral" | "draughty" {
  if (zone === "warm") return "warm";
  if (zone === "draught" || zone === "draughty") return "draughty";
  return "neutral";
}

function zoneDisplayLabel(zone: "warm" | "neutral" | "draughty"): string {
  if (zone === "warm") return "Warm";
  if (zone === "draughty") return "Draughty";
  return "Neutral";
}

function zoneCode(zone: "warm" | "neutral" | "draughty"): "W" | "N" | "D" {
  if (zone === "warm") return "W";
  if (zone === "draughty") return "D";
  return "N";
}

export function formatPrintableTableTitle(table: WeddingTable): string {
  const numMatch = table.tableId.match(/^T0*(\d+)$/i);
  if (numMatch) {
    return `Table ${numMatch[1].padStart(2, "0")}`;
  }
  const cleanLabel = (table.label ?? "").trim();
  if (cleanLabel && cleanLabel.toLowerCase() !== table.tableId.toLowerCase()) {
    return `${cleanLabel} (${table.tableId})`;
  }
  return cleanLabel || table.tableId;
}

function shortTableNumber(tableId: string): string {
  const m = tableId.match(/^T0*(\d+)$/i);
  if (m) return `T${m[1].padStart(2, "0")}`;
  return tableId;
}

function extractSeparationPairs(event: WeddingEvent): Array<[string, string]> {
  const seen = new Set<string>();
  const pairs: Array<[string, string]> = [];

  for (const rawPair of event.constraints?.separate_pairs ?? []) {
    if (!Array.isArray(rawPair) || rawPair.length !== 2) continue;
    const [a, b] = [String(rawPair[0]), String(rawPair[1])];
    if (!a || !b || a === b) continue;
    const key = a <= b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
    if (!seen.has(key)) {
      seen.add(key);
      pairs.push(a <= b ? [a, b] : [b, a]);
    }
  }

  for (const g of event.guests) {
    for (const other of g.avoidGuestIds ?? []) {
      const a = g.guestId;
      const b = String(other);
      if (!a || !b || a === b) continue;
      const key = a <= b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push(a <= b ? [a, b] : [b, a]);
      }
    }
  }

  return pairs;
}

function buildCoverSummary(
  event: WeddingEvent,
  plan: SeatingPlan,
  now: Date
): ExportCoverSummary {
  const assignMap = new Map(plan.assignments.map((a) => [a.guestId, a.tableId]));
  const activeGuests = event.guests.filter((g) => g.rsvpStatus !== "cancelled");
  const tablesUsed = plan.tableSummaries.filter((s) => s.guestIds.length > 0).length;
  const eldersCount = activeGuests.filter(
    (g) => g.role === "elder" || g.role === "grandparent"
  ).length;
  const wcTotal = activeGuests.filter((g) => g.wheelchair).length;

  const sepPairs = extractSeparationPairs(event);
  let sepApart = 0;
  for (const [a, b] of sepPairs) {
    const tA = assignMap.get(a);
    const tB = assignMap.get(b);
    if (tA && tB && tA !== tB) sepApart += 1;
  }

  const ramesh = event.guests.find((g) => g.guestId === "G011");
  const suresh = event.guests.find((g) => g.guestId === "G015");
  let unclesStatus: string | null = null;
  if (ramesh && suresh) {
    const tA = assignMap.get("G011");
    const tB = assignMap.get("G015");
    unclesStatus =
      tA && tB && tA !== tB
        ? `Kept apart (${tA} & ${tB})`
        : tA && tB
          ? `Same table (${tA})`
          : "Pending assignment";
  }

  const venueName = (event.venue?.stage?.label ?? "").trim();
  const venueSummary = venueName
    ? `${event.tables.length} tables · ${venueName}`
    : `${event.tables.length} tables`;

  return {
    eventName: event.name || "Wedding Reception",
    eventDate: (event.date ?? "").trim(),
    venueSummary,
    summarySentence: buildSummarySentence(event, plan),
    guestsSeated: plan.assignments.length,
    activeGuests: activeGuests.length,
    seatUnitsUsed: plan.metrics.totalSeatUnitsUsed,
    totalCapacity: plan.metrics.totalCapacity,
    tablesUsed,
    totalTables: event.tables.length,
    wheelchairGuestsSeated: plan.metrics.wheelchairsSeated,
    wheelchairGuestsTotal: wcTotal,
    eldersCount,
    separatedPairsApart: sepApart,
    separatedPairsTotal: sepPairs.length,
    unclesStatus,
    generatedAtText: formatGenerationTimestamp(now),
  };
}

function buildHallMapData(
  event: WeddingEvent,
  plan: SeatingPlan
): PrintableHallMapData {
  const tables = event.tables;
  const maxX = tables.reduce((acc, t) => Math.max(acc, Number(t.x) || 0), 0);
  const maxY = tables.reduce((acc, t) => Math.max(acc, Number(t.y) || 0), 0);
  const width = Math.max(Number(event.venue?.width) || 0, maxX + 120, 1200);
  const height = Math.max(Number(event.venue?.height) || 0, maxY + 135, 820);

  const summaryByTable = new Map<string, TableSummary>(
    plan.tableSummaries.map((s) => [s.tableId, s])
  );
  const tableById = new Map<string, WeddingTable>(tables.map((t) => [t.tableId, t]));
  const guestById = new Map<string, Guest>(event.guests.map((g) => [g.guestId, g]));
  const assignMap = new Map(plan.assignments.map((a) => [a.guestId, a.tableId]));

  const mapTables = tables.map((t) => {
    const nz = normalizeZone(t.zone);
    const sum = summaryByTable.get(t.tableId);
    return {
      tableId: t.tableId,
      shortNumber: shortTableNumber(t.tableId),
      x: t.x,
      y: t.y,
      zone: nz,
      zoneCode: zoneCode(nz),
      wheelchairAccessible: Boolean(t.wheelchairAccessible),
      seatsUsed: sum?.seatUnitsUsed ?? 0,
      capacity: t.capacity,
    };
  });

  const sepPairs = extractSeparationPairs(event);
  const separationArcs: PrintableSeparationArc[] = [];
  for (const [aId, bId] of sepPairs) {
    const tAId = assignMap.get(aId);
    const tBId = assignMap.get(bId);
    if (!tAId || !tBId) continue;
    const tA = tableById.get(tAId);
    const tB = tableById.get(tBId);
    if (!tA || !tB) continue;
    if (!Number.isFinite(tA.x) || !Number.isFinite(tA.y) || !Number.isFinite(tB.x) || !Number.isFinite(tB.y)) {
      continue;
    }
    const gA = guestById.get(aId);
    const gB = guestById.get(bId);
    const labelA = gA?.name?.split(" ").slice(-1)[0] ?? aId;
    const labelB = gB?.name?.split(" ").slice(-1)[0] ?? bId;
    separationArcs.push({
      id: `${aId}-${bId}`,
      label: `kept apart (${labelA} / ${labelB})`,
      fromTableId: tA.tableId,
      toTableId: tB.tableId,
      x1: tA.x,
      y1: tA.y,
      x2: tB.x,
      y2: tB.y,
      apart: tA.tableId !== tB.tableId,
    });
  }

  return {
    width,
    height,
    stage: event.venue?.stage?.label ? event.venue.stage : null,
    heaters: [...(event.venue?.heaters ?? [])],
    doors: [...(event.venue?.doors ?? [])],
    tables: mapTables,
    separationArcs,
  };
}

/**
 * Group table cards into printable pages targeting 2 columns x 3 rows (6 cards/page).
 * When long wrapped guest names or oversized tables exceed a row budget, reduces cards
 * on that page (e.g. 4 or 2) so no card clips, overflows, or shrinks below 8pt.
 */
export function paginateTableCards(cards: PrintableTableCardData[]): PrintableTableCardData[][] {
  if (cards.length === 0) return [];
  const pages: PrintableTableCardData[][] = [];
  const MAX_PAGE_VISUAL_LINES = 50;
  const MAX_CARDS_PER_PAGE = 6;

  let i = 0;
  while (i < cards.length) {
    const pageCards: PrintableTableCardData[] = [];
    let pageHeightLines = 0;

    while (i < cards.length && pageCards.length < MAX_CARDS_PER_PAGE) {
      const leftCard = cards[i];
      const rightCard =
        i + 1 < cards.length && pageCards.length + 1 < MAX_CARDS_PER_PAGE ? cards[i + 1] : null;
      const leftLines = Math.max(5, leftCard.estimatedUnits);
      const rightLines = rightCard ? Math.max(5, rightCard.estimatedUnits) : 0;
      const pairLines = Math.max(leftLines, rightLines) + 1.5;

      if (pageCards.length > 0 && pageHeightLines + pairLines > MAX_PAGE_VISUAL_LINES) {
        break;
      }

      pageCards.push(leftCard);
      i += 1;
      if (rightCard) {
        pageCards.push(rightCard);
        i += 1;
      }
      pageHeightLines += pairLines;
    }

    pages.push(pageCards);
  }

  return pages;
}

function buildTableCards(
  event: WeddingEvent,
  plan: SeatingPlan,
  familyNames: Map<string, string>
): PrintableTableCardData[] {
  const guestById = new Map(event.guests.map((g) => [g.guestId, g]));
  const summaryByTable = new Map<string, TableSummary>(
    plan.tableSummaries.map((s) => [s.tableId, s])
  );

  // Fallback mapping if tableSummaries omits an assignment
  const fallbackGuestsByTable = new Map<string, string[]>();
  for (const a of plan.assignments) {
    const list = fallbackGuestsByTable.get(a.tableId) ?? [];
    list.push(a.guestId);
    fallbackGuestsByTable.set(a.tableId, list);
  }

  return [...event.tables].map((table) => {
    const summary = summaryByTable.get(table.tableId);
    const guestIds = summary?.guestIds ?? fallbackGuestsByTable.get(table.tableId) ?? [];
    const guests: PrintableTableGuestRow[] = [];

    for (const gid of guestIds) {
      const g = guestById.get(gid);
      if (!g) continue;
      guests.push({
        guestId: g.guestId,
        name: g.name,
        familyLabel: familyNames.get(g.familyId) ?? g.familyId ?? "",
        role: g.role,
        wheelchair: Boolean(g.wheelchair),
        isElder: g.role === "elder" || g.role === "grandparent",
        isChild: g.role === "child",
        seatUnits: g.seatUnits ?? 1,
      });
    }

    // Estimate rendered lines cleanly so wrapped 60-char names trigger safe page reduction
    const headerLines = 3.2;
    const guestLines = guests.reduce((sum, g) => {
      const markerChars = (g.wheelchair ? 3 : 0) + (g.isElder ? 6 : 0) + (g.isChild ? 6 : 0);
      const totalChars = g.name.length + (g.familyLabel ? g.familyLabel.length + 3 : 0) + markerChars + 4;
      const wraps = Math.max(1, Math.ceil(totalChars / 44));
      return sum + wraps;
    }, 0);

    const nz = normalizeZone(table.zone);
    return {
      tableId: table.tableId,
      displayLabel: formatPrintableTableTitle(table),
      zone: nz,
      zoneLabel: zoneDisplayLabel(nz),
      wheelchairAccessible: Boolean(table.wheelchairAccessible),
      seatsUsed: summary?.seatUnitsUsed ?? guests.reduce((s, x) => s + x.seatUnits, 0),
      capacity: table.capacity,
      guests,
      estimatedUnits: headerLines + Math.max(1, guestLines),
    };
  });
}

function buildChangesSection(
  diff: LateRsvpDiffPayload | null,
  familyNames: Map<string, string>
): PrintableChangesSectionData | null {
  if (!diff) return null;

  const moveRows: PrintableMoveRow[] = (diff.moved ?? []).map((m) => ({
    guestId: m.guestId,
    guestName: m.name,
    familyLabel: familyNames.get(m.familyId) ?? m.familyId ?? "",
    fromTable: m.fromTableId,
    toTable: m.toTableId,
    reason: formatPlainText(m.reason || "Minimized overall disruption.", familyNames),
  }));

  const addedCount = diff.summary?.addedCount ?? diff.added?.length ?? 0;
  const movedCount = diff.summary?.movedCount ?? moveRows.length;
  const removedCount = diff.summary?.removedCount ?? diff.removed?.length ?? 0;
  const unchangedCount = diff.summary?.unchangedCount ?? 0;

  const parts = [
    `${addedCount} added`,
    `${movedCount} moved`,
    `${unchangedCount} unchanged`,
  ];
  if (removedCount > 0) {
    parts.push(`${removedCount} cancelled`);
  }

  return {
    summaryLine: parts.join(" · "),
    addedCount,
    movedCount,
    removedCount,
    unchangedCount,
    moveRows,
  };
}

function buildDirectoryGroups(
  event: WeddingEvent,
  plan: SeatingPlan
): PrintableDirectoryGroup[] {
  const assignMap = new Map<string, GuestAssignment>(
    plan.assignments.map((a) => [a.guestId, a])
  );

  const entries: PrintableDirectoryEntry[] = [...event.guests].map((g) => {
    const assign = assignMap.get(g.guestId);
    const cancelled = g.rsvpStatus === "cancelled";
    return {
      guestId: g.guestId,
      name: g.name,
      tableLabel: assign?.tableId ? shortTableNumber(assign.tableId) : cancelled ? "Cancelled" : "Unassigned",
      cancelled,
    };
  });

  const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
  entries.sort((a, b) => collator.compare(a.name, b.name));

  const groups: PrintableDirectoryGroup[] = [];
  let currentGroup: PrintableDirectoryGroup | null = null;

  for (const entry of entries) {
    const trimmed = entry.name.trim();
    const firstChar = (Array.from(trimmed)[0] ?? "#").toLocaleUpperCase();
    const bucket = /\p{L}|\p{N}/u.test(firstChar) ? firstChar : "#";
    if (!currentGroup || currentGroup.letter !== bucket) {
      currentGroup = { letter: bucket, entries: [] };
      groups.push(currentGroup);
    }
    currentGroup.entries.push(entry);
  }

  return groups;
}

/**
 * Create a frozen, read-only export snapshot from the currently displayed plan.
 * Never mutates the input event, plan, or diff objects.
 */
export function createExportSnapshot(
  event: WeddingEvent,
  plan: SeatingPlan,
  diff: LateRsvpDiffPayload | null,
  familyNames: Map<string, string>,
  now: Date = new Date()
): ExportSnapshot {
  const cards = buildTableCards(event, plan, familyNames);
  return {
    event,
    plan,
    diff,
    cover: buildCoverSummary(event, plan, now),
    hallMap: buildHallMapData(event, plan),
    tablePages: paginateTableCards(cards),
    changes: buildChangesSection(diff, familyNames),
    directoryGroups: buildDirectoryGroups(event, plan),
  };
}
