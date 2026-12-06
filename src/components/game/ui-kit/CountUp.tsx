// COACHLINE — CountUp (ROMBAK TOTAL, Agen A).
//
// Angka count-up untuk skor/statistik. Animasi via requestAnimationFrame
// (~600ms, ease-out), HANYA mengubah teks — tanpa animasi layout.
// Aman bila value berubah cepat (rAF lama dibatalkan, animasi lanjut
// dari angka yang sedang tampil) dan bila prefers-reduced-motion
// (langsung tampil angka akhir, tanpa animasi).
//
//   import { CountUp } from "@/components/game/ui-kit/CountUp";
//   <CountUp value={skor} />
//   <CountUp value={xg} format={(n) => n.toFixed(2)} durationMs={800} />
"use client";

import React, { useEffect, useRef, useState } from "react";

export type CountUpProps = {
  /** Angka target. */
  value: number;
  /** Durasi animasi (ms). Default 600. */
  durationMs?: number;
  /** Format angka tampil; default: dibulatkan + pemisah ribuan id-ID. */
  format?: (n: number) => string;
  className?: string;
};

const DEFAULT_DURATION_MS = 600;

function defaultFormat(n: number): string {
  return Math.round(n).toLocaleString("id-ID");
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Ease-out kubik — cepat di awal, melambat di akhir. */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function CountUp({
  value,
  durationMs = DEFAULT_DURATION_MS,
  format = defaultFormat,
  className,
}: CountUpProps) {
  const [displayed, setDisplayed] = useState(value);
  const displayedRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = displayedRef.current;
    if (from === value) return;
    if (prefersReducedMotion() || durationMs <= 0) {
      displayedRef.current = value;
      setDisplayed(value);
      return;
    }
    let start: number | null = null;
    const step = (now: number) => {
      if (start === null) start = now;
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const current = from + (value - from) * easeOutCubic(t);
      displayedRef.current = current;
      setDisplayed(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        displayedRef.current = value;
        setDisplayed(value);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, durationMs]);

  // Bersihkan rAF saat unmount.
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  return <span className={className}>{format(displayed)}</span>;
}
