// COACHLINE — SplashScreen (Phase 3, game shell).
// Splash pertama saat game dibuka: konsisten dengan manifest (ikon +
// warna Touchline yang sama). Presentasional; parent (intro) mengatur
// durasi + transisi. Tombol "Lewati" memanggil onSkip.
"use client";

import { useEffect } from "react";
import { CoachlineMark } from "./LoadingScreen";
import { playSound } from "@/lib/game/sound";

export interface SplashScreenProps {
  /** Dipanggil saat durasi splash habis (bila durationMs diisi). */
  onFinish?: () => void;
  /** Durasi splash (ms). Default: tidak auto-finish (parent yang atur). */
  durationMs?: number;
  /** Dipanggil saat pengguna menekan "Lewati". */
  onSkip?: () => void;
}

export default function SplashScreen({ onFinish, durationMs, onSkip }: SplashScreenProps) {
  useEffect(() => {
    if (!onFinish || !durationMs) return;
    const timer = window.setTimeout(onFinish, durationMs);
    return () => window.clearTimeout(timer);
  }, [onFinish, durationMs]);

  return (
    <div data-testid="splash-screen" className="cl-splash-screen">
      <div className="cl-splash-inner">
        <CoachlineMark size={120} />
        <div className="cl-splash-title">COACHLINE</div>
        <div className="cl-splash-tagline">Real Football Manager</div>
      </div>
      {onSkip ? (
        <button
          type="button"
          className="cl-btn cl-btn-ghost cl-splash-skip"
          onClick={() => {
            playSound("click");
            onSkip();
          }}
        >
          Lewati
        </button>
      ) : null}
    </div>
  );
}
