// COACHLINE Phase 3 — Intro cinematic (INTRO-MENU).
// Urutan: black screen → animasi logo → cinematic stadion (lampu
// menyala, pemain memasuki lapangan, sorakan visual) → logo + nama
// game → transisi ke main menu. Total ≤ 6 detik bila tidak di-skip.
// Background cinematic = CSS gradient + SVG murni (bukan foto/gambar
// berlisensi). 3 varian stadion berotasi per hari: malam/lampu sorot,
// senja, hujan.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { markIntroSeen } from "@/lib/game/screens";

export type StadiumVariant = "night" | "dusk" | "rain";

export const INTRO_VARIANTS: readonly StadiumVariant[] = [
  "night",
  "dusk",
  "rain",
] as const;

/** Varian berotasi per hari (deterministik, bukan acak tiap render). */
export function variantForDate(date: Date): StadiumVariant {
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86_400_000,
  );
  return INTRO_VARIANTS[dayOfYear % INTRO_VARIANTS.length];
}

const VARIANT_LABEL: Record<StadiumVariant, string> = {
  night: "Malam pertandingan — lampu sorot",
  dusk: "Senja di stadion",
  rain: "Hujan di bawah lampu",
};

type Phase = "black" | "logo" | "stadium" | "title";

/** Durasi tiap fase (ms). Total 6.000 ms. */
export const INTRO_PHASE_MS: Record<Phase, number> = {
  black: 900,
  logo: 1500,
  stadium: 2200,
  title: 1400,
};

export const INTRO_TOTAL_MS = Object.values(INTRO_PHASE_MS).reduce(
  (a, b) => a + b,
  0,
);

/**
 * Siluet pemain memasuki lapangan — proporsi manusia nyata (kepala
 * ~1/7,5 tinggi badan), pose lari, bayangan panjang di rumput.
 * Dari kejauhan melawan lampu sorot, pemain asli di foto stadion pun
 * tampak sebagai siluet gelap — itu yang ditiru di sini, bukan kartun.
 */
function PlayerSilhouette({ x, delay }: { x: number; delay: number }) {
  return (
    <svg
      aria-hidden
      className="cl-intro-player"
      style={{ left: `${x}%`, animationDelay: `${delay}ms` }}
      viewBox="0 0 48 96"
      width="40"
      height="80"
    >
      {/* bayangan panjang di rumput */}
      <ellipse cx="26" cy="92" rx="16" ry="3" fill="rgba(0,0,0,0.45)" />
      {/* kepala */}
      <circle cx="24" cy="7" r="4.6" fill="currentColor" />
      {/* torso (jersey) */}
      <path d="M19 13 h10 l2.5 24 -4 1.5 -7 0 -4 -1.5 z" fill="currentColor" />
      {/* lengan belakang */}
      <path d="M19.5 15 l-7 9 -2.5 9 3.2 1.2 4 -8.5 4 -6.5 z" fill="currentColor" />
      {/* lengan depan */}
      <path d="M28.5 15 l8 7 3.5 8 -3 1.6 -5 -7.5 -5 -5.5 z" fill="currentColor" />
      {/* celana pendek */}
      <path d="M18.5 37 h11 l1.5 11 -5.5 1 -1.5 -6 -2.5 0 -1.5 6 -5.5 -1 z" fill="currentColor" />
      {/* kaki depan (menapak) */}
      <path d="M21 48 l-1 20 -4.5 22 5 1.5 5 -21 1.5 -20 z" fill="currentColor" />
      {/* kaki belakang (menendang ke belakang) */}
      <path d="M27 48 l6 16 9 12 -3.5 4 -10 -12 -5 -16 z" fill="currentColor" />
      {/* sepatu */}
      <path d="M14.5 90 l8 1.5 1 3 -9.5 0.5 z" fill="currentColor" />
      <path d="M36 78 l7 4 1 3.5 -8 -1.5 z" fill="currentColor" />
    </svg>
  );
}

