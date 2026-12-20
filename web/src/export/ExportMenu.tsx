import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Braces,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  X,
} from "lucide-react";
import type { LateRsvpDiffPayload, SeatingPlan, WeddingEvent } from "../types";
import { createExportSnapshot } from "./printModel";
import { PrintableSeatingPlan } from "./PrintableSeatingPlan";
import { buildCsvFilename, buildJsonFilename, buildPdfDocumentTitle } from "./sanitize";
import { buildCsvContent, serializePlanJson, triggerBlobDownload } from "./serializers";
import type { ExportSnapshot } from "./types";

interface ExportMenuProps {
  event: WeddingEvent | null;
  plan: SeatingPlan | null;
  diff: LateRsvpDiffPayload | null;
  familyNames: Map<string, string>;
  disabled?: boolean;
}

interface ToastState {
  id: number;
  tone: "info" | "success" | "error";
  message: string;
}

export const PDF_PRINT_NOTE =
  "In the print dialog, choose Save as PDF and turn off Headers and footers.";

const PRINT_ROOT_ID = "bandhan-print-root";

function getOrCreatePrintRoot(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(PRINT_ROOT_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = PRINT_ROOT_ID;
    document.body.appendChild(el);
  }
  return el;
}

function waitTwoAnimationFrames(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

async function waitForFontsSafe(): Promise<void> {
  const fontsObj = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
  if (!fontsObj?.ready) return;
  await Promise.race([
    fontsObj.ready.catch(() => undefined),
    new Promise((resolve) => window.setTimeout(resolve, 1500)),
  ]);
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
  event,
  plan,
  diff,
  familyNames,
  disabled = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [lockedSnapshot, setLockedSnapshot] = useState<ExportSnapshot | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isDisabled = disabled || !event || !plan || isExporting;

  const printRoot = useMemo(() => getOrCreatePrintRoot(), []);

  // Keep a passive snapshot ready for manual Ctrl+P while using lockedSnapshot when Download PDF runs
  const passiveSnapshot = useMemo(() => {
    if (!event || !plan) return null;
    return createExportSnapshot(event, plan, diff, familyNames);
  }, [event, plan, diff, familyNames]);

  const activePrintSnapshot = lockedSnapshot ?? passiveSnapshot;

  const showToast = (tone: ToastState["tone"], message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, tone, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 8500);
  };

  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => Boolean(el));
    if (items.length === 0) return;
    const currentIndex = items.findIndex((el) => el === document.activeElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const handleDownloadPdf = async () => {
    if (!event || !plan || isExporting) return;
    setMenuOpen(false);
    setIsExporting(true);

    const now = new Date();
    const originalTitle = document.title;
    const nextTitle = buildPdfDocumentTitle(event, now);
    const snapshot = createExportSnapshot(event, plan, diff, familyNames, now);
    let cleaned = false;

    const cleanupPrintState = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener("afterprint", cleanupPrintState);
      document.title = originalTitle;
      setLockedSnapshot(null);
      setIsExporting(false);
      printCleanupRef.current = null;
    };

    printCleanupRef.current = cleanupPrintState;

    try {
      setLockedSnapshot(snapshot);
      document.title = nextTitle;
      await waitTwoAnimationFrames();
      await waitForFontsSafe();

      window.addEventListener("afterprint", cleanupPrintState);
      showToast("info", PDF_PRINT_NOTE);
      window.print();
    } catch (err) {
      cleanupPrintState();
      showToast(
        "error",
        err instanceof Error ? `Print request failed: ${err.message}` : "Print request failed."
      );
      return;
    }

    // Fallback cleanup in case a browser doesn't emit afterprint reliably
    window.setTimeout(cleanupPrintState, 1500);
  };

  const handleDownloadCsv = () => {
    if (!event || !plan || isExporting) return;
    setMenuOpen(false);
    setIsExporting(true);
    try {
      const csv = buildCsvContent(event, plan, familyNames);
      const filename = buildCsvFilename(event);
      triggerBlobDownload(csv, "text/csv;charset=utf-8", filename);
      showToast("success", `CSV download started: ${filename} (${event.guests.length} guests).`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? `CSV export failed: ${err.message}` : "CSV export failed."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadJson = () => {
    if (!event || !plan || isExporting) return;
    setMenuOpen(false);
    setIsExporting(true);
    try {
      const jsonText = serializePlanJson(plan);
      const filename = buildJsonFilename(event);
      triggerBlobDownload(jsonText, "application/json;charset=utf-8", filename);
      showToast("success", `Plan JSON download started: ${filename}.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? `JSON export failed: ${err.message}` : "JSON export failed."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const toggleMenu = () => {
    if (isDisabled) return;
    setMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        window.requestAnimationFrame(() => itemRefs.current[0]?.focus());
      }
      return next;
    });
  };

  return (
    <>
      <div ref={containerRef} className="relative inline-block">
        <button
          ref={triggerRef}
          type="button"
          disabled={isDisabled}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={toggleMenu}
          className="inline-flex items-center justify-center gap-xs px-md py-sm rounded-full border-2 border-light-primary bg-transparent text-light-primary font-label text-label-md hover:bg-light-primary-tint transition-colors disabled:opacity-50"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{isExporting ? "Exporting..." : "Export"}</span>
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Export seating plan"
            onKeyDown={handleMenuKeyDown}
            className="absolute right-0 mt-xs w-60 rounded-[16px] border border-light-outline-variant bg-light-surface-container-lowest p-xs shadow-lg z-40 flex flex-col gap-xs"
          >
            <button
              ref={(el) => {
                itemRefs.current[0] = el;
              }}
              type="button"
              role="menuitem"
              onClick={handleDownloadPdf}
              className="w-full text-left px-sm py-sm rounded-[12px] flex items-center gap-sm text-body-sm font-medium text-light-on-surface hover:bg-light-primary-tint focus:bg-light-primary-tint focus:outline-none"
            >
              <FileText className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
              <span>Download PDF</span>
            </button>

            <button
              ref={(el) => {
                itemRefs.current[1] = el;
              }}
              type="button"
              role="menuitem"
              onClick={handleDownloadCsv}
              className="w-full text-left px-sm py-sm rounded-[12px] flex items-center gap-sm text-body-sm font-medium text-light-on-surface hover:bg-light-primary-tint focus:bg-light-primary-tint focus:outline-none"
            >
              <FileSpreadsheet className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
              <span>Download CSV</span>
            </button>

            <button
              ref={(el) => {
                itemRefs.current[2] = el;
              }}
              type="button"
              role="menuitem"
              onClick={handleDownloadJson}
              className="w-full text-left px-sm py-sm rounded-[12px] flex items-center gap-sm text-body-sm font-medium text-light-on-surface hover:bg-light-primary-tint focus:bg-light-primary-tint focus:outline-none"
            >
              <Braces className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
              <span>Download plan (JSON)</span>
            </button>
          </div>
        )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-md rounded-[16px] border px-md py-sm shadow-lg flex items-start gap-sm text-body-sm ${
            toast.tone === "error"
              ? "border-rose/50 bg-rose-soft text-light-on-surface"
              : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface"
          }`}
        >
          {toast.tone === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="p-0.5 rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {printRoot && activePrintSnapshot
        ? createPortal(<PrintableSeatingPlan snapshot={activePrintSnapshot} />, printRoot)
        : null}
    </>
  );
};
