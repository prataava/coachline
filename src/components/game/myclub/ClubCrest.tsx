// COACHLINE Phase 3 — Logo klub ORIGINAL (My Club).
// Logo dibuat dari editor bentuk + pola + warna + inisial — 100%
// original, BUKAN tiruan crest klub nyata mana pun. Tidak ada aset
// eksternal, tidak ada gambar klub nyata.
"use client";

import { useId } from "react";
import type { ClubCrest, CrestShape, KitColors } from "@/lib/game/myclub-store";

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

function patternId(shape: string, pattern: string, uid: string): string {
  // ID unik per instance (useId) — dulu `crest-<shape>-<pattern>` bertabrakan
  // bila dua crest sama bentuk/pola tampil di satu halaman (B1-B).
  return `crest-${uid}-${shape}-${pattern}`;
}

/** SVG logo klub original dari bentuk/pola/warna/inisial. */
export function ClubCrestSvg({
  crest,
  size = 120,
  testId,
}: {
  crest: ClubCrest;
  size?: number;
  testId?: string;
}) {
  const shape = SHAPE_PATHS[crest.shape];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pid = patternId(crest.shape, crest.pattern, uid);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Logo klub ${crest.initials} (original, dibuat di editor)`}
      data-testid={testId}
    >
      <defs>
        <clipPath id={pid}>
          <path d={shape.inner} />
        </clipPath>
      </defs>
      {/* Bidang dasar */}
      <path d={shape.outline} fill={crest.primary} stroke={crest.accent} strokeWidth="3" />
      <g clipPath={`url(#${pid})`}>
        {crest.pattern === "stripes" && (
          <>
            <rect x="25" y="0" width="12" height="100" fill={crest.secondary} />
            <rect x="63" y="0" width="12" height="100" fill={crest.secondary} />
          </>
        )}
        {crest.pattern === "halves" && (
          <rect x="0" y="50" width="100" height="50" fill={crest.secondary} />
        )}
        {crest.pattern === "chevron" && (
          <path d="M0 62 L50 30 L100 62 L100 78 L50 46 L0 78 Z" fill={crest.secondary} />
        )}
        {/* Garis dalam */}
        <path d={shape.inner} fill="none" stroke={crest.accent} strokeWidth="1.5" opacity="0.7" />
      </g>
      {/* Inisial */}
      <text
        x="50"
        y={crest.shape === "diamond" ? 58 : 60}
        textAnchor="middle"
        fontSize={crest.initials.length > 2 ? 22 : 28}
        fontWeight="900"
        fill={crest.secondary === crest.primary ? "#ffffff" : crest.secondary}
        stroke={crest.primary}
        strokeWidth="0.5"
        fontFamily="system-ui, sans-serif"
      >
        {crest.initials}
      </text>
    </svg>
  );
}

/** Preview kit (kaus) home/away dari warna yang dipilih. */
export function KitPreview({
  kit,
  which,
  testId,
}: {
  kit: KitColors;
  which: "home" | "away";
  testId?: string;
}) {
  const primary = which === "home" ? kit.homePrimary : kit.awayPrimary;
  const secondary = which === "home" ? kit.homeSecondary : kit.awaySecondary;
  return (
    <svg
      width="120"
      height="110"
      viewBox="0 0 120 110"
      role="img"
      aria-label={`Kit ${which === "home" ? "kandang" : "tandang"}`}
      data-testid={testId}
    >
      <path
        d="M35 12 L55 22 L65 22 L85 12 L108 28 L96 52 L84 46 V100 H36 V46 L24 52 L12 28 Z"
        fill={primary}
        stroke={secondary}
        strokeWidth="3"
      />
      {/* Garis kerah + lengan */}
      <path d="M55 22 L60 30 L65 22" fill="none" stroke={secondary} strokeWidth="2.5" />
      <rect x="36" y="46" width="48" height="6" fill={secondary} opacity="0.85" />
      <rect x="36" y="58" width="48" height="3" fill={secondary} opacity="0.5" />
    </svg>
  );
}
