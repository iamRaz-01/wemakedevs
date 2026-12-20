import React from "react";

interface PetalShowerProps {
  burstKey: number;
}

const PETALS = [
  { left: "6%", delay: "0ms", duration: "1900ms", size: 12, color: "var(--blush)", drift: "38px", spin: "220deg" },
  { left: "12%", delay: "120ms", duration: "2100ms", size: 14, color: "var(--zone-warm)", drift: "-30px", spin: "-240deg" },
  { left: "19%", delay: "60ms", duration: "1850ms", size: 11, color: "var(--primary)", drift: "28px", spin: "300deg" },
  { left: "26%", delay: "180ms", duration: "2050ms", size: 13, color: "var(--zone-draughty)", drift: "-24px", spin: "190deg" },
  { left: "34%", delay: "40ms", duration: "2150ms", size: 15, color: "var(--blush)", drift: "44px", spin: "-260deg" },
  { left: "42%", delay: "150ms", duration: "1950ms", size: 12, color: "var(--accent)", drift: "-36px", spin: "280deg" },
  { left: "50%", delay: "80ms", duration: "2200ms", size: 14, color: "var(--blush)", drift: "22px", spin: "-210deg" },
  { left: "58%", delay: "200ms", duration: "1900ms", size: 11, color: "var(--secondary)", drift: "-42px", spin: "250deg" },
  { left: "66%", delay: "30ms", duration: "2050ms", size: 14, color: "var(--zone-warm)", drift: "34px", spin: "-280deg" },
  { left: "74%", delay: "140ms", duration: "2150ms", size: 12, color: "var(--blush)", drift: "-28px", spin: "230deg" },
  { left: "82%", delay: "90ms", duration: "1950ms", size: 13, color: "var(--zone-draughty)", drift: "36px", spin: "-240deg" },
  { left: "89%", delay: "170ms", duration: "2100ms", size: 12, color: "var(--zone-warm)", drift: "-32px", spin: "270deg" },
  { left: "94%", delay: "50ms", duration: "2000ms", size: 11, color: "var(--accent)", drift: "-20px", spin: "200deg" },
];

export const PetalShower: React.FC<PetalShowerProps> = ({ burstKey }) => {
  if (burstKey <= 0) return null;

  return (
    <div key={burstKey} aria-hidden="true">
      {PETALS.map((p, idx) => (
        <span
          key={idx}
          className="petal-piece"
          style={
            {
              left: p.left,
              width: `${p.size}px`,
              height: `${Math.round(p.size * 0.72)}px`,
              backgroundColor: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
              "--petal-drift": p.drift,
              "--petal-spin": p.spin,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
