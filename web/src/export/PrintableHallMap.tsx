import React from "react";
import type { PrintableHallMapData } from "./types";

interface PrintableHallMapProps {
  mapData: PrintableHallMapData;
}

export const PrintableHallMap: React.FC<PrintableHallMapProps> = ({ mapData }) => {
  const tableRadius = mapData.tables.length <= 16 ? 50 : 45;
  // Scale viewBox stroke width so table circles print at ~2pt across A4 (approx 510pt width)
  const scaleFactor = 510 / Math.max(600, mapData.width);
  const circleStrokeUnits = Number((2 / scaleFactor).toFixed(2));

  return (
    <section className="bp-page-break bp-map-page" aria-label="Printable monochrome hall map">
      <div>
        <h2 className="bp-section-heading">Hall Floor Map</h2>
        <p className="bp-cover-meta">
          {mapData.tables.length} tables laid out by zone coordinates. Circles show table number, zone letter, and seats used.
        </p>
      </div>

      <div className="bp-map-frame">
        <svg
          viewBox={`0 0 ${mapData.width} ${mapData.height}`}
          role="img"
          aria-label={`Monochrome floor plan of ${mapData.tables.length} tables`}
          className="bp-map-svg"
        >
          <defs>
            {/* Vector diagonal hatch pattern for warm tables (prints without CSS background graphics) */}
            <pattern
              id="bpWarmHatch"
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="12" height="12" fill="#FFFFFF" />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#000000" strokeWidth="1.6" />
            </pattern>

            {/* Vector dot pattern for draughty tables */}
            <pattern id="bpDraughtDots" width="10" height="10" patternUnits="userSpaceOnUse">
              <rect width="10" height="10" fill="#FFFFFF" />
              <circle cx="3" cy="3" r="1.4" fill="#000000" />
              <circle cx="8" cy="8" r="1.4" fill="#000000" />
            </pattern>
          </defs>

          <rect x="0" y="0" width={mapData.width} height={mapData.height} fill="#FFFFFF" />

          {/* Venue stage when present */}
          {mapData.stage && (
            <g>
              <rect
                x={mapData.stage.x}
                y={mapData.stage.y}
                width={mapData.stage.width}
                height={mapData.stage.height}
                rx="14"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="2.5"
              />
              <text
                x={mapData.stage.x + mapData.stage.width / 2}
                y={mapData.stage.y + mapData.stage.height / 2 + 6}
                textAnchor="middle"
                fill="#000000"
                fontSize="20"
                fontWeight="700"
              >
                {mapData.stage.label}
              </text>
            </g>
          )}

          {/* Venue heaters when location coordinates exist */}
          {mapData.heaters.map((h) => (
            <g key={h.id}>
              <rect
                x={h.x - 94}
                y={h.y - 118}
                width="188"
                height="28"
                rx="6"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.8"
                strokeDasharray="4 3"
              />
              <text
                x={h.x}
                y={h.y - 99}
                textAnchor="middle"
                fill="#000000"
                fontSize="13.5"
                fontWeight="700"
              >
                Heater · {h.label.replace("Patio Heater ", "")}
              </text>
            </g>
          ))}

          {/* Venue doors when location coordinates exist */}
          {mapData.doors.map((d, idx) => {
            const doorX = Number.isFinite(d.x) ? d.x : idx === 0 ? 150 : mapData.width - 150;
            const doorY = Number.isFinite(d.y) ? d.y : mapData.height - 44;
            return (
              <g key={d.id}>
                <rect
                  x={Math.max(16, Math.min(mapData.width - 266, doorX - 125))}
                  y={Math.min(mapData.height - 38, doorY - 14)}
                  width="250"
                  height="30"
                  rx="6"
                  fill="#FFFFFF"
                  stroke="#000000"
                  strokeWidth="1.8"
                />
                <text
                  x={Math.max(141, Math.min(mapData.width - 141, doorX))}
                  y={Math.min(mapData.height - 18, doorY + 6)}
                  textAnchor="middle"
                  fill="#000000"
                  fontSize="13"
                  fontWeight="700"
                >
                  Door · {d.label}
                </text>
              </g>
            );
          })}

          {/* Tables */}
          {mapData.tables.map((t) => {
            const fillPattern =
              t.zone === "warm"
                ? "url(#bpWarmHatch)"
                : t.zone === "draughty"
                  ? "url(#bpDraughtDots)"
                  : "#FFFFFF";
            return (
              <g key={t.tableId} transform={`translate(${t.x}, ${t.y})`}>
                <circle
                  r={tableRadius}
                  fill={fillPattern}
                  stroke="#000000"
                  strokeWidth={circleStrokeUnits}
                />
                {/* Crisp white inner halo so bold text stays clear over hatch/dot fills */}
                <rect x="-32" y="-26" width="64" height="50" rx="8" fill="#FFFFFF" stroke="#000000" strokeWidth="1" />
                <text y="-7" textAnchor="middle" fill="#000000" fontSize="18" fontWeight="700">
                  {t.shortNumber}
                </text>
                <text y="11" textAnchor="middle" fill="#000000" fontSize="13.5" fontWeight="700">
                  {t.zoneCode} · {t.seatsUsed}/{t.capacity}
                </text>

                {t.wheelchairAccessible && (
                  <g transform={`translate(${tableRadius - 8}, ${-tableRadius + 8})`}>
                    <circle r="13" fill="#FFFFFF" stroke="#000000" strokeWidth="2.2" />
                    <g transform="translate(-8, -8) scale(0.67)" stroke="#000000" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="4.5" r="1.8" fill="#000000" stroke="none" />
                      <path d="M11 8v6.5h6l2 4.5" />
                      <path d="M11 11h4.5" />
                      <path d="M15.5 16.5a5 5 0 1 1-6.5-4.7" />
                    </g>
                  </g>
                )}
              </g>
            );
          })}

          {/* Applicable separated guest pairs */}
          {mapData.separationArcs
            .filter((arc) => arc.apart)
            .slice(0, 6)
            .map((arc, idx) => {
              const sameRow = Math.abs(arc.y1 - arc.y2) < 60;
              const midX = (arc.x1 + arc.x2) / 2;
              const offset = sameRow ? 84 + idx * 14 : -18 - idx * 14;
              const ctrlY = (arc.y1 + arc.y2) / 2 + offset;
              const labelY = (arc.y1 + arc.y2) / 2 + (sameRow ? 42 + idx * 10 : -12);
              const badgeW = Math.min(230, Math.max(118, arc.label.length * 7.2));
              return (
                <g key={arc.id}>
                  <path
                    d={`M ${arc.x1} ${arc.y1} Q ${midX} ${ctrlY} ${arc.x2} ${arc.y2}`}
                    fill="none"
                    stroke="#000000"
                    strokeWidth="3.2"
                    strokeDasharray="8 6"
                  />
                  <g transform={`translate(${midX}, ${labelY})`}>
                    <rect
                      x={-badgeW / 2}
                      y="-13"
                      width={badgeW}
                      height="24"
                      rx="10"
                      fill="#FFFFFF"
                      stroke="#000000"
                      strokeWidth="1.8"
                    />
                    <text y="4" textAnchor="middle" fill="#000000" fontSize="12.5" fontWeight="700">
                      {arc.label}
                    </text>
                  </g>
                </g>
              );
            })}
        </svg>
      </div>

      {/* Monochrome Legend */}
      <div className="bp-map-legend" aria-label="Hall map legend">
        <span className="bp-legend-swatch">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <pattern id="lgWarm" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="#FFFFFF" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#000000" strokeWidth="1.3" />
              </pattern>
            </defs>
            <circle cx="10" cy="10" r="8" fill="url(#lgWarm)" stroke="#000000" strokeWidth="1.8" />
          </svg>
          <strong>W</strong> = Warm (hatched, near heaters)
        </span>

        <span className="bp-legend-swatch">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="#FFFFFF" stroke="#000000" strokeWidth="1.8" />
          </svg>
          <strong>N</strong> = Neutral
        </span>

        <span className="bp-legend-swatch">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <pattern id="lgDot" width="5" height="5" patternUnits="userSpaceOnUse">
                <rect width="5" height="5" fill="#FFFFFF" />
                <circle cx="2" cy="2" r="1" fill="#000000" />
              </pattern>
            </defs>
            <circle cx="10" cy="10" r="8" fill="url(#lgDot)" stroke="#000000" strokeWidth="1.8" />
          </svg>
          <strong>D</strong> = Draughty (dotted, near doors)
        </span>

        <span className="bp-legend-swatch">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#000000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="4.5" r="1.8" fill="#000000" stroke="none" />
            <path d="M11 8v6.5h6l2 4.5" />
            <path d="M11 11h4.5" />
            <path d="M15.5 16.5a5 5 0 1 1-6.5-4.7" />
          </svg>
          = Wheelchair accessible table
        </span>

        {mapData.separationArcs.some((a) => a.apart) && (
          <span className="bp-legend-swatch">
            <strong>- - -</strong> = Separated pair kept apart
          </span>
        )}
      </div>
    </section>
  );
};
