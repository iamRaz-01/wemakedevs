import React from "react";

interface MonochromeWheelchairIconProps {
  sizePt?: number;
}

/**
 * Pure monochrome (#000000) inline SVG accessibility icon so Windows/macOS/Linux
 * print engines never substitute a colored OS emoji glyph.
 */
export const MonochromeWheelchairIcon: React.FC<MonochromeWheelchairIconProps> = ({
  sizePt = 9,
}) => (
  <svg
    width={`${sizePt}pt`}
    height={`${sizePt}pt`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-label="Wheelchair accessible"
    style={{ display: "inline-block", verticalAlign: "-1.2pt" }}
  >
    <circle cx="12" cy="4.5" r="1.8" fill="#000000" stroke="none" />
    <path d="M11 8v6.5h6l2 4.5" />
    <path d="M11 11h4.5" />
    <path d="M15.5 16.5a5 5 0 1 1-6.5-4.7" />
  </svg>
);