export default function Intro({
  onDone,
  variant,
}: {
  onDone: () => void;
  /** Untuk test: paksa varian tertentu. Default: rotasi harian. */
  variant?: StadiumVariant;
}) {
  const [phase, setPhase] = useState<Phase>("black");
  const [activeVariant] = useState<StadiumVariant>(
    () => variant ?? variantForDate(new Date()),
  );
  const doneRef = useRef(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    markIntroSeen();
    onDone();
  }, [onDone]);

  useEffect(() => {
    const timers: number[] = [];
    let t = 0;
    (Object.keys(INTRO_PHASE_MS) as Phase[]).forEach((p, i) => {
      if (i === 0) return; // fase "black" sudah aktif
      t += INTRO_PHASE_MS[(Object.keys(INTRO_PHASE_MS) as Phase[])[i - 1]];
      timers.push(window.setTimeout(() => setPhase(p), t));
    });
    timers.push(window.setTimeout(finish, INTRO_TOTAL_MS));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [finish]);

  // Escape juga melewati intro.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  return (
    <div
      className={`cl-intro cl-intro-${activeVariant}`}
      role="region"
      aria-label={`Intro COACHLINE — ${VARIANT_LABEL[activeVariant]}`}
      data-testid="intro"
      data-phase={phase}
      data-variant={activeVariant}
    >
      {/* Lampu sorot + tribun + lapangan (CSS/SVG murni) */}
      <div aria-hidden className="cl-intro-scene">
        <div className="cl-intro-sky" />
        <div className="cl-intro-flare cl-intro-flare-left" />
        <div className="cl-intro-flare cl-intro-flare-right" />
        <div className="cl-intro-floodlight cl-intro-floodlight-left" />
        <div className="cl-intro-floodlight cl-intro-floodlight-right" />
        <div className="cl-intro-stands" />
        <div className="cl-intro-crowd" />
        <div className="cl-intro-crowd-b" />
        <div className="cl-intro-hoardings" />
        <div className="cl-intro-pitch" />
        <div className="cl-intro-rain" />
        <PlayerSilhouette x={22} delay={150} />
        <PlayerSilhouette x={46} delay={450} />
        <PlayerSilhouette x={68} delay={750} />
      </div>
      {/* Grain film + vignette — menghilangkan kesan flat */}
      <div aria-hidden className="cl-grain" />
      <div aria-hidden className="cl-vignette" />

      {/* Sorakan visual — kilat kamera penonton (bokeh), bukan bintang kartun */}
      {phase === "stadium" || phase === "title" ? (
        <div aria-hidden className="cl-intro-cheer">
          <span className="cl-intro-flash" />
          <span className="cl-intro-flash" />
          <span className="cl-intro-flash" />
          <span className="cl-intro-flash" />
          <span className="cl-intro-flash" />
          <span className="cl-intro-flash" />
        </div>
      ) : null}

      {/* Logo COACHLINE */}
      <div
        className={`cl-intro-logo ${phase === "black" ? "cl-intro-hidden" : ""}`}
      >
        <div className="cl-intro-mark" aria-hidden>
          <span className="cl-intro-mark-line" />
          <span className="cl-intro-mark-circle" />
          <span className="cl-intro-mark-letters">CL</span>
        </div>
        <p className="cl-intro-name">
          Coach<span>line</span>
        </p>
        {phase === "title" ? (
          <p className="cl-intro-tagline">
            Real Football Manager · Musim 2026/27
          </p>
        ) : null}
      </div>

      {/* Skip — selalu terlihat, di semua fase */}
      <button
        type="button"
        className="cl-intro-skip"
        data-testid="skip-intro"
        onClick={finish}
      >
        Lewati Intro →
      </button>
      <p className="cl-intro-variant-label">{VARIANT_LABEL[activeVariant]}</p>
    </div>
  );
}
