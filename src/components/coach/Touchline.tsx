// COACHLINE — Coach Mode: Touchline.
//
// Karakter pelatih di technical area memakai CoachAvatar (Three.js
// prosedural, Phase 1, Wave B1-C: framing kepala-bahu) dengan manajer
// karier bila ada, atau manajer default bila Quick Match tanpa karier.
// Reaksi berasal dari kejadian terakhir pertandingan (gol, kartu, peluang,
// pergantian) dan ditampilkan sebagai keterangan + gerakan wadah (bukan
// pose 3D baru — CoachAvatar tidak mengekspos pose; itu batas jujur
// komponen ini).
//
// WebGL diguard: bila perangkat tidak mendukung WebGL, tampil kartu
// statis (inisial + nama) agar halaman tidak error.
"use client";

import { useEffect, useState } from "react";
import "@/components/coach/legacy-glass.css";
import dynamic from "next/dynamic";
import type { Manager } from "@/lib/data/types";
import { loadCareer } from "@/lib/store/career-store";
import type { MatchEvent } from "@/lib/engine/live/types";

const CoachAvatar = dynamic(() => import("@/components/CoachAvatar"), {
  ssr: false,
});

const DEFAULT_MANAGER: Pick<
  Manager,
  "skinTone" | "hairStyle" | "hairColor" | "outfit" | "heightCm" | "build"
> & { name: string } = {
  name: "Pelatih",
  skinTone: "#c98f5f",
  hairStyle: "Pendek",
  hairColor: "#171412",
  outfit: "matchday",
  heightCm: 178,
  build: "Rata-rata",
};

export type TouchlineReaction =
  | "watching"
  | "celebrating"
  | "protesting"
  | "instructing"
  | "substituting";

const REACTION_TEXT: Record<TouchlineReaction, string> = {
  watching: "Mengamati pertandingan dari technical area.",
  celebrating: "Merayakan gol di pinggir lapangan!",
  protesting: "Memprotes keputusan wasit.",
  instructing: "Memberi instruksi — ada peluang emas!",
  substituting: "Mengatur pergantian pemain.",
};

const REACTION_CLASS: Record<TouchlineReaction, string> = {
  watching: "",
  celebrating: "animate-bounce",
  protesting: "animate-pulse",
  instructing: "animate-pulse",
  substituting: "",
};

/**
 * Reaksi dari kejadian terakhir (dalam 90 detik sim terakhir).
 * Kartu kuning/merah untuk tim home = protes; gol home = selebrasi;
 * tembakan home = instruksi; pergantian home = mengatur pergantian.
 */
export function reactionFromEvents(
  events: MatchEvent[],
  clockSeconds: number,
): TouchlineReaction {
  const recent = [...events]
    .reverse()
    .find((e) => clockSeconds - (e.minute * 60 + e.second) <= 90);
  if (!recent) return "watching";
  if (recent.type === "goal" && recent.team === 0) return "celebrating";
  if (
    (recent.type === "yellow" || recent.type === "red") &&
    recent.team === 0
  )
    return "protesting";
  if (recent.type === "shot" && recent.team === 0) return "instructing";
  if (recent.type === "substitution" && recent.team === 0)
    return "substituting";
  return "watching";
}

function webglAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return !!(
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl")
    );
  } catch {
    return false;
  }
}

export default function Touchline({
  events,
  clockSeconds,
}: {
  events: MatchEvent[];
  clockSeconds: number;
}) {
  const [manager, setManager] = useState<
    (Pick<
      Manager,
      "skinTone" | "hairStyle" | "hairColor" | "outfit" | "heightCm" | "build"
    > & { name: string }) | null
  >(null);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    setWebgl(webglAvailable());
    try {
      const career = loadCareer();
      if (career?.manager) {
        setManager({ ...career.manager, name: career.manager.name });
      } else {
        setManager(DEFAULT_MANAGER);
      }
    } catch {
      setManager(DEFAULT_MANAGER);
    }
  }, []);

  const reaction = reactionFromEvents(events, clockSeconds);

  return (
    <div
      className="cl-glass-card cl-glass-scope"
      data-testid="touchline"
    >
      <h2 className="font-bold">Touchline — Technical Area</h2>
      {manager && webgl ? (
        <div className="mt-2 h-[232px] overflow-hidden rounded-xl">
          <div className={`${REACTION_CLASS[reaction]} h-full`}>
            <CoachAvatar
              manager={manager}
              quality="medium"
              framing="bust"
              showCaption={false}
              className="h-full w-full"
            />
          </div>
        </div>
      ) : (
        <div className="mt-2 flex h-[232px] flex-col items-center justify-center rounded-xl bg-night-700">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-pitch-600 text-2xl font-black text-white">
            {(manager?.name ?? "P").charAt(0)}
          </span>
          <p className="mt-2 font-bold">{manager?.name ?? "Pelatih"}</p>
          <p className="text-xs text-zinc-500">
            Avatar 3D tidak tersedia (WebGL tidak didukung perangkat ini).
          </p>
        </div>
      )}
      <p className="mt-2 text-sm" data-testid="touchline-reaction">
        <strong>{manager?.name ?? "Pelatih"}:</strong> {REACTION_TEXT[reaction]}
      </p>
      <p className="mt-1 text-xs text-zinc-500">
        Reaksi mengikuti kejadian terakhir di lapangan. Avatar 3D prosedural
        (bukan foto asli).
      </p>
    </div>
  );
}
