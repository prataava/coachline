// COACHLINE shared UI kit — StatBar.
// Label + nilai + bar horizontal. Pengganti statistik teks 3 kolom di layar
// laga / pasca-laga (cacat audit: statistik hanya teks tanpa bar/grafik).
// Usage:
//   <StatBar label="Tembakan" value={13} max={20} display="13" />
//   <StatBar label="Penguasaan" value={63} display="63%" />
"use client";

import React from "react";

export type StatTone = "auto" | "good" | "warn" | "bad" | "accent" | "purple" | "gold";

function toneFor(value: number, max: number, tone: StatTone): Exclude<StatTone, "auto"> {
  if (tone !== "auto") return tone;
  const pct = max > 0 ? value / max : 0;
  if (pct >= 0.7) return "good";
  if (pct >= 0.4) return "warn";
  return "bad";
}

export function StatBar({
  label,
  value,
  max = 100,
  display,
  tone = "auto",
  testId,
}: {
  label: string;
  value: number;
  max?: number;
  display?: string;
  tone?: StatTone;
  testId?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const resolved = toneFor(value, max, tone);
  return (
    <div className="gk-statbar" data-testid={testId}>
      <div className="gk-statbar-head">
        <span className="gk-statbar-label">{label}</span>
        <span className="gk-statbar-value">{display ?? String(value)}</span>
      </div>
      <div
        className="gk-statbar-track"
        role="meter"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label}: ${display ?? value}`}
      >
        <div className="gk-statbar-fill" data-tone={resolved} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
