import React from "react";
import { MonochromeWheelchairIcon } from "./MonochromeWheelchairIcon";
import type { PrintableTableCardData } from "./types";

interface PrintableTableCardProps {
  card: PrintableTableCardData;
}

export const PrintableTableCard: React.FC<PrintableTableCardProps> = ({ card }) => {
  return (
    <article className="bp-table-card" aria-label={card.displayLabel}>
      <header className="bp-table-card-head">
        <div>
          <h3 className="bp-table-card-title">
            {card.displayLabel}
            {card.wheelchairAccessible ? (
              <>
                {" · "}
                <MonochromeWheelchairIcon sizePt={9.5} />
              </>
            ) : null}
          </h3>
          <div className="bp-table-card-meta">
            {card.zoneLabel} zone · {card.seatsUsed}/{card.capacity} seats
            {card.wheelchairAccessible ? " · Accessible" : ""}
          </div>
        </div>
        <div className="bp-setup-box">
          <span className="bp-checkbox-square" aria-hidden="true" />
          <span>Set up</span>
        </div>
      </header>

      {card.guests.length === 0 ? (
        <p className="bp-table-card-meta">No guests assigned.</p>
      ) : (
        <ol className="bp-guest-ol">
          {card.guests.map((g, idx) => {
            const textMarkers: string[] = [];
            if (g.isElder) textMarkers.push("Elder");
            if (g.isChild) textMarkers.push("Child");

            return (
              <li key={g.guestId} className="bp-guest-row">
                <span className="bp-guest-num">{idx + 1}.</span>
                <span className="bp-guest-text">
                  <span className="bp-guest-name">{g.name}</span>
                  {g.familyLabel ? (
                    <span className="bp-guest-family"> · {g.familyLabel}</span>
                  ) : null}
                  {(g.wheelchair || textMarkers.length > 0) ? (
                    <span className="bp-guest-markers">
                      {" ["}
                      {g.wheelchair ? <MonochromeWheelchairIcon sizePt={8} /> : null}
                      {g.wheelchair && textMarkers.length > 0 ? ", " : ""}
                      {textMarkers.join(", ")}
                      {"]"}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
};
