import React, { useCallback, useEffect, useRef, useState } from "react";

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
}

const FADE_MS = 200;

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ open, onClose }) => {
  const [closing, setClosing] = useState(false);
  const enterBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleDismiss = useCallback(() => {
    setClosing(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setClosing(false);
      return;
    }
    enterBtnRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setClosing(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || !closing) return;
    const timer = window.setTimeout(() => {
      setClosing(false);
      onCloseRef.current();
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [open, closing]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-light-background text-light-on-background overflow-y-auto flex flex-col transition-opacity duration-200 ${
        closing ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-splash-title"
    >
      {/* Full-width marigold garland along top edge */}
      <div
        aria-hidden="true"
        className="w-full h-8 sm:h-[56px] overflow-hidden flex items-start justify-center shrink-0 pointer-events-none select-none"
      >
        {[0, 1, 2, 3, 4, 5].map((tile) => (
          <img
            key={tile}
            src="/art/garland.png"
            width={320}
            height={56}
            loading="eager"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="h-8 sm:h-[56px] w-auto max-w-none shrink-0"
          />
        ))}
      </div>

      {/* Centered splash body */}
      <div className="flex-1 flex flex-col items-center justify-center px-lg py-md text-center gap-sm sm:gap-md">
        <img
          src="/art/couple.png"
          width={229}
          height={300}
          loading="eager"
          decoding="async"
          alt=""
          aria-hidden="true"
          className="h-[200px] sm:h-[300px] w-auto object-contain pointer-events-none select-none shrink-0"
        />

        <h1
          id="welcome-splash-title"
          className="font-splash-brand italic text-[54px] sm:text-[70px] leading-[1.0] font-semibold text-light-primary tracking-[0.005em]"
        >
          Bandhan
        </h1>

        <div className="max-w-[520px] flex flex-col gap-xs font-body text-[18px] leading-[1.45] text-light-on-surface">
          <p>
            Seating 400 guests with care: warm seats for elders, room for wheelchairs, and uncles
            kept apart.
          </p>
          <p>Tap a table to see who sits there, then tap a guest to see why.</p>
          <p>Let a family arrive late and watch the plan adjust gently.</p>
        </div>

        <div className="pt-xs flex items-center justify-center gap-md sm:gap-lg">
          <img
            src="/art/lotus.png"
            width={84}
            height={64}
            loading="eager"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="h-12 sm:h-16 w-auto object-contain pointer-events-none select-none shrink-0"
          />
          <button
            ref={enterBtnRef}
            type="button"
            onClick={handleDismiss}
            className="px-xl py-sm rounded-full bg-light-primary hover:bg-light-primary-container text-light-on-primary font-body font-semibold text-body-lg shadow-md transition-colors"
          >
            Enter the hall
          </button>
          <img
            src="/art/diya.png"
            width={58}
            height={64}
            loading="eager"
            decoding="async"
            alt=""
            aria-hidden="true"
            className="h-12 sm:h-16 w-auto object-contain pointer-events-none select-none shrink-0"
          />
        </div>
      </div>
    </div>
  );
};
