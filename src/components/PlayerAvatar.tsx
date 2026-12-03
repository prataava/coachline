// COACHLINE — PlayerAvatar (Impl-3, Wave B1-C rebuild).
//
// Potret pemain kepala-bahu: bila pemain punya FOTO ASLI terverifikasi
// (lihat src/lib/data/player-photos.ts), tampilkan foto itu; bila TIDAK,
// tampilkan SVG prosedural (bukan foto asli pemain) + label jujur
// "Foto belum tersedia — avatar pengganti". Variasi avatar prosedural
// (warna kulit, gaya/warna rambut, nomor) diturunkan deterministik dari
// nama, jadi pemain yang sama selalu tampil sama. Foto wajah asli hanya
// dipakai bila berlisensi; tidak ada foto aksi generik yang dipakai
// sebagai foto pemain tertentu. Label jujur: avatar pengganti, bukan foto
// asli — tanpa klaim "realistis".
//
// Bila file foto belum tersedia di disk / gagal dimuat, jangan biarkan
// <img> rusak — kembali ke avatar prosedural + label.

"use client";

import { useState } from "react";
import type { PositionCode } from "@/lib/data/types";
import { getPlayerPhoto } from "@/lib/data/player-photos";

/** Palet warna kulit (bukan warna kartun terang). */
const SKIN_TONES = [
  { base: "#8d5524", light: "#a06a32", dark: "#5d3a1a" },
  { base: "#c68642", light: "#d99a58", dark: "#8d5524" },
  { base: "#e0ac69", light: "#eec088", dark: "#b07a3f" },
  { base: "#f1c27d", light: "#f7d09a", dark: "#d19a5b" },
  { base: "#ffdbac", light: "#ffe6c4", dark: "#e0ac69" },
  { base: "#a67c52", light: "#bb9168", dark: "#6f4e2e" },
];

const HAIR_COLORS = ["#171412", "#3b2a1e", "#6b4a2f", "#8a6d3b", "#6b7280", "#d6d3d1"];

const POSITION_RING: Record<PositionCode, string> = {
  GK: "#fbbf24",
  DF: "#7dd3fc",
  MF: "#4ade80",
  FW: "#f87171",
};

/** Warna kit per posisi (gelap, senada cincin — bukan neon). */
const POSITION_KIT: Record<PositionCode, { from: string; to: string }> = {
  GK: { from: "#b45309", to: "#78350f" },
  DF: { from: "#0369a1", to: "#0c4a6e" },
  MF: { from: "#15803d", to: "#14532d" },
  FW: { from: "#b91c1c", to: "#7f1d1d" },
};

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function playerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface PlayerAvatarProps {
  name: string;
  /** ID pemain di database — dipakai untuk mencocokkan foto asli (paling tepat). */
  playerId?: string;
  position?: PositionCode;
  /** Diameter dalam px. */
  size?: number;
  /**
   * Tampilkan keterangan di bawah avatar. Bila tidak diisi, otomatis:
   * tampil untuk avatar besar (size >= 48, konteks potret/detail/kartu),
   * sembunyi untuk avatar kecil di daftar padat (tetap ada di title/aria).
   * Keterangan: kredit foto bila ada foto asli, atau
   * "Foto belum tersedia — avatar pengganti" bila tidak ada foto.
   */
  showNote?: boolean;
  /** Nomor punggung di kit; bila tidak diisi, diturunkan dari nama (2–99). */
  number?: number;
}

