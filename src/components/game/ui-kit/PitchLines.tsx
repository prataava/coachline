// COACHLINE — Wave B2-F: garis lapangan lengkap sebagai overlay SVG.
// Dua orientasi: "vertical" (panjang lapangan vertikal — layar line-up
// Quick Play, slot y = panjang) dan "horizontal" (panjang horizontal —
// Watch Match / arena, x = panjang 105 m, y = lebar 68 m).
// Garis: touchline, garis tengah, lingkaran tengah + titik, kotak penalti,
// kotak 6 yard, titik penalti + busur, gawang, busur sudut.
//
// KONTRAK FIT (Rombak Total, Agen 2): SVG ini mengisi 100% wrapper-nya
// (absolute inset-0, width/height 100%) dan TIDAK PERNAH meluber keluar
// wrapper. Rasio aspek dijaga oleh WRAPPER-nya — semua pemakai lapangan
// (PitchCanvas/DirectPitchCanvas fit, ClassicMatchArena) mengunci
// wrapper ke rasio 105:68 (atau 68:105 untuk vertikal), jadi
// preserveAspectRatio="none" di sini merender proporsi benar, bukan
// distorsi. Jangan pakai komponen ini di wrapper tanpa rasio terkunci
// bila garis harus proporsional; bila ragu, bungkus dengan aspect-ratio
// 105/68 (atau 68/105).
"use client";

import React from "react";

const STROKE = "rgba(255,255,255,0.55)";

const SVG_STYLE: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  maxWidth: "100%",
  maxHeight: "100%",
  display: "block",
  pointerEvents: "none",
};

function VerticalPitch() {
  // viewBox 68 (lebar) x 105 (panjang). Gawang di atas (y=0) dan bawah.
  return (
    <svg
      className="gk-pitch-lines"
      viewBox="0 0 68 105"
      preserveAspectRatio="none"
      style={SVG_STYLE}
      aria-hidden="true"
      data-testid="pitch-lines"
    >
      <rect x="1" y="1" width="66" height="103" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <line x1="1" y1="52.5" x2="67" y2="52.5" stroke={STROKE} strokeWidth="0.6" />
      <circle cx="34" cy="52.5" r="9.15" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <circle cx="34" cy="52.5" r="0.7" fill={STROKE} />
      {/* Kotak penalti atas + bawah */}
      <rect x="14" y="1" width="40" height="16.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <rect x="14" y="87.5" width="40" height="16.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Kotak 6 yard */}
      <rect x="24" y="1" width="20" height="5.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <rect x="24" y="98.5" width="20" height="5.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Titik penalti + busur */}
      <circle cx="34" cy="11" r="0.7" fill={STROKE} />
      <circle cx="34" cy="94" r="0.7" fill={STROKE} />
      <path d="M 26 17.5 A 9.15 9.15 0 0 0 42 17.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 26 87.5 A 9.15 9.15 0 0 1 42 87.5" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Gawang */}
      <rect x="28.5" y="0" width="11" height="2" fill="none" stroke={STROKE} strokeWidth="0.8" />
      <rect x="28.5" y="103" width="11" height="2" fill="none" stroke={STROKE} strokeWidth="0.8" />
      {/* Busur sudut */}
      <path d="M 1 4 A 3 3 0 0 0 4 1" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 67 4 A 3 3 0 0 1 64 1" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 1 101 A 3 3 0 0 1 4 104" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 67 101 A 3 3 0 0 0 64 104" fill="none" stroke={STROKE} strokeWidth="0.6" />
    </svg>
  );
}

function HorizontalPitch() {
  // viewBox 105 (panjang) x 68 (lebar). Gawang di kiri (x=0) dan kanan.
  return (
    <svg
      className="gk-pitch-lines"
      viewBox="0 0 105 68"
      preserveAspectRatio="none"
      style={SVG_STYLE}
      aria-hidden="true"
      data-testid="pitch-lines"
    >
      <rect x="1" y="1" width="103" height="66" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <line x1="52.5" y1="1" x2="52.5" y2="67" stroke={STROKE} strokeWidth="0.6" />
      <circle cx="52.5" cy="34" r="9.15" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <circle cx="52.5" cy="34" r="0.7" fill={STROKE} />
      {/* Kotak penalti kiri + kanan */}
      <rect x="1" y="14" width="16.5" height="40" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <rect x="87.5" y="14" width="16.5" height="40" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Kotak 6 yard */}
      <rect x="1" y="24" width="5.5" height="20" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <rect x="98.5" y="24" width="5.5" height="20" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Titik penalti + busur */}
      <circle cx="11" cy="34" r="0.7" fill={STROKE} />
      <circle cx="94" cy="34" r="0.7" fill={STROKE} />
      <path d="M 17.5 26 A 9.15 9.15 0 0 1 17.5 42" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 87.5 26 A 9.15 9.15 0 0 0 87.5 42" fill="none" stroke={STROKE} strokeWidth="0.6" />
      {/* Gawang */}
      <rect x="0" y="28.5" width="2" height="11" fill="none" stroke={STROKE} strokeWidth="0.8" />
      <rect x="103" y="28.5" width="2" height="11" fill="none" stroke={STROKE} strokeWidth="0.8" />
      {/* Busur sudut */}
      <path d="M 4 1 A 3 3 0 0 0 1 4" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 101 1 A 3 3 0 0 1 104 4" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 4 67 A 3 3 0 0 1 1 64" fill="none" stroke={STROKE} strokeWidth="0.6" />
      <path d="M 101 67 A 3 3 0 0 0 104 64" fill="none" stroke={STROKE} strokeWidth="0.6" />
    </svg>
  );
}

export function PitchLines({
  orientation = "horizontal",
}: {
  orientation?: "vertical" | "horizontal";
}) {
  return orientation === "vertical" ? <VerticalPitch /> : <HorizontalPitch />;
}

// ---------------------------------------------------------------------------
// Fit token (Rombak Total, Agen TA): token pemain + label nama TIDAK BOLEH
// terpotong tepi lapangan. Slot dasar memakai koordinat 0–100 di seluruh
// bentang lapangan, sementara token punya diameter nyata (24–40px) dan
// label nama di bawah/atasnya — token di slot 3% atau 97% akan keluar
// dari kanvas (overflow-hidden) bila dipetakan 1:1. Karena itu posisi
// tampilan dipetakan ke dalam inset aman 10–90% (PITCH_TOKEN_INSET):
// token + label selalu utuh di 844×390 / 390×844 / 1280×800.
// pitchBaseCoord adalah invers persis pitchDisplayCoord (dipakai drag).
// ---------------------------------------------------------------------------

/** Inset aman (%) dari tiap tepi lapangan untuk pusat token. */
export const PITCH_TOKEN_INSET = 10;

export function pitchDisplayCoord(value: number): number {
  const v = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
  return PITCH_TOKEN_INSET + (v / 100) * (100 - PITCH_TOKEN_INSET * 2);
}

export function pitchBaseCoord(display: number): number {
  const d = Number.isFinite(display)
    ? Math.min(100, Math.max(0, display))
    : 50;
  return ((d - PITCH_TOKEN_INSET) / (100 - PITCH_TOKEN_INSET * 2)) * 100;
}

/** Label nama di ATAS token bila token di paruh bawah lapangan —
//  supaya label tidak keluar dari tepi bawah; di paruh atas, di bawah. */
export function pitchLabelAbove(displayTop: number): boolean {
  return displayTop > 55;
}
