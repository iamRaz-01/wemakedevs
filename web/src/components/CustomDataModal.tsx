import React, { useMemo, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, Code2, Download, FileUp, Upload, X } from "lucide-react";
import { ApiHttpError } from "../api";
import { SAMPLE_CUSTOM_TEMPLATE_JSON } from "../template";

interface CustomDataModalProps {
  open: boolean;
  onClose: () => void;
  onLoadCustomEvent: (parsedPayload: unknown) => Promise<void>;
}

const PLACEHOLDER_EXAMPLE_JSON = `{
  "name": "My Reception",
  "tables": [
    {
      "tableId": "T01",
      "capacity": 8,
      "zone": "warm",
      "wheelchairAccessible": true
    },
    {
      "tableId": "T02",
      "capacity": 8,
      "zone": "neutral",
      "wheelchairAccessible": false
    }
  ],
  "guests": [
    {
      "guestId": "G001",
      "name": "Dadi Asha",
      "familyId": "FAM-001",
      "age": 76,
      "wheelchair": true,
      "cold_sensitive": true
    },
    {
      "guestId": "G002",
      "name": "Chacha Vikram",
      "familyId": "FAM-001",
      "age": 54,
      "wheelchair": false,
      "cold_sensitive": false
    },
    {
      "guestId": "G003",
      "name": "Mama Arun",
      "familyId": "FAM-002",
      "age": 56,
      "wheelchair": false,
      "cold_sensitive": false
    }
  ],
  "constraints": {
    "separate_pairs": [["G002", "G003"]],
    "keep_together": ["FAM-001"]
  }
}`;

function parseJsonWithLineColumn(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Malformed JSON payload.";
    // Match explicit "(line X column Y)" (Firefox / recent V8)
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lcMatch) {
      return {
        ok: false,
        error: `Invalid JSON syntax at line ${lcMatch[1]}, column ${lcMatch[2]}: ${msg}`,
      };
    }
    // Convert Chromium/V8 character "position N" into 1-indexed line & column
    const posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const pos = Math.min(text.length, Math.max(0, Number(posMatch[1])));
      const before = text.slice(0, pos);
      const lines = before.split("\n");
      const line = lines.length;
      const column = lines[lines.length - 1].length + 1;
      return {
        ok: false,
        error: `Invalid JSON syntax at line ${line}, column ${column}: ${msg}`,
      };
    }
    return {
      ok: false,
      error: `Invalid JSON syntax (line 1, column 1): ${msg}`,
    };
  }
}

