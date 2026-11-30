// COACHLINE — PlayerAvatar (Impl-3).
//
// Avatar pemain REALISTIS (bukan karikatur/emoji): inisial nama di atas
// gradasi warna kulit netral yang realistis dengan shading lembut,
// cincin posisi, dan label jelas bahwa ini avatar pengganti — BUKAN foto
// asli pemain. Foto wajah asli hanya dipakai bila berlisensi; tidak ada
// yang berlisensi di database saat ini, jadi avatar ini yang dipakai.

import type { PositionCode } from "@/lib/data/types";

/** Palet warna kulit netral realistis (bukan warna kartun terang). */
const SKIN_TONES = [
  { from: "#8d5524", to: "#5d3a1a" },
  { from: "#c68642", to: "#8d5524" },
  { from: "#e0ac69", to: "#b07a3f" },
  { from: "#f1c27d", to: "#d19a5b" },
  { from: "#ffdbac", to: "#e0ac69" },
  { from: "#a67c52", to: "#6f4e2e" },
];

const POSITION_RING: Record<PositionCode, string> = {
  GK: "#fbbf24",
  DF: "#7dd3fc",
  MF: "#4ade80",
  FW: "#f87171",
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
  position?: PositionCode;
  /** Diameter dalam px. */
  size?: number;
  showNote?: boolean;
}

export default function PlayerAvatar({
  name,
  position,
  size = 56,
  showNote = false,
}: PlayerAvatarProps) {
  const tone = SKIN_TONES[hashName(name) % SKIN_TONES.length];
  const ring = position ? POSITION_RING[position] : "#4ade80";
  return (
    <span
      className="inline-flex shrink-0 flex-col items-center gap-1"
      title="Avatar pengganti — bukan foto asli pemain"
    >
      <span
        aria-label={`Avatar pengganti untuk ${name} (bukan foto asli)`}
        role="img"
        className="relative inline-flex items-center justify-center overflow-hidden rounded-full font-bold text-white"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(12, size * 0.34),
          background: `radial-gradient(circle at 32% 28%, ${tone.from} 0%, ${tone.to} 78%)`,
          boxShadow: `inset 0 -${Math.max(2, size * 0.06)}px ${Math.max(4, size * 0.14)}px rgba(0,0,0,0.45), inset 0 ${Math.max(1, size * 0.03)}px ${Math.max(2, size * 0.06)}px rgba(255,255,255,0.25), 0 2px 8px rgba(0,0,0,0.5)`,
          border: `2px solid ${ring}`,
          textShadow: "0 1px 3px rgba(0,0,0,0.6)",
        }}
      >
        {playerInitials(name)}
      </span>
      {showNote && (
        <span className="max-w-[120px] text-center text-[10px] leading-tight text-zinc-500">
          Avatar pengganti, bukan foto asli
        </span>
      )}
    </span>
  );
}
