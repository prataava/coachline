// COACHLINE shared identity — ClubCrest.
// Crest klub ORIGINAL (SVG) dari nama + warna klub — keyed by colours/initials,
// TIDAK PERNAH meniru crest klub nyata. Bentuk perisai/lingkaran/belah ketupat/
// heksagon + pola + inisial + tekstur halus (garis diagonal + sorotan radial).
// Berbeda dari src/components/game/myclub/ClubCrest.tsx (editor My Club):
// komponen ini menerima nama + warna langsung (dipakai daftar klub, Legends,
// career hub) dan memakai useId agar clipPath/gradient unik per instance
// (tidak bertabrakan bila banyak crest dalam satu halaman).
// Usage:
//   <ClubCrest name="Arsenal" primary="#ef0107" secondary="#ffffff" size={48} />
"use client";

import React from "react";

import { useId } from "react";

export type CrestShape = "shield" | "circle" | "diamond" | "hexagon";
export type CrestPattern = "solid" | "stripes" | "halves" | "chevron";

const SHAPE_PATHS: Record<CrestShape, { outline: string; inner: string }> = {
  shield: {
    outline: "M50 4 L94 16 V54 C94 80 72 94 50 98 C28 94 6 80 6 54 V16 Z",
    inner: "M50 12 L86 22 V54 C86 75 68 87 50 90 C32 87 14 75 14 54 V22 Z",
  },
  circle: {
    outline: "M50 4 A46 46 0 1 1 49.9 4 Z",
    inner: "M50 12 A38 38 0 1 1 49.9 12 Z",
  },
  diamond: {
    outline: "M50 3 L97 50 L50 97 L3 50 Z",
    inner: "M50 14 L86 50 L50 86 L14 50 Z",
  },
  hexagon: {
    outline: "M50 3 L91 26 V74 L50 97 L9 74 V26 Z",
    inner: "M50 13 L82 31 V69 L50 87 L18 69 V31 Z",
  },
};

/** Inisial dari nama klub: 1–3 huruf kapital (huruf pertama 1–2 kata). */
export function clubInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9À-ÿ'’\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  if (words.length === 0) return "FC";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function ClubCrest({
  name,
  primary,
  secondary,
  accent,
  shape = "shield",
  pattern = "solid",
  size = 48,
  testId,
}: {
  name: string;
  primary: string;
  secondary: string;
  accent?: string;
  shape?: CrestShape;
  pattern?: CrestPattern;
  size?: number;
  testId?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clipId = `gk-crest-clip-${uid}`;
  const shineId = `gk-crest-shine-${uid}`;
  const paths = SHAPE_PATHS[shape];
  const initials = clubInitials(name);
  const edge = accent ?? secondary;
  return (
    <svg
      className="gk-crest"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Lambang ${name} (desain original COACHLINE)`}
      data-testid={testId}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={paths.inner} />
        </clipPath>
        <radialGradient id={shineId} cx="35%" cy="25%" r="80%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <path d={paths.outline} fill={primary} stroke={edge} strokeWidth="3" />
      <g clipPath={`url(#${clipId})`}>
        {pattern === "stripes" && (
          <>
            <rect x="25" y="0" width="12" height="100" fill={secondary} />
            <rect x="63" y="0" width="12" height="100" fill={secondary} />
          </>
        )}
        {pattern === "halves" && <rect x="0" y="50" width="100" height="50" fill={secondary} />}
        {pattern === "chevron" && (
          <path d="M0 62 L50 30 L100 62 L100 78 L50 46 L0 78 Z" fill={secondary} />
        )}
        {/* Tekstur halus: garis diagonal samar */}
        <g stroke="#ffffff" strokeWidth="1" opacity="0.08">
          <line x1="-10" y1="110" x2="110" y2="-10" />
          <line x1="-10" y1="90" x2="90" y2="-10" />
          <line x1="10" y1="110" x2="110" y2="10" />
        </g>
        <path d={paths.inner} fill="none" stroke={edge} strokeWidth="1.5" opacity="0.7" />
        <path d={paths.inner} fill={`url(#${shineId})`} />
      </g>
      <text
        x="50"
        y={shape === "diamond" ? 58 : 60}
        textAnchor="middle"
        fontSize={initials.length > 2 ? 22 : 28}
        fontWeight="900"
        fill={secondary === primary ? "#ffffff" : secondary}
        stroke={primary}
        strokeWidth="0.5"
        fontFamily="system-ui, sans-serif"
      >
        {initials}
      </text>
    </svg>
  );
}
