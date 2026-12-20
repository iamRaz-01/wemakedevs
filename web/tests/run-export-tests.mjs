import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const esbuild = require(path.join(webDir, "node_modules", "esbuild"));

// Bundle pure TypeScript export utilities with Vite's existing esbuild (zero extra deps)
const outDir = path.join(__dirname, ".tmp-bundle");
fs.mkdirSync(outDir, { recursive: true });
await esbuild.build({
  entryPoints: [
    path.join(webDir, "src", "export", "sanitize.ts"),
    path.join(webDir, "src", "export", "serializers.ts"),
    path.join(webDir, "src", "export", "printModel.ts"),
    path.join(webDir, "src", "familyNames.ts"),
  ],
  outdir: outDir,
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2020",
  outExtension: { ".js": ".mjs" },
});

const sanitize = await import(pathToFileURL(path.join(outDir, "export", "sanitize.mjs")).href);
const serializers = await import(pathToFileURL(path.join(outDir, "export", "serializers.mjs")).href);
const printModel = await import(pathToFileURL(path.join(outDir, "export", "printModel.mjs")).href);
const familyMod = await import(pathToFileURL(path.join(outDir, "familyNames.mjs")).href);

test.after(() => {
  fs.rmSync(outDir, { recursive: true, force: true });
});

const mockEvent = JSON.parse(fs.readFileSync(path.join(webDir, "mock", "event.json"), "utf8"));
const mockPlan = JSON.parse(fs.readFileSync(path.join(webDir, "mock", "solved-plan.json"), "utf8"));
const mockLateResp = JSON.parse(fs.readFileSync(path.join(webDir, "mock", "late-rsvp-diff.json"), "utf8"));
const mockDiff = mockLateResp.diff;

