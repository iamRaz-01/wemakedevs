import React, { useEffect, useRef } from "react";
import { Accessibility, X } from "lucide-react";
import { PaisleyCorner } from "./Ornaments";

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ open, onClose }) => {
  const startBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    startBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A2230]/55 backdrop-blur-[2px] p-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-invite-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-light-surface-container-lowest border-2 border-light-outline-variant rounded-[26px] shadow-lg max-w-xl w-full max-h-[90vh] overflow-y-auto p-xl sm:p-2xl"
      >
        <div className="pointer-events-none absolute inset-3 rounded-[20px] border border-light-primary/25" />
        <PaisleyCorner className="absolute top-3 left-3 w-14 h-14 text-light-primary/25" />
        <PaisleyCorner flip className="absolute top-3 right-3 w-14 h-14 text-accent/25" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close invitation"
          className="absolute top-4 right-4 z-10 p-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="relative z-10 flex flex-col items-center text-center gap-lg pt-sm">
          <span className="font-hand text-hand-md text-accent">
            With love &amp; warm chai · Aarav &amp; Meera
          </span>

          <h2
            id="welcome-invite-title"
            className="font-headline italic text-display-md text-light-primary leading-tight"
          >
            You&apos;re invited to seat the wedding
          </h2>

          <p className="text-body-md text-light-on-surface max-w-md">
            Help place 400 wedding guests comfortably in a chilly evening hall—even when relatives
            arrive at the last minute.
          </p>

          {/* 3 Steps with Hand-Drawn Doodle Icons */}
          <ol className="w-full grid grid-cols-1 gap-sm text-left">
            <li className="flex items-center gap-md rounded-lg bg-light-surface-container-low border border-light-outline-variant px-md py-sm">
              <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0 text-light-primary" fill="none" aria-hidden="true">
                <circle cx="18" cy="18" r="11" fill="var(--zone-warm)" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="18" cy="4" r="2.2" fill="currentColor" />
                <circle cx="32" cy="18" r="2.2" fill="currentColor" />
                <circle cx="18" cy="32" r="2.2" fill="currentColor" />
                <circle cx="4" cy="18" r="2.2" fill="currentColor" />
              </svg>
              <div>
                <span className="font-hand text-hand-sm text-accent block">Step 1</span>
                <p className="text-body-md font-medium text-light-on-surface">
                  Tap a table to see who sits there.
                </p>
              </div>
            </li>

            <li className="flex items-center gap-md rounded-lg bg-light-surface-container-low border border-light-outline-variant px-md py-sm">
              <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0 text-light-primary" fill="none" aria-hidden="true">
                <circle cx="18" cy="13" r="6" fill="var(--blush)" stroke="currentColor" strokeWidth="1.8" />
                <path
                  d="M8 30C9 23.5 13 21 18 21C23 21 27 23.5 28 30"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <span className="font-hand text-hand-sm text-accent block">Step 2</span>
                <p className="text-body-md font-medium text-light-on-surface">
                  Tap a guest to hear why they were seated there.
                </p>
              </div>
            </li>

            <li className="flex items-center gap-md rounded-lg bg-light-surface-container-low border border-light-outline-variant px-md py-sm">
              <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0 text-light-secondary" fill="none" aria-hidden="true">
                <path
                  d="M6 19C12 12 22 12 29 19"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="3 3"
                />
                <path d="M24 19L30 19L29 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="8" cy="24" r="4" fill="var(--zone-draughty)" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="28" cy="24" r="4" fill="var(--zone-warm)" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <div>
                <span className="font-hand text-hand-sm text-light-secondary block">Step 3</span>
                <p className="text-body-md font-medium text-light-on-surface">
                  Press &ldquo;Family arrives late&rdquo; (&ldquo;Mausi&apos;s family just landed&rdquo;) and watch the plan adjust.
                </p>
              </div>
            </li>
          </ol>

          {/* Map Legend Matching Deep Plum Night Hall Colors */}
          <div className="w-full flex flex-wrap items-center justify-center gap-md rounded-lg bg-hall-panel text-light-on-primary px-md py-md text-body-sm">
            <span className="inline-flex items-center gap-xs">
              <span className="w-3.5 h-3.5 rounded-full bg-warm-zone border border-light-on-primary/40" />
              Warm apricot = near heaters
            </span>
            <span className="inline-flex items-center gap-xs">
              <span className="w-3.5 h-3.5 rounded-full bg-neutral-zone border border-light-on-primary/40" />
              Neutral sand
            </span>
            <span className="inline-flex items-center gap-xs">
              <span className="w-3.5 h-3.5 rounded-full bg-draught-zone border border-light-on-primary/40" />
              Draughty sage = near doors
            </span>
            <span className="inline-flex items-center gap-xs">
              <Accessibility className="w-4 h-4 text-blush" aria-hidden="true" />
              Wheelchair = accessible table
            </span>
          </div>

          <button
            ref={startBtnRef}
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-2xl py-md rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors shadow-sm"
          >
            Start planning
          </button>
        </div>
      </div>
    </div>
  );
};
