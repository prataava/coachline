// COACHLINE shared UI kit — GameCheckbox.
// Checkbox custom pengganti <input type="checkbox"> bawaan browser (mis. opsi
// wizard "Cedera aktif", pilih beberapa gaya melatih). Button role="checkbox".
// Usage:
//   <GameCheckbox checked={v} onChange={setV} label="Cedera aktif" />
"use client";

import React from "react";

export function GameCheckbox({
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
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={label ?? "Pilih"}
        disabled={disabled}
        data-testid={testId}
        className="gk-checkbox"
        onClick={() => onChange(!checked)}
      >
        {checked ? "✓" : ""}
      </button>
      {label ? (
        <span className="text-sm font-semibold text-white">{label}</span>
      ) : null}
    </span>
  );
}
