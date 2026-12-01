// COACHLINE shared identity — PlayerSilhouette.
// Kartu seni pemain premium (SVG original) untuk tempat yang belum ada foto:
// siluet kepala-bahu dengan kaus warna klub, pencahayaan + bayangan, nomor
// punggung, dan label posisi. Dipakai Legends + daftar skuad (pengganti kartu
// teks polos / pill OVR hijau — cacat audit #4). BUKAN foto pemain nyata dan
// tidak mengklaim sebagai foto. Varian "gold" untuk kartu Legends premium.
// Usage:
//   <PlayerSilhouette name="Pelé" number={10} position="ST"
//     primary="#ffdf00" secondary="#009b3a" variant="gold" />
"use client";

import React from "react";

import { useId } from "react";

export function PlayerSilhouette({
  name,
  number,
  position,
  primary,
  secondary,
  variant = "standard",
  size = 200,
  testId,
}: {
  name?: string;
  number?: number;
  position?: string;
  primary: string;
  secondary: string;
  variant?: "standard" | "gold";
  size?: number;
  testId?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradId = `gk-sil-grad-${uid}`;
  const glowId = `gk-sil-glow-${uid}`;
  const isGold = variant === "gold";
  const bg = isGold ? "#3a2c05" : "#101a15";
  const rim = isGold ? "#e8b93e" : secondary;
  const w = size;
  const h = Math.round(size * 1.25);
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 200 250"
      role="img"
      aria-label={
        name ? `Siluet pemain ${name} (ilustrasi, bukan foto)` : "Siluet pemain (ilustrasi, bukan foto)"
      }
      data-testid={testId}
      style={{ display: "block", borderRadius: 12 }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="28%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <rect width="200" height="250" fill={bg} />
      {/* Sorotan stadion */}
      <rect width="200" height="250" fill={`url(#${glowId})`} />
      <ellipse cx="100" cy="232" rx="72" ry="10" fill="#000000" opacity="0.45" />
      {/* Siluet kepala-bahu */}
      <circle cx="100" cy="82" r="34" fill="#1d2a23" stroke={rim} strokeWidth="2" opacity="0.98" />
      <path
        d="M100 118 C 62 118 44 146 40 196 L40 250 L160 250 L160 196 C 156 146 138 118 100 118 Z"
        fill={`url(#${gradId})`}
        stroke={rim}
        strokeWidth="2"
      />
      {/* Kerah kaus */}
      <path d="M86 122 L100 136 L114 122" fill="none" stroke={rim} strokeWidth="3" />
      {/* Lengan */}
      <path d="M44 160 L58 150 M156 160 L142 150" stroke={rim} strokeWidth="2" opacity="0.7" />
      {/* Nomor punggung */}
      {number !== undefined && (
        <text
          x="100"
          y="205"
          textAnchor="middle"
          fontSize="44"
          fontWeight="900"
          fill="#ffffff"
          opacity="0.92"
          fontFamily="system-ui, sans-serif"
        >
          {number}
        </text>
      )}
      {/* Label posisi */}
      {position ? (
        <g>
          <rect x="78" y="14" width="44" height="20" rx="10" fill={rim} />
          <text
            x="100"
            y="29"
            textAnchor="middle"
            fontSize="13"
            fontWeight="900"
            fill={isGold ? "#241a02" : "#ffffff"}
            fontFamily="system-ui, sans-serif"
          >
            {position}
          </text>
        </g>
      ) : null}
      {/* Nama di bawah */}
      {name ? (
        <text
          x="100"
          y="242"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#ffffff"
          opacity="0.85"
          fontFamily="system-ui, sans-serif"
        >
          {name.toUpperCase()}
        </text>
      ) : null}
    </svg>
  );
}
