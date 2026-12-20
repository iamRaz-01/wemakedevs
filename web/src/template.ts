import mockEventJson from "../mock/event.json";
import type { WeddingEvent, WeddingTable, Guest } from "./types";

const baseEvent = mockEventJson as WeddingEvent;

const TEMPLATE_TABLE_IDS = new Set(["T02", "T03", "T05", "T36"]);

const trimmedTables: WeddingTable[] = baseEvent.tables
  .filter((t) => TEMPLATE_TABLE_IDS.has(t.tableId))
  .map((t, idx) => ({
    ...t,
    label: `Table ${idx + 1}`,
  }));

const trimmedGuestsRaw: Guest[] = baseEvent.guests.slice(0, 20);
const trimmedGuestIds = new Set(trimmedGuestsRaw.map((g) => g.guestId));

const trimmedGuests: Guest[] = trimmedGuestsRaw.map((g) => ({
  ...g,
  pinnedTableId: null,
  avoidGuestIds: (g.avoidGuestIds ?? []).filter((id) => trimmedGuestIds.has(id)),
}));

export const SAMPLE_CUSTOM_TEMPLATE = {
  name: "Sample Winter Reception (20 Guests · 4 Tables)",
  date: baseEvent.date,
  tables: trimmedTables,
  guests: trimmedGuests,
  constraints: {
    separate_pairs: [["G011", "G015"]],
    keep_together: ["FAM-001", "FAM-002", "FAM-003", "FAM-004"],
  },
};

export const SAMPLE_CUSTOM_TEMPLATE_JSON = JSON.stringify(
  SAMPLE_CUSTOM_TEMPLATE,
  null,
  2
);