test("1. Default 400-guest, 45-table event CSV/JSON export, immutability & snapshot", () => {
  const beforeEventJson = JSON.stringify(mockEvent);
  const beforePlanJson = JSON.stringify(mockPlan);
  const famMap = familyMod.buildFamilyNameMap(mockEvent.guests);

  const csv = serializers.buildCsvContent(mockEvent, mockPlan, famMap);
  assert.ok(csv.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM");
  const rows = serializers.parseCsvRows(csv).filter((r) => !(r.length === 1 && r[0] === ""));
  assert.deepEqual(rows[0], [...serializers.CSV_HEADER_COLUMNS]);
  assert.equal(rows.length - 1, mockEvent.guests.length, "CSV row count must equal 400 guests");

  const assignMap = new Map(mockPlan.assignments.map((a) => [a.guestId, a.tableId]));
  for (let i = 1; i < rows.length; i++) {
    const [gid, , , , table] = rows[i];
    assert.equal(table, assignMap.get(gid), `CSV assignment mismatch for ${gid}`);
  }

  const rawJson = serializers.serializePlanJson(mockPlan);
  assert.deepEqual(JSON.parse(rawJson), mockPlan, "JSON export must deep-equal original API plan");
  assert.equal(sanitize.buildJsonFilename(mockEvent), "bandhan-shaadi-2026-winter-plan.json");

  const fixedNow = new Date("2026-12-20T15:30:00Z");
  assert.equal(sanitize.buildCsvFilename(mockEvent, fixedNow), "bandhan-shaadi-2026-winter-2026-12-20.csv");
  assert.equal(
    sanitize.buildPdfDocumentTitle(mockEvent, fixedNow),
    "Bandhan - Aarav & Meera Winter Reception - seating plan - 2026-12-20"
  );

  const snapshot = printModel.createExportSnapshot(mockEvent, mockPlan, null, famMap, fixedNow);
  assert.equal(snapshot.cover.guestsSeated, 400);
  assert.equal(snapshot.cover.totalTables, 45);
  assert.equal(snapshot.cover.wheelchairGuestsSeated, 12);
  assert.ok(snapshot.cover.unclesStatus?.includes("Kept apart"));
  assert.equal(snapshot.changes, null);
  assert.equal(snapshot.tablePages.flat().length, 45);
  assert.ok(snapshot.tablePages.every((p) => p.length <= 6));
  const dirCount = snapshot.directoryGroups.reduce((s, g) => s + g.entries.length, 0);
  assert.equal(dirCount, 400);

  assert.equal(JSON.stringify(mockEvent), beforeEventJson, "Source event must not be mutated");
  assert.equal(JSON.stringify(mockPlan), beforePlanJson, "Source plan must not be mutated");
});

test("2. Check absence of docs/testdata optional fixtures cleanly", () => {
  const testdataDir = path.resolve(webDir, "..", "docs", "testdata");
  assert.equal(fs.existsSync(testdataDir), false);
});

test("4. One-guest, one-table minimal event", () => {
  const tinyEvent = {
    eventId: "custom-tiny01",
    name: "Tiny Reception",
    date: "2026-12-21",
    latestPlanId: "plan-001",
    venue: { width: 1200, height: 800, stage: { label: "Stage", x: 450, y: 24, width: 300, height: 70 }, heaters: [], doors: [] },
    tables: [{ tableId: "T01", label: "Table 1", capacity: 4, x: 300, y: 300, zone: "neutral", warmthScore: 5, draughtRisk: false, wheelchairAccessible: false, maxWheelchairs: 0 }],
    guests: [{ guestId: "G1", name: "Solo Guest", familyId: "FAM-1", side: "mutual", role: "adult", rsvpStatus: "confirmed", wheelchair: false, noDraught: false, warmthPreference: 1, seatUnits: 1, avoidGuestIds: [], pinnedTableId: null, tags: [] }],
  };
  const tinyPlan = {
    planId: "plan-001",
    eventId: "custom-tiny01",
    createdAt: "2026-12-20T00:00:00Z",
    solverStatus: "OPTIMAL",
    solveTimeMs: 1,
    metrics: { totalGuests: 1, totalSeatUnitsUsed: 1, totalCapacity: 4, hardViolations: 0, familiesSplit: 0, warmRequestsTotal: 0, warmRequestsSatisfied: 0, noDraughtProtected: 0, wheelchairsSeated: 0 },
    tableSummaries: [{ tableId: "T01", guestIds: ["G1"], seatUnitsUsed: 1, capacity: 4, wheelchairCount: 0, zone: "neutral", warmthScore: 5 }],
    assignments: [{ guestId: "G1", tableId: "T01", seatUnits: 1, pinned: false, satisfaction: "high", explanation: "Seated at Table 1." }],
  };
  const famMap = familyMod.buildFamilyNameMap(tinyEvent.guests);
  const csv = serializers.buildCsvContent(tinyEvent, tinyPlan, famMap);
  const rows = serializers.parseCsvRows(csv).filter((r) => !(r.length === 1 && r[0] === ""));
  assert.equal(rows.length, 2);
  const snap = printModel.createExportSnapshot(tinyEvent, tinyPlan, null, famMap);
  assert.equal(snap.tablePages.length, 1);
  assert.equal(snap.tablePages[0].length, 1);
  assert.equal(snap.directoryGroups[0].entries[0].tableLabel, "T01");
});

test("5. 60-character guest names wrap and reduce table cards per page when tall", () => {
  const longName = "Srikrishnamurthy VenkatanarasimharajuvaripetaSubramanian-60ch".slice(0, 60);
  assert.equal(longName.length, 60);
  const tables = Array.from({ length: 6 }, (_, i) => ({
    tableId: `T0${i + 1}`,
    label: `Table ${i + 1}`,
    capacity: 10,
    x: 200 + (i % 3) * 200,
    y: 250 + Math.floor(i / 3) * 200,
    zone: "warm",
    warmthScore: 9,
    draughtRisk: false,
    wheelchairAccessible: true,
    maxWheelchairs: 2,
  }));
  const guests = [];
  const assignments = [];
  const tableSummaries = [];
  let gIdx = 1;
  for (const t of tables) {
    const gids = [];
    for (let k = 0; k < 10; k++) {
      const gid = `LG${gIdx++}`;
      guests.push({
        guestId: gid,
        name: `${longName.slice(0, 56)}-${String(k).padStart(2, "0")}`,
        familyId: `FAM-${t.tableId}`,
        side: "bride",
        role: k === 0 ? "elder" : "adult",
        rsvpStatus: "confirmed",
        wheelchair: false,
        noDraught: true,
        warmthPreference: 2,
        seatUnits: 1,
        avoidGuestIds: [],
        pinnedTableId: null,
        tags: [],
      });
      assignments.push({ guestId: gid, tableId: t.tableId, seatUnits: 1, pinned: false, satisfaction: "high", explanation: "Assigned." });
      gids.push(gid);
    }
    tableSummaries.push({ tableId: t.tableId, guestIds: gids, seatUnitsUsed: 10, capacity: 10, wheelchairCount: 0, zone: "warm", warmthScore: 9 });
  }
  const ev = { eventId: "custom-long", name: "Long Names", date: "2026-12-20", latestPlanId: "plan-001", venue: { width: 1200, height: 800, stage: { label: "Mandap", x: 450, y: 24, width: 300, height: 70 }, heaters: [], doors: [] }, tables, guests };
  const pl = { planId: "plan-001", eventId: "custom-long", createdAt: "2026-12-20T00:00:00Z", solverStatus: "OPTIMAL", solveTimeMs: 5, metrics: { totalGuests: 60, totalSeatUnitsUsed: 60, totalCapacity: 60, hardViolations: 0, familiesSplit: 0, warmRequestsTotal: 60, warmRequestsSatisfied: 60, noDraughtProtected: 60, wheelchairsSeated: 0 }, tableSummaries, assignments };
  const snap = printModel.createExportSnapshot(ev, pl, null, familyMod.buildFamilyNameMap(guests));
  assert.ok(snap.tablePages.length > 1, "60-char dense tables must dynamically use fewer than 6 cards on a page");
  assert.equal(snap.tablePages.flat().length, 6);
});

test("6 & 7. Unicode names (Tamil, Hindi, accented Latin) + commas, quotes, line breaks", () => {
  const specialGuests = [
    { guestId: "U1", name: "அருண் சுப்ரமணியன்", familyId: "FAM-TN", side: "bride", role: "elder", rsvpStatus: "confirmed", wheelchair: true, noDraught: true, warmthPreference: 2, seatUnits: 2, avoidGuestIds: [], pinnedTableId: null, tags: [] },
    { guestId: "U2", name: "राजेश कुमार शर्मा", familyId: "FAM-HI", side: "groom", role: "adult", rsvpStatus: "confirmed", wheelchair: false, noDraught: false, warmthPreference: 1, seatUnits: 1, avoidGuestIds: [], pinnedTableId: null, tags: [] },
    { guestId: "U3", name: "Élodie François-Müller", familyId: "FAM-EU", side: "mutual", role: "adult", rsvpStatus: "confirmed", wheelchair: false, noDraught: false, warmthPreference: 1, seatUnits: 1, avoidGuestIds: [], pinnedTableId: null, tags: [] },
    { guestId: "U4", name: 'Ravi "Chief" Nair, Jr.\nVIP Table', familyId: "FAM-SP", side: "bride", role: "vip", rsvpStatus: "confirmed", wheelchair: false, noDraught: false, warmthPreference: 1, seatUnits: 1, avoidGuestIds: [], pinnedTableId: null, tags: [] },
  ];
  const ev = {
    eventId: "custom-unicode",
    name: "Bandhan / தமிழ் & हिंदी Celebration",
    date: "",
    latestPlanId: "plan-001",
    venue: { width: 1200, height: 800, stage: { label: "", x: 0, y: 0, width: 0, height: 0 }, heaters: [], doors: [] },
    tables: [{ tableId: "T02", label: "Table 2", capacity: 8, x: 250, y: 250, zone: "warm", warmthScore: 9, draughtRisk: false, wheelchairAccessible: true, maxWheelchairs: 2 }],
    guests: specialGuests,
  };
  const pl = {
    planId: "plan-001",
    eventId: "custom-unicode",
    createdAt: "2026-12-20T00:00:00Z",
    solverStatus: "OPTIMAL",
    solveTimeMs: 2,
    metrics: { totalGuests: 4, totalSeatUnitsUsed: 5, totalCapacity: 8, hardViolations: 0, familiesSplit: 0, warmRequestsTotal: 1, warmRequestsSatisfied: 1, noDraughtProtected: 1, wheelchairsSeated: 1 },
    tableSummaries: [{ tableId: "T02", guestIds: ["U1", "U2", "U3", "U4"], seatUnitsUsed: 5, capacity: 8, wheelchairCount: 1, zone: "warm", warmthScore: 9 }],
    assignments: specialGuests.map((g) => ({
      guestId: g.guestId,
      tableId: "T02",
      seatUnits: g.seatUnits,
      pinned: false,
      satisfaction: "high",
      explanation: `Seated "${g.name}", safely`,
    })),
  };

  const famMap = familyMod.buildFamilyNameMap(specialGuests);
  const csv = serializers.buildCsvContent(ev, pl, famMap);
  const parsed = serializers.parseCsvRows(csv).filter((r) => !(r.length === 1 && r[0] === ""));
  assert.equal(parsed.length, 5);
  assert.equal(parsed[1][1], "அருண் சுப்ரமணியன்");
  assert.equal(parsed[2][1], "राजेश कुमार शर्मा");
  assert.equal(parsed[3][1], "Élodie François-Müller");
  assert.equal(parsed[4][1], 'Ravi "Chief" Nair, Jr.\nVIP Table');

  // Step 8 missing optional metadata test: empty stage/heaters/doors/date must not crash
  const snap = printModel.createExportSnapshot(ev, pl, null, famMap);
  assert.equal(snap.hallMap.stage, null);
  assert.equal(snap.hallMap.heaters.length, 0);
  assert.equal(snap.hallMap.doors.length, 0);
  assert.equal(snap.cover.eventDate, "");
  assert.ok(snap.directoryGroups.some((grp) => grp.letter === "அ"));
  assert.ok(snap.directoryGroups.some((grp) => grp.letter === "र"));
});

test("9 & 10. Late-RSVP diff present vs absent", () => {
  const famMap = familyMod.buildFamilyNameMap(mockEvent.guests);
  const withDiff = printModel.createExportSnapshot(mockEvent, mockPlan, mockDiff, famMap);
  assert.ok(withDiff.changes !== null);
  assert.equal(withDiff.changes.addedCount, mockDiff.summary.addedCount);
  assert.equal(withDiff.changes.movedCount, mockDiff.summary.movedCount);

  const synthMoveDiff = {
    previousPlanId: "plan-001",
    newPlanId: "plan-002",
    summary: { addedCount: 1, removedCount: 0, movedCount: 1, unchangedCount: 399, tablesImpacted: ["T02", "T05"] },
    added: [{ guestId: "G401", name: "Late Guest", familyId: "FAM-001", toTableId: "T02", reason: "Added to FAM-001." }],
    removed: [],
    moved: [{ guestId: "G009", name: "Moved Guest", familyId: "FAM-002", fromTableId: "T02", toTableId: "T05", reason: "Freed 1 seat-units for FAM-001." }],
  };
  const withMove = printModel.createExportSnapshot(mockEvent, mockPlan, synthMoveDiff, famMap);
  assert.equal(withMove.changes.moveRows.length, 1);
  assert.equal(withMove.changes.moveRows[0].fromTable, "T02");
  assert.equal(withMove.changes.moveRows[0].toTable, "T05");
  assert.ok(!withMove.changes.moveRows[0].reason.includes("seat-units"));
});

test("14. CSV formula-injection protection and filename sanitization", () => {
  const payloads = [
    "=CMD|'/C calc'!A0",
    "+SUM(A1:A2)",
    "-2+3+cmd|' /C calc'!A0",
    "@SUM(1+1)*cmd|' /C calc'!A0",
    "\t=1+1",
    "  =1+1",
  ];
  const guests = payloads.map((p, i) => ({
    guestId: `=BAD${i}`,
    name: p,
    familyId: "+EVIL",
    side: "mutual",
    role: "adult",
    rsvpStatus: "confirmed",
    wheelchair: false,
    noDraught: false,
    warmthPreference: 1,
    seatUnits: 1,
    avoidGuestIds: [],
    pinnedTableId: null,
    tags: [],
  }));
  const ev = {
    eventId: "../weird:id*?",
    name: "Line1\nLine2",
    date: "2026-12-20",
    latestPlanId: "plan-001",
    venue: { width: 1200, height: 800, stage: { label: "S", x: 0, y: 0, width: 100, height: 50 }, heaters: [], doors: [] },
    tables: [{ tableId: "T01", label: "T1", capacity: 10, x: 200, y: 200, zone: "neutral", warmthScore: 5, draughtRisk: false, wheelchairAccessible: false, maxWheelchairs: 0 }],
    guests,
  };
  const pl = {
    planId: "plan-001",
    eventId: ev.eventId,
    createdAt: "2026-12-20T00:00:00Z",
    solverStatus: "OPTIMAL",
    solveTimeMs: 1,
    metrics: { totalGuests: 6, totalSeatUnitsUsed: 6, totalCapacity: 10, hardViolations: 0, familiesSplit: 0, warmRequestsTotal: 0, warmRequestsSatisfied: 0, noDraughtProtected: 0, wheelchairsSeated: 0 },
    tableSummaries: [{ tableId: "T01", guestIds: guests.map((g) => g.guestId), seatUnitsUsed: 6, capacity: 10, wheelchairCount: 0, zone: "neutral", warmthScore: 5 }],
    assignments: guests.map((g) => ({ guestId: g.guestId, tableId: "T01", seatUnits: 1, pinned: false, satisfaction: "high", explanation: "=2+2" })),
  };

  const csv = serializers.buildCsvContent(ev, pl, new Map());
  const rows = serializers.parseCsvRows(csv).filter((r) => !(r.length === 1 && r[0] === ""));
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i][0].startsWith("'="), `guest_id should be neutralized: ${rows[i][0]}`);
    assert.ok(rows[i][1].startsWith("'"), `name should be neutralized: ${rows[i][1]}`);
    assert.ok(rows[i][2].startsWith("'+"), `family should be neutralized: ${rows[i][2]}`);
    assert.ok(rows[i][8].startsWith("'="), `notes should be neutralized: ${rows[i][8]}`);
  }
  assert.ok(!sanitize.buildCsvFilename(ev).includes(".."));
  assert.ok(!sanitize.buildJsonFilename(ev).includes("/"));
  assert.ok(!sanitize.buildPdfDocumentTitle(ev).includes("\n"));
});
