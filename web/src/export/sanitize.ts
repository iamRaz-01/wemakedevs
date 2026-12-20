import type { WeddingEvent } from "../types";

const FORMULA_PREFIX_RE = /^[\u0000-\u0020]*[=+\-@\t\r]/;

/**
 * Normalize an identifier or label segment for safe browser download filenames.
 */
export function sanitizeFilenameSegment(raw: string, fallback = "event"): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned || fallback;
}

/**
 * Normalize arbitrary text for document titles / single-line print headers.
 */
export function sanitizeTitleSegment(raw: string, fallback = "Seating Event"): string {
  const cleaned = raw.replace(/[\r\n\t\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}

/**
 * Escape a string for safe inclusion inside a CSS @page content "..." literal.
 */
export function sanitizeCssStringLiteral(raw: string): string {
  return sanitizeTitleSegment(raw, "Event")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

/**
 * Format an ISO timestamp or YYYY-MM-DD string as yyyy-mm-dd in UTC/local safe order.
 */
export function formatDateStamp(input?: string, now: Date = new Date()): string {
  if (input) {
    const direct = input.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (direct) return direct[1];
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatGenerationTimestamp(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 16).replace("T", " ");
  }
}

export function buildCsvFilename(event: WeddingEvent, now: Date = new Date()): string {
  const safeId = sanitizeFilenameSegment(event.eventId || "event", "event");
  const dateStamp = formatDateStamp(undefined, now);
  return `bandhan-${safeId}-${dateStamp}.csv`;
}

export function buildJsonFilename(event: WeddingEvent): string {
  const safeId = sanitizeFilenameSegment(event.eventId || "event", "event");
  return `bandhan-${safeId}-plan.json`;
}

export function buildPdfDocumentTitle(event: WeddingEvent, now: Date = new Date()): string {
  const eventName = sanitizeTitleSegment(event.name || event.eventId || "Reception");
  const dateStamp = formatDateStamp(undefined, now);
  return `Bandhan - ${eventName} - seating plan - ${dateStamp}`;
}

/**
 * Neutralize spreadsheet formula injection payloads (`=`, `+`, `-`, `@`, tab, CR)
 * on untrusted text values, then apply RFC 4180 CSV quoting.
 */
export function neutralizeSpreadsheetFormula(value: string): string {
  if (!value) return "";
  if (FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function formatCsvCell(rawValue: string | number | boolean | null | undefined, isUntrustedText = true): string {
  if (rawValue === null || rawValue === undefined) return "";
  const str = String(rawValue);
  const safe = isUntrustedText ? neutralizeSpreadsheetFormula(str) : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