export const CustomDataModal: React.FC<CustomDataModalProps> = ({
  open,
  onClose,
  onLoadCustomEvent,
}) => {
  const [jsonText, setJsonText] = useState<string>("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  // Use a self-contained data URI instead of URL.createObjectURL + useEffect cleanup,
  // so React StrictMode unmount/remount or closing the modal never revokes the link mid-download.
  const templateUrl = useMemo(
    () => `data:application/json;charset=utf-8,${encodeURIComponent(SAMPLE_CUSTOM_TEMPLATE_JSON)}`,
    []
  );

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setErrorDetails([]);
    if (file.size > 256 * 1024) {
      setErrorMsg("Selected .json file exceeds the 256 KB maximum payload limit.");
      return;
    }
    try {
      const text = await file.text();
      setJsonText(text);
      setFileName(file.name);
    } catch {
      setErrorMsg("Could not read the selected file.");
    }
  };

  const handleUseSample = () => {
    setJsonText(SAMPLE_CUSTOM_TEMPLATE_JSON);
    setFileName("shaadi-template-20.json");
    setErrorMsg(null);
    setErrorDetails([]);
  };

  const handleFormatJson = () => {
    setErrorMsg(null);
    setErrorDetails([]);
    const trimmed = jsonText.trim();
    if (!trimmed) {
      setErrorMsg("Paste or upload JSON before formatting.");
      return;
    }
    const parsed = parseJsonWithLineColumn(jsonText);
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return;
    }
    setJsonText(JSON.stringify(parsed.value, null, 2));
  };

  const handleLoad = async () => {
    setErrorMsg(null);
    setErrorDetails([]);
    const trimmed = jsonText.trim();
    if (!trimmed) {
      setErrorMsg("Paste wedding JSON or upload a .json file before loading.");
      return;
    }
    if (new Blob([trimmed]).size > 256 * 1024) {
      setErrorMsg("Request body exceeds the 256 KB maximum payload limit.");
      return;
    }

    const parsed = parseJsonWithLineColumn(jsonText);
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return;
    }

    setSubmitting(true);
    try {
      await onLoadCustomEvent(parsed.value);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiHttpError) {
        const list = err.details.length > 0 ? err.details : [err.message];
        setErrorMsg(
          list.length === 1
            ? "Validation failed — please fix the issue below:"
            : `Validation failed (${list.length} problems found):`
        );
        setErrorDetails(list);
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load custom event.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-background/55 p-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-data-modal-title"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[20px] shadow-lg max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <header className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between gap-md">
          <div>
            <h2
              id="custom-data-modal-title"
              className="font-headline text-headline-md text-light-primary"
            >
              Try Your Own Data
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              Upload or paste JSON with tables, guests, and constraints (max 500 guests, 60 tables,
              256 KB; expires in 24h).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="p-lg flex flex-col gap-md overflow-y-auto scrollbar-thin">
          {/* Toolbar Buttons */}
          <div className="flex flex-col gap-sm bg-light-surface-container-low border border-light-outline-variant rounded-[16px] p-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="flex flex-wrap items-center gap-sm">
                <label className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface cursor-pointer hover:border-light-primary">
                  <FileUp className="w-4 h-4 text-light-primary" aria-hidden="true" />
                  <span>Upload .json file</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <a
                  href={templateUrl}
                  download="shaadi-template-20.json"
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-primary hover:border-light-primary"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download sample template</span>
                </a>

                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface hover:border-light-primary"
                >
                  <Code2 className="w-4 h-4 text-light-primary" aria-hidden="true" />
                  <span>Format JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleUseSample}
                  className="px-sm py-xs text-label-md font-label text-light-primary hover:underline underline-offset-4"
                >
                  Fill editor with 20-guest sample
                </button>
              </div>

              {fileName && (
                <span className="font-mono text-body-sm text-light-on-surface-variant">
                  {fileName}
                </span>
              )}
            </div>

            {/* Collapsible Format Guide */}
            <div className="border-t border-light-outline-variant pt-sm">
              <button
                type="button"
                aria-expanded={guideOpen}
                onClick={() => setGuideOpen((v) => !v)}
                className="inline-flex items-center gap-xs text-body-sm font-semibold text-light-primary hover:underline underline-offset-4"
              >
                <span>Format guide</span>
                {guideOpen ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {guideOpen && (
                <div className="mt-sm rounded-[12px] bg-light-surface-container-lowest border border-light-outline-variant p-md text-body-sm text-light-on-surface space-y-sm">
                  <p className="text-light-on-surface-variant">
                    Both <strong>camelCase</strong> and <strong>snake_case</strong> field names are
                    accepted (e.g. <code>tableId</code>/<code>table_id</code>,{" "}
                    <code>wheelchairAccessible</code>/<code>wheelchair_accessible</code>,{" "}
                    <code>guestId</code>/<code>guest_id</code>,{" "}
                    <code>familyId</code>/<code>family_id</code>,{" "}
                    <code>coldSensitive</code>/<code>cold_sensitive</code>,{" "}
                    <code>separatePairs</code>/<code>separate_pairs</code>,{" "}
                    <code>keepTogether</code>/<code>keep_together</code>). Limits:{" "}
                    <strong>max 500 guests, 60 tables, 256 KB</strong>.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                    <div>
                      <p className="font-semibold text-light-primary mb-xs">tables[] fields</p>
                      <ul className="space-y-1 text-light-on-surface-variant">
                        <li>
                          <code>tableId</code> / <code>table_id</code> — <strong>required</strong>, string
                        </li>
                        <li>
                          <code>capacity</code> — <strong>required</strong>, integer &ge; 1
                        </li>
                        <li>
                          <code>zone</code> — optional,{" "}
                          <code>&quot;warm&quot; | &quot;neutral&quot; | &quot;draughty&quot;</code>
                        </li>
                        <li>
                          <code>wheelchairAccessible</code> / <code>wheelchair_accessible</code> —
                          optional, <code>true</code> or <code>false</code>
                        </li>
                        <li>
                          <code>maxWheelchairs</code> — optional, integer &ge; 0
                        </li>
                        <li>
                          <code>label</code> — optional, display name string
                        </li>
                      </ul>
                    </div>

                    <div>
                      <p className="font-semibold text-light-primary mb-xs">guests[] fields</p>
                      <ul className="space-y-1 text-light-on-surface-variant">
                        <li>
                          <code>guestId</code> / <code>guest_id</code> — <strong>required</strong>, unique string
                        </li>
                        <li>
                          <code>name</code> — <strong>required</strong>, non-empty string
                        </li>
                        <li>
                          <code>familyId</code> / <code>family_id</code> — optional, string
                        </li>
                        <li>
                          <code>age</code> — optional, number (0–130)
                        </li>
                        <li>
                          <code>wheelchair</code> — optional, <code>true</code> or <code>false</code>
                        </li>
                        <li>
                          <code>cold_sensitive</code> / <code>coldSensitive</code> — optional,{" "}
                          <code>true</code> or <code>false</code>
                        </li>
                        <li>
                          <code>role</code> — optional, <code>grandparent | elder | adult | child | vip</code>
                        </li>
                        <li>
                          <code>pinnedTableId</code> — optional, table ID string or <code>null</code>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="border-t border-light-outline-variant pt-xs space-y-1 text-light-on-surface-variant">
                    <p>
                      <code>separate_pairs</code> / <code>separatePairs</code>: Pairs of guest IDs
                      that must never share a table — e.g.{" "}
                      <code>[[&quot;G002&quot;, &quot;G003&quot;]]</code>.
                    </p>
                    <p>
                      <code>keep_together</code> / <code>keepTogether</code>: Family IDs prioritized
                      to sit together at one table — e.g. <code>[&quot;FAM-001&quot;]</code>.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <label
              htmlFor="custom-event-json-textarea"
              className="font-label text-label-md text-light-on-surface"
            >
              Event JSON (<code>tables</code>, <code>guests</code>, optional <code>constraints</code>)
            </label>
            <textarea
              id="custom-event-json-textarea"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={13}
              spellCheck={false}
              placeholder={PLACEHOLDER_EXAMPLE_JSON}
              className="w-full rounded-[12px] border border-light-outline-variant bg-light-surface-container-low p-md font-mono text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-[14px] border border-rose/45 bg-rose-soft p-md text-light-on-surface flex flex-col gap-xs"
            >
              <div className="flex items-start gap-sm">
                <AlertCircle className="w-5 h-5 text-rose shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-body-md font-semibold text-light-on-surface">{errorMsg}</p>
              </div>
              {errorDetails.length > 0 && (
                <ul className="list-disc pl-6 text-body-sm text-light-on-surface space-y-1">
                  {errorDetails.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <footer className="px-lg py-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
          <p className="text-body-sm text-light-on-surface-variant">
            You will get a seating plan you can reshuffle, adjust with late arrivals, and print.
          </p>

          <div className="flex items-center justify-end gap-sm shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-md py-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:border-light-primary disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleLoad}
              className="inline-flex items-center gap-xs px-lg py-xs rounded-full bg-light-primary hover:bg-light-primary-container text-light-on-primary font-label text-label-lg disabled:opacity-50"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? "Validating & Solving..." : "Load"}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
