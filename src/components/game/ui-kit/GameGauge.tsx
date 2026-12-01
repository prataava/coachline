// COACHLINE shared UI kit — GameGauge.
// Gauge batang bersegmen ala FM "Tactical Effectiveness" (4 gauge: pemahaman
// taktik, kemampuan pemain, dukungan pemain, info laga berikut) + mood +
// rating. Nilai 0–100 dipetakan ke segmen; warna otomatis hijau/kuning/merah
// (atau tone eksplisit).
// Usage:
//   <GameGauge label="Pemahaman taktik" value={72} />
//   <GameGauge label="Efektivitas" value={85} segments={10} tone="accent" showValue />
"use client";

import React from "react";

export type GaugeTone = "auto" | "good" | "warn" | "bad" | "accent" | "purple" | "gold";

function toneFor(value: number, tone: GaugeTone): Exclude<GaugeTone, "auto"> {
  if (tone !== "auto") return tone;
  if (value >= 70) return "good";
  if (value >= 40) return "warn";
  return "bad";
}

export function GameGauge({
  label,
  value,
  segments = 10,
  tone = "auto",
  showValue = false,
  testId,
}: {
  label?: string;
  value: number;
  segments?: number;
  tone?: GaugeTone;
  showValue?: boolean;
  testId?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const filled = Math.round((clamped / 100) * segments);
  const resolved = toneFor(clamped, tone);
  return (
    <div data-testid={testId}>
      {label || showValue ? (
        <div className="mb-1 flex items-baseline justify-between gap-2">
          {label ? (
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2,#a7b8ad)]">
              {label}
            </span>
          ) : (
            <span />
          )}
          {showValue ? (
            <span className="text-sm font-black text-white">{clamped}</span>
          ) : null}
        </div>
      ) : null}
      <div
        className="gk-gauge"
        role="meter"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? `Nilai ${clamped} dari 100`}
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            className="gk-gauge-seg"
            data-filled={i < filled}
            data-tone={resolved}
            aria-hidden="true"
          />
        ))}
      </div>
    </div>
  );
}
