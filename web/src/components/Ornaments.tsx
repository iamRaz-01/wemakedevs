import React from "react";

export const PaisleyCorner: React.FC<{ className?: string; flip?: boolean }> = ({
  className = "",
  flip = false,
}) => (
  <svg
    viewBox="0 0 96 96"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${flip ? "-scale-x-100" : ""} ${className}`}
  >
    <path
      d="M8 10C28 10 42 20 46 36C49 48 40 58 30 56C21 54 17 44 22 36C26 30 35 31 37 38"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M12 24C16 48 32 68 58 76C72 80 82 70 76 58C71 48 59 48 54 56"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeDasharray="3 4"
    />
    <circle cx="14" cy="14" r="3" fill="currentColor" fillOpacity="0.45" />
    <circle cx="56" cy="18" r="2.2" fill="currentColor" fillOpacity="0.35" />
    <circle cx="24" cy="70" r="2.2" fill="currentColor" fillOpacity="0.35" />
  </svg>
);

export const GarlandDivider: React.FC<{ label?: string }> = ({ label }) => (
  <div className="flex items-center justify-center gap-md py-xs select-none" aria-hidden="true">
    <svg viewBox="0 0 220 28" className="w-40 sm:w-56 h-7 text-light-primary opacity-75" fill="none">
      <path
        d="M6 10 Q 55 24, 110 10 T 214 10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="34" cy="16" r="4.5" fill="var(--zone-warm)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="82" cy="16" r="4" fill="var(--zone-neutral)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="110" cy="10" r="5" fill="var(--primary)" stroke="var(--bg-card)" strokeWidth="1.2" />
      <circle cx="138" cy="16" r="4" fill="var(--zone-neutral)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="186" cy="16" r="4.5" fill="var(--zone-draughty)" stroke="var(--primary)" strokeWidth="1" />
    </svg>
    {label && (
      <span className="font-body text-body-md font-semibold text-light-primary whitespace-nowrap">
        {label}
      </span>
    )}
    <svg viewBox="0 0 220 28" className="w-40 sm:w-56 h-7 text-light-primary opacity-75 hidden sm:block" fill="none">
      <path
        d="M6 10 Q 55 24, 110 10 T 214 10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="34" cy="16" r="4.5" fill="var(--zone-draughty)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="82" cy="16" r="4" fill="var(--zone-neutral)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="110" cy="10" r="5" fill="var(--primary)" stroke="var(--bg-card)" strokeWidth="1.2" />
      <circle cx="138" cy="16" r="4" fill="var(--zone-neutral)" stroke="var(--primary)" strokeWidth="1" />
      <circle cx="186" cy="16" r="4.5" fill="var(--zone-warm)" stroke="var(--primary)" strokeWidth="1" />
    </svg>
  </div>
);
