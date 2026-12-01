// COACHLINE shared UI kit — GameToggle.
// Toggle custom pengganti <input type="checkbox"> untuk on/off (mis. suara,
// autosave, "Enhanced Lighting"). Button role="switch", keyboard-accessible.
// Usage:
//   <GameToggle checked={sound} onChange={setSound} label="Suara" />
"use client";

import React from "react";

export function GameToggle({
  checked,
  onChange,
  label,
  disabled = false,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <span className="gk-toggle-row">
      {label ? <span className="text-sm font-semibold text-white">{label}</span> : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ?? "Aktif / nonaktif"}
        disabled={disabled}
        data-testid={testId}
        className="gk-toggle"
        onClick={() => onChange(!checked)}
      />
    </span>
  );
}
