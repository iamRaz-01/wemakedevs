import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Download, FileUp, Upload, X } from "lucide-react";
import { ApiHttpError } from "../api";
import { SAMPLE_CUSTOM_TEMPLATE_JSON } from "../template";

interface CustomDataModalProps {
  open: boolean;
  onClose: () => void;
  onLoadCustomEvent: (parsedPayload: unknown) => Promise<void>;
}

export const CustomDataModal: React.FC<CustomDataModalProps> = ({
  open,
  onClose,
  onLoadCustomEvent,
}) => {
  const [jsonText, setJsonText] = useState<string>("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  const templateUrl = useMemo(() => {
    const blob = new Blob([SAMPLE_CUSTOM_TEMPLATE_JSON], { type: "application/json" });
    return URL.createObjectURL(blob);
  }, []);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(templateUrl);
    };
  }, [templateUrl]);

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

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? `Invalid JSON: ${err.message}` : "Malformed JSON payload."
      );
      return;
    }

    setSubmitting(true);
    try {
      await onLoadCustomEvent(parsed);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiHttpError) {
        setErrorMsg(err.message);
        setErrorDetails(err.details);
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
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] shadow-lg max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <header className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between gap-md">
          <div>
            <h2
              id="custom-data-modal-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              Try Your Own Data
            </h2>
            <p className="text-body-sm text-light-on-surface-variant">
              Upload or paste JSON with guests, tables, and constraints (max 500 guests, 60 tables,
              256 KB; auto-expires in 24h).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-xs rounded-md text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="p-lg flex flex-col gap-md overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-sm bg-light-surface-container-low border border-light-outline-variant rounded-lg p-md">
            <div className="flex flex-wrap items-center gap-sm">
              <label className="inline-flex items-center gap-xs px-md py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface cursor-pointer hover:bg-light-surface-container">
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
                className="inline-flex items-center gap-xs px-md py-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-primary hover:bg-light-surface-container"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download sample template</span>
              </a>

              <button
                type="button"
                onClick={handleUseSample}
                className="px-sm py-xs text-label-md font-label text-light-on-surface-variant hover:text-light-primary underline"
              >
                Fill editor with 20-guest sample
              </button>
            </div>

            {fileName && (
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {fileName}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-xs">
            <label
              htmlFor="custom-event-json-textarea"
              className="font-label text-label-md text-light-on-surface"
            >
              Event JSON (`tables`, `guests`, optional `constraints`)
            </label>
            <textarea
              id="custom-event-json-textarea"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              spellCheck={false}
              placeholder='{\n  "name": "My Reception",\n  "tables": [{ "tableId": "T01", "capacity": 8, "zone": "warm", "wheelchairAccessible": true }],\n  "guests": [{ "guestId": "G001", "name": "Dadi Asha", "familyId": "FAM-1", "age": 76, "wheelchair": true, "cold_sensitive": true }],\n  "constraints": { "separate_pairs": [], "keep_together": ["FAM-1"] }\n}'
              className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low p-md font-mono text-mono-sm text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-light-outline-variant bg-light-error-container p-md text-light-on-error-container flex flex-col gap-xs"
            >
              <div className="flex items-start gap-sm">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-body-md font-medium">{errorMsg}</p>
              </div>
              {errorDetails.length > 0 && (
                <ul className="list-disc pl-6 text-body-sm space-y-1">
                  {errorDetails.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <footer className="px-lg py-md border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-sm">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-md py-xs rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleLoad}
            className="inline-flex items-center gap-xs px-lg py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? "Validating & Solving..." : "Load"}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
