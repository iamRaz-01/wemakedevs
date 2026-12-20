import React from "react";
import type { PrintableDirectoryGroup } from "./types";

interface PrintableGuestDirectoryProps {
  groups: PrintableDirectoryGroup[];
  totalGuests: number;
}

const MAX_KEEP_GROUP_SIZE = 16;

interface RenderGroupChunk {
  key: string;
  heading: string;
  entries: PrintableDirectoryGroup["entries"];
  keepTogether: boolean;
}

function buildRenderChunks(groups: PrintableDirectoryGroup[]): RenderGroupChunk[] {
  const chunks: RenderGroupChunk[] = [];
  for (const g of groups) {
    if (g.entries.length <= MAX_KEEP_GROUP_SIZE) {
      chunks.push({
        key: `${g.letter}-0`,
        heading: g.letter,
        entries: g.entries,
        keepTogether: true,
      });
    } else {
      for (let i = 0; i < g.entries.length; i += MAX_KEEP_GROUP_SIZE) {
        const partIndex = Math.floor(i / MAX_KEEP_GROUP_SIZE);
        chunks.push({
          key: `${g.letter}-${partIndex}`,
          heading: partIndex === 0 ? g.letter : `${g.letter} (cont.)`,
          entries: g.entries.slice(i, i + MAX_KEEP_GROUP_SIZE),
          keepTogether: true,
        });
      }
    }
  }
  return chunks;
}

export const PrintableGuestDirectory: React.FC<PrintableGuestDirectoryProps> = ({
  groups,
  totalGuests,
}) => {
  const chunks = buildRenderChunks(groups);

  return (
    <section className="bp-page-break" aria-label="Printable guest directory">
      <h2 className="bp-section-heading">Guest Directory ({totalGuests} Guests)</h2>
      <p className="bp-cover-meta" style={{ marginBottom: "3mm" }}>
        Alphabetical guest lookup with assigned table code.
      </p>

      <div className="bp-directory-columns">
        {chunks.map((chunk) => (
          <div
            key={chunk.key}
            className={`bp-dir-group ${chunk.keepTogether ? "bp-dir-group-keep" : ""}`}
          >
            <h3 className="bp-dir-letter">{chunk.heading}</h3>
            {chunk.entries.map((entry) => (
              <div key={entry.guestId} className="bp-dir-entry">
                <span className="bp-dir-name">{entry.name}</span>
                <span className="bp-dir-dots" aria-hidden="true" />
                <span className="bp-dir-table">{entry.tableLabel}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
};
