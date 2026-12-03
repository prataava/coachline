// COACHLINE — Matchday: HUD siaran (Wave B2-D).
// Bilah skor atas ala siaran FM (V01/V07/V10): crest + nama kedua tim,
// skor besar di tengah, jam + fase di bawahnya, lalu baris info laga.
// Crest original dari nama klub (clubColours + clubCrestStyle) — bukan
// aset klub nyata. Dipakai kedua match shell (Coach Mode + Direct Play).
"use client";

import type { ReactNode } from "react";
import { ClubCrest } from "@/components/game/identity";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";

export function MatchHud({
  homeName,
  awayName,
  score,
  clock,
  phaseLabel,
  meta,
  homeTag = "Kandang",
  awayTag = "Tandang",
  scoreTestId,
  clockTestId,
  children,
}: {
  homeName: string;
  awayName: string;
  score: [number, number];
  clock: string;
  phaseLabel: string;
  /** Satu baris info: stadion · cuaca · kesulitan · durasi · mode. */
  meta: string;
  homeTag?: string;
  awayTag?: string;
  scoreTestId?: string;
  clockTestId?: string;
  /** Baris tambahan (mis. filosofi lawan). */
  children?: ReactNode;
}) {
  const homeC = clubColours(homeName);
  const awayC = clubColours(awayName);
  const homeS = clubCrestStyle(homeName);
  const awayS = clubCrestStyle(awayName);
  return (
    // Sticky: skor + jam harus tetap terlihat saat pengguna menggulir ke
    // lapangan / panel pelatih — sebelumnya header menggulir pergi
    // sehingga skor "tertinggal" dari layar saat gol / replay muncul.
    <div className="sticky top-0 z-30 rounded-2xl border border-night-600 bg-night-800 p-4 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ClubCrest
            name={homeName}
            primary={homeC.primary}
            secondary={homeC.secondary}
            shape={homeS.shape}
            pattern={homeS.pattern}
            size={44}
          />
          <div className="min-w-0">
            <p className="truncate text-lg font-black">{homeName}</p>
            <p className="text-xs text-zinc-400">{homeTag}</p>
          </div>
        </div>
        <div className="shrink-0 text-center">
          <p
            className="text-4xl font-black tabular-nums"
            data-testid={scoreTestId}
          >
            {score[0]} – {score[1]}
          </p>
          <p
            className="text-sm font-bold tabular-nums"
            data-testid={clockTestId}
          >
            {clock}
          </p>
          <p className="text-xs text-zinc-400">{phaseLabel}</p>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <div className="min-w-0 text-right">
            <p className="truncate text-lg font-black">{awayName}</p>
            <p className="text-xs text-zinc-400">{awayTag}</p>
          </div>
          <ClubCrest
            name={awayName}
            primary={awayC.primary}
            secondary={awayC.secondary}
            shape={awayS.shape}
            pattern={awayS.pattern}
            size={44}
          />
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-zinc-400">{meta}</p>
      {children}
    </div>
  );
}
