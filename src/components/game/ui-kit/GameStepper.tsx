// COACHLINE shared UI kit — GameStepper.
// Stepper visual yang MEMUAT SEMUA langkah dalam satu pandang (perbaikan cacat
// audit: stepper wizard 13 langkah terpotong, langkah 9–13 keluar layar).
// Semua langkah dirender sebagai chip bernomor yang membungkus (wrap) dalam
// baris; di layar sempit hanya label langkah aktif yang tampil, nomor tetap
// terlihat semua. Dipakai wizard karier (13 langkah) + wizard My Club.
// Usage:
//   <GameStepper steps={WIZARD_STEPS} current={step} visited={visited} onJump={goTo} />
"use client";

import React from "react";

export function GameStepper({
  steps,
  current,
  onJump,
  visited = [],
  testId,
}: {
  steps: readonly string[];
  current: number;
  onJump?: (step: number) => void;
  visited?: number[];
  testId?: string;
}) {
  const total = steps.length;
  const pct = total > 0 ? ((current + 1) / total) * 100 : 0;
  return (
    <div data-testid={testId}>
      <div
        className="gk-stepper-bar"
        role="progressbar"
        aria-valuenow={current + 1}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-label={`Langkah ${current + 1} dari ${total}`}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      <ol className="gk-stepper mt-2" aria-label="Langkah wizard">
        {steps.map((label, i) => {
          const done = i < current;
          const active = i === current;
          const canJump = !!onJump && (visited.includes(i) || done);
          return (
            <li key={label}>
              <button
                type="button"
                className="gk-step"
                data-active={active}
                data-done={done}
                disabled={!canJump}
                title={
                  !canJump
                    ? "Langkah ini terkunci — selesaikan langkah saat ini dulu."
                    : undefined
                }
                onClick={() => onJump?.(i)}
                aria-current={active ? "step" : undefined}
                aria-label={`Langkah ${i + 1}: ${label}${done ? " (selesai)" : ""}${active ? " (saat ini)" : ""}`}
              >
                <span className="num" aria-hidden="true">{done ? "✓" : i + 1}</span>
                <span className="lbl">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-xs font-semibold text-[var(--cl-text-2,#a7b8ad)]">
        Langkah {current + 1} dari {total}: {steps[current] ?? "—"}
      </p>
      {steps.some((_, i) => !(visited.includes(i) || i < current)) && (
        <p className="mt-1 text-xs text-[var(--cl-text-2,#a7b8ad)]">
          Langkah yang belum dikunjungi terkunci — selesaikan langkah saat ini
          untuk membukanya.
        </p>
      )}
    </div>
  );
}
