import React from "react";
import { MonochromeWheelchairIcon } from "./MonochromeWheelchairIcon";
import { PrintableGuestDirectory } from "./PrintableGuestDirectory";
import { PrintableHallMap } from "./PrintableHallMap";
import { PrintableTableCard } from "./PrintableTableCard";
import { sanitizeCssStringLiteral } from "./sanitize";
import type { ExportSnapshot } from "./types";
import "./print.css";

interface PrintableSeatingPlanProps {
  snapshot: ExportSnapshot;
}

export const PrintableSeatingPlan: React.FC<PrintableSeatingPlanProps> = ({ snapshot }) => {
  const { cover, hallMap, tablePages, changes, directoryGroups } = snapshot;
  const escapedFooterName = sanitizeCssStringLiteral(`Bandhan - ${cover.eventName}`);

  // Inline @page margin boxes so each A4 page displays event footer left and Page X of Y right
  const dynamicPageCss = `
    @page {
      size: A4 portrait;
      margin: 15mm 15mm 18mm 15mm;
      @bottom-left {
        content: "${escapedFooterName}";
        font-family: "DM Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Nirmala UI", Arial, sans-serif;
        font-size: 8.5pt;
        color: #000000;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: "DM Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Nirmala UI", Arial, sans-serif;
        font-size: 8.5pt;
        color: #000000;
      }
    }
  `;

  return (
    <div className="bp-doc" lang="en">
      <style>{dynamicPageCss}</style>

      {/* A. Cover Page */}
      <section className="bp-cover" aria-label="Seating plan cover page">
        <p className="bp-cover-kicker">Bandhan · Wedding Seating Plan</p>
        <h1 className="bp-title">{cover.eventName}</h1>
        <p className="bp-cover-meta">
          {cover.eventDate ? `${cover.eventDate} · ` : ""}
          {cover.venueSummary}
        </p>

        <hr className="bp-rule" />

        <p className="bp-cover-summary">{cover.summarySentence}</p>

        <div className="bp-stat-grid" aria-label="Plan metrics summary">
          <div className="bp-stat-item">
            <span className="bp-stat-label">Guests seated</span>
            <span className="bp-stat-value">
              {cover.guestsSeated} / {cover.activeGuests} ({cover.seatUnitsUsed}/{cover.totalCapacity} seats)
            </span>
          </div>

          <div className="bp-stat-item">
            <span className="bp-stat-label">Tables used</span>
            <span className="bp-stat-value">
              {cover.tablesUsed} / {cover.totalTables}
            </span>
          </div>

          <div className="bp-stat-item">
            <span className="bp-stat-label">Wheelchair guests</span>
            <span className="bp-stat-value">
              {cover.wheelchairGuestsTotal > 0
                ? `${cover.wheelchairGuestsSeated} / ${cover.wheelchairGuestsTotal} accessible`
                : "0"}
            </span>
          </div>

          <div className="bp-stat-item">
            <span className="bp-stat-label">Elders</span>
            <span className="bp-stat-value">{cover.eldersCount}</span>
          </div>

          <div className="bp-stat-item">
            <span className="bp-stat-label">
              {cover.unclesStatus ? "Uncles / separated pairs" : "Separated pairs kept apart"}
            </span>
            <span className="bp-stat-value">
              {cover.unclesStatus
                ? cover.unclesStatus
                : cover.separatedPairsTotal > 0
                  ? `${cover.separatedPairsApart} / ${cover.separatedPairsTotal} apart`
                  : "None specified"}
            </span>
          </div>

          <div className="bp-stat-item">
            <span className="bp-stat-label">Generated on</span>
            <span className="bp-stat-value">{cover.generatedAtText}</span>
          </div>
        </div>

        <div className="bp-how-to-read">
          <h2 className="bp-sub-heading">How to read this document</h2>
          <ul className="bp-legend-list">
            <li>
              <strong>W</strong> = Warm zone, near heaters
            </li>
            <li>
              <strong>N</strong> = Neutral zone
            </li>
            <li>
              <strong>D</strong> = Draughty zone, near doors
            </li>
            <li>
              <MonochromeWheelchairIcon sizePt={9} /> = Accessible table / wheelchair space (2 seats)
            </li>
          </ul>
        </div>
      </section>

      {/* B. Monochrome Hall Map */}
      <PrintableHallMap mapData={hallMap} />

      {/* C. Table Sheets */}
      {tablePages.map((pageCards, pageIdx) => (
        <section
          key={`table-page-${pageIdx}`}
          className="bp-page-break"
          aria-label={`Table sheets page ${pageIdx + 1}`}
        >
          {pageIdx === 0 && (
            <h2 className="bp-section-heading">
              Table Sheets ({snapshot.event.tables.length} Tables)
            </h2>
          )}
          <div className="bp-table-grid">
            {pageCards.map((card) => (
              <PrintableTableCard key={card.tableId} card={card} />
            ))}
          </div>
        </section>
      ))}

      {/* D. Changes Since Previous Plan (conditional on active diff) */}
      {changes && (
        <section className="bp-page-break" aria-label="Changes since previous plan">
          <h2 className="bp-section-heading">Guests to move</h2>
          <p className="bp-cover-meta">
            Changes since previous plan: {changes.summaryLine}
          </p>

          <table className="bp-changes-table">
            <thead>
              <tr>
                <th style={{ width: "8mm" }}>Done</th>
                <th style={{ width: "26%" }}>Guest</th>
                <th style={{ width: "13%" }}>From table</th>
                <th style={{ width: "13%" }}>To table</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {changes.moveRows.length === 0 ? (
                <tr>
                  <td>—</td>
                  <td>0 existing guests moved</td>
                  <td>—</td>
                  <td>—</td>
                  <td>All previously seated guests kept their tables ({changes.summaryLine}).</td>
                </tr>
              ) : (
                changes.moveRows.map((row) => (
                  <tr key={row.guestId}>
                    <td>
                      <span className="bp-checkbox-square" aria-hidden="true" />
                    </td>
                    <td>
                      <strong>{row.guestName}</strong>
                      {row.familyLabel ? ` (${row.familyLabel})` : ""}
                    </td>
                    <td>{row.fromTable}</td>
                    <td>{row.toTable}</td>
                    <td>{row.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* E. Guest Directory */}
      <PrintableGuestDirectory
        groups={directoryGroups}
        totalGuests={snapshot.event.guests.length}
      />
    </div>
  );
};