export default function PlayerAvatar({
  name,
  playerId,
  position,
  size = 56,
  showNote,
  number,
}: PlayerAvatarProps) {
  // Foto asli terverifikasi (bila ada) — bila file gagal dimuat, jatuh
  // kembali ke avatar prosedural + label (jangan biarkan <img> rusak).
  const [imgFailed, setImgFailed] = useState(false);
  const photo = getPlayerPhoto(playerId, name);
  const showPhoto = Boolean(photo) && !imgFailed;
  const showCaption = showNote ?? size >= 48;
  const caption = showPhoto
    ? `Foto asli · ${photo!.credit}`
    : "Foto belum tersedia — avatar pengganti";
  const h = hashName(name);
  const tone = SKIN_TONES[h % SKIN_TONES.length];
  const hairStyle = h % 4; // 0 pendek, 1 buzz, 2 panjang, 3 botak
  const hairColor = HAIR_COLORS[Math.floor(h / 4) % HAIR_COLORS.length];
  const shirtNumber = number ?? ((h % 98) + 2);
  const ring = position ? POSITION_RING[position] : "#4ade80";
  const kit = position ? POSITION_KIT[position] : POSITION_KIT.MF;
  const uid = `pa-${h % 100000}`;
  const showNumber = size >= 48;

  return (
    <span
      className="inline-flex shrink-0 flex-col items-center gap-1"
      title={
        showPhoto
          ? `Foto asli ${name} — ${photo!.credit}`
          : "Foto belum tersedia — avatar pengganti (bukan foto asli pemain)"
      }
    >
      <span
        aria-label={
          showPhoto
            ? `Foto asli ${name}`
            : `Avatar pengganti untuk ${name} (foto belum tersedia, bukan foto asli)`
        }
        role="img"
        className="relative inline-flex items-center justify-center overflow-hidden rounded-full"
        style={{
          width: size,
          height: size,
          boxShadow: `0 2px 8px rgba(0,0,0,0.5)`,
          border: `2px solid ${ring}`,
        }}
      >
        {showPhoto ? (
          <img
            src={photo!.src}
            alt={`Foto asli ${name}`}
            width={size}
            height={size}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            style={{ width: size, height: size, objectFit: "cover", objectPosition: "top", display: "block" }}
          />
        ) : (
          <svg
            viewBox="0 0 120 120"
            width={size}
            height={size}
            aria-hidden="true"
            style={{ display: "block" }}
          >
            <defs>
              <radialGradient id={`${uid}-bg`} cx="50%" cy="32%" r="75%">
                <stop offset="0%" stopColor="#2b3833" />
                <stop offset="100%" stopColor="#121a17" />
              </radialGradient>
              <linearGradient id={`${uid}-skin`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={tone.light} />
                <stop offset="55%" stopColor={tone.base} />
                <stop offset="100%" stopColor={tone.dark} />
              </linearGradient>
              <linearGradient id={`${uid}-kit`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={kit.from} />
                <stop offset="100%" stopColor={kit.to} />
              </linearGradient>
            </defs>

            {/* Latar studio */}
            <rect x="0" y="0" width="120" height="120" fill={`url(#${uid}-bg)`} />

            {/* Bahu + kit */}
            <path
              d="M18 120 C22 92 38 82 60 82 C82 82 98 92 102 120 Z"
              fill={`url(#${uid}-kit)`}
            />
            {/* Kerah kit */}
            <path d="M52 84 L60 94 L68 84 L64 81 L56 81 Z" fill="#f5f5f4" opacity="0.9" />
            {/* Nomor punggung di dada */}
            {showNumber && (
              <text
                x="60"
                y="114"
                textAnchor="middle"
                fontSize="17"
                fontWeight="800"
                fill="#ffffff"
                opacity="0.92"
                fontFamily="system-ui, sans-serif"
              >
                {shirtNumber}
              </text>
            )}

            {/* Leher */}
            <rect x="52" y="66" width="16" height="20" rx="4" fill={tone.dark} />
            <rect x="52" y="66" width="16" height="8" rx="4" fill={tone.base} />

            {/* Telinga */}
            <ellipse cx="38" cy="50" rx="4" ry="7" fill={tone.base} />
            <ellipse cx="82" cy="50" rx="4" ry="7" fill={tone.base} />

            {/* Kepala */}
            <ellipse cx="60" cy="48" rx="22" ry="26" fill={`url(#${uid}-skin)`} />

            {/* Rambut (variasi deterministik) */}
            {hairStyle === 0 && (
              <path
                d="M38 48 C38 26 48 20 60 20 C72 20 82 26 82 48 C82 40 78 32 72 30 C74 36 72 38 70 36 C66 28 54 28 50 36 C48 38 46 36 48 30 C42 32 38 40 38 48 Z"
                fill={hairColor}
              />
            )}
            {hairStyle === 1 && (
              <path
                d="M39 44 C40 27 49 21 60 21 C71 21 80 27 81 44 C78 32 70 28 60 28 C50 28 42 32 39 44 Z"
                fill={hairColor}
              />
            )}
            {hairStyle === 2 && (
              <path
                d="M37 52 C36 26 47 19 60 19 C73 19 84 26 83 52 L83 72 L78 72 L78 46 C76 34 68 30 60 30 C52 30 44 34 42 46 L42 72 L37 72 Z"
                fill={hairColor}
              />
            )}
            {/* hairStyle 3 = botak: tanpa rambut. */}

            {/* Alis */}
            <path d="M46 42 Q51 39 56 42" stroke={hairColor} strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path d="M64 42 Q69 39 74 42" stroke={hairColor} strokeWidth="2.4" fill="none" strokeLinecap="round" />
            {/* Mata */}
            <ellipse cx="51" cy="48" rx="2.6" ry="3.2" fill="#1c1917" />
            <ellipse cx="69" cy="48" rx="2.6" ry="3.2" fill="#1c1917" />
            <circle cx="52" cy="47" r="0.9" fill="#ffffff" opacity="0.85" />
            <circle cx="70" cy="47" r="0.9" fill="#ffffff" opacity="0.85" />
            {/* Hidung */}
            <path d="M60 50 L58 59 Q60 61 62 59" stroke={tone.dark} strokeWidth="1.8" fill="none" strokeLinecap="round" />
            {/* Mulut */}
            <path d="M53 67 Q60 71 67 67" stroke="#7c3f2a" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
        )}
      </span>
      {showCaption && (
        <span className="max-w-[160px] text-center text-[10px] leading-tight text-zinc-500">
          {caption}
        </span>
      )}
    </span>
  );
}
