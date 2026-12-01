// COACHLINE — Wave B2-F: garis lapangan lengkap sebagai overlay SVG.
// Dua orientasi: "vertical" (panjang lapangan vertikal — layar line-up
// Quick Play, slot y = panjang) dan "horizontal" (panjang horizontal —
// Watch Match / arena, x = panjang 105 m, y = lebar 68 m).
// Garis: touchline, garis tengah, lingkaran tengah + titik, kotak penalti,
// kotak 6 yard, titik penalti + busur, gawang, busur sudut.
"use client";

import React from "react";

const STROKE = "rgba(255,255,255,0.55)";

const SVG_STYLE: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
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
