import React from "react";

interface PetalShowerProps {
  burstKey: number;
}

const PETALS = [
  { left: "8%", delay: "0ms", duration: "1900ms", size: 13, color: "var(--zone-warm)", drift: "38px", spin: "220deg" },
  { left: "17%", delay: "120ms", duration: "2100ms", size: 14, color: "var(--zone-neutral)", drift: "-30px", spin: "-240deg" },
  { left: "26%", delay: "60ms", duration: "1850ms", size: 12, color: "var(--primary)", drift: "28px", spin: "300deg" },
  { left: "35%", delay: "180ms", duration: "2050ms", size: 13, color: "var(--zone-draughty)", drift: "-24px", spin: "190deg" },
  { left: "44%", delay: "40ms", duration: "2150ms", size: 15, color: "var(--zone-warm)", drift: "44px", spin: "-260deg" },
  { left: "54%", delay: "150ms", duration: "1950ms", size: 12, color: "var(--primary)", drift: "-36px", spin: "280deg" },
  { left: "64%", delay: "80ms", duration: "2100ms", size: 14, color: "var(--zone-neutral)", drift: "22px", spin: "-210deg" },
  { left: "73%", delay: "200ms", duration: "1900ms", size: 12, color: "var(--zone-draughty)", drift: "-42px", spin: "250deg" },
  { left: "82%", delay: "90ms", duration: "2050ms", size: 13, color: "var(--zone-warm)", drift: "34px", spin: "-280deg" },
  { left: "91%", delay: "140ms", duration: "2000ms", size: 12, color: "var(--primary)", drift: "-28px", spin: "230deg" },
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
