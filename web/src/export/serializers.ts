import { formatPlainText } from "../familyNames";
import type { SeatingPlan, WeddingEvent } from "../types";
import { formatCsvCell } from "./sanitize";

export const CSV_HEADER_COLUMNS = [
  "guest_id",
  "name",
  "family",
  "role",
  "table",
  "zone",
  "seat_units",
  "wheelchair",
  "notes",
] as const;

function normalizeZoneText(zone?: string): string {
  if (!zone) return "";
  if (zone === "draught" || zone === "draughty") return "draughty";
  if (zone === "warm") return "warm";
  if (zone === "neutral") return "neutral";
  return zone;
}

/**
 * Serialize all guests and their current displayed seating assignments into
 * UTF-8 (with BOM) CSV using RFC 4180 escaping and formula-injection guards.
 */
export function buildCsvContent(
  event: WeddingEvent,
  plan: SeatingPlan,
  familyNames: Map<string, string>
): string {
  const tableById = new Map(event.tables.map((t) => [t.tableId, t]));
  const assignmentByGuest = new Map(plan.assignments.map((a) => [a.guestId, a]));

  const lines: string[] = [CSV_HEADER_COLUMNS.join(",")];

  for (const guest of event.guests) {
    const assign = assignmentByGuest.get(guest.guestId);
    const assignedTable = assign ? tableById.get(assign.tableId) : undefined;
    const rawFamily = familyNames.get(guest.familyId) ?? guest.familyId ?? "";
    const tableValue = assign?.tableId ?? "";
    const zoneValue = assignedTable ? normalizeZoneText(assignedTable.zone) : "";
    const seatUnitsValue = assign?.seatUnits ?? guest.seatUnits ?? "";
    const rawNotes = assign?.explanation
      ? formatPlainText(assign.explanation, familyNames)
      : guest.rsvpStatus === "cancelled"
        ? "Cancelled RSVP"
        : "";

    const row = [
      formatCsvCell(guest.guestId, true),
      formatCsvCell(guest.name, true),
      formatCsvCell(rawFamily, true),
      formatCsvCell(guest.role ?? "", true),
      formatCsvCell(tableValue, true),
      formatCsvCell(zoneValue, true),
      formatCsvCell(seatUnitsValue, false),
      formatCsvCell(Boolean(guest.wheelchair), false),
      formatCsvCell(rawNotes, true),
    ].join(",");

    lines.push(row);
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/**
 * Parse RFC 4180 CSV (including multi-line quoted cells and escaped quotes)
 * back into rows for round-trip verification.
 */
export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * Serialize the original API SeatingPlan object verbatim without mutating or
 * adding wrapper fields.
 */
export function serializePlanJson(plan: SeatingPlan): string {
  return JSON.stringify(plan, null, 2);
}

/**
 * Trigger a browser download from a string payload and revoke the Blob URL cleanly.
 */
export function triggerBlobDownload(
  content: string,
  mimeType: string,
  filename: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}
