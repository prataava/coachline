// COACHLINE — Direct Play: panel pergantian (Rombak Total, Agen M;
// mengikuti konsep matchday-glas). Panel ini TIDAK ADA sebelumnya di
// halaman laga direct.
//
// Aksi manual DIDUKUNG engine: applyCoachCommand(match, { type:
// "substitution", payload: { outId, inId } }) — induk memverifikasi ke
// engine (pemain masuk benar-benar di lapangan) sebelum menghitung
// jatah terpakai. Riwayat pergantian dibaca dari state.events engine
// (type "substitution") — termasuk pergantian yang dilakukan AI lawan.
// Daftar cadangan + XI dari skuad nyata (config + loadMatchSquads).
// Stamina hanya tampil untuk pemain yang sedang di lapangan (data
// state.players); cadangan tidak punya stamina live — tidak ditampilkan,
// bukan dikarang.
"use client";

import { useState } from "react";
import type { MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import { GameSelect } from "@/components/game/ui-kit";
import { formatClock } from "@/app/play/types";
import {
  CL_GLASS_CARD,
  CL_SECTION_LABEL,
  glassCardStyle,
  sectionLabelStyle,
} from "@/components/matchday/glass";

export default function DirectSubsPanel({
  state,
  homeXi,
  bench,
  subsUsed,
  maxSubs,
  disabled,
  onSubstitute,
}: {
  state: MatchState | null;
  /** XI kandang saat ini (urut slot formasi). */
  homeXi: Player[];
  /** Cadangan kandang saat ini. */
  bench: Player[];
  subsUsed: number;
  maxSubs: number;
  disabled?: boolean;
  /** Pergantian NYATA (logika + verifikasi engine di induk). */
  onSubstitute: (outId: string, inId: string) => void;
}) {
  const [outId, setOutId] = useState("");
  const [inId, setInId] = useState("");

  const subsLeft = Math.max(0, maxSubs - subsUsed);
  const canSub =
    !disabled && !!state && subsLeft > 0 && outId !== "" && inId !== "" && outId !== inId;

  const outPlayer = homeXi.find((p) => p.id === outId);
  const outStamina = outPlayer
    ? state?.players.find((p) => p.id === outId)?.stamina
    : undefined;

  // Riwayat pergantian dari event engine (kedua tim, terbaru dulu).
  const subEvents = [...(state?.events ?? [])]
    .filter((e) => e.type === "substitution")
    .reverse();

  const applySub = () => {
    if (!canSub) return;
    onSubstitute(outId, inId);
    setOutId("");
    setInId("");
  };

  return (
    <div
      className={`${CL_GLASS_CARD} p-4`}
      style={glassCardStyle}
      data-testid="direct-subs-panel"
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className={CL_SECTION_LABEL} style={sectionLabelStyle}>
          Pergantian
        </p>
        <p className="text-xs font-bold tabular-nums text-white">
          {subsUsed}/{maxSubs} dipakai
        </p>
      </div>

      {subEvents.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm" data-testid="direct-subs-history">
          {subEvents.map((e) => (
            <li key={e.id} className="flex gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5">
              <span className="w-10 shrink-0 font-mono text-xs leading-5 text-zinc-400">
                {formatClock(e.minute * 60 + e.second)}
              </span>
              <span className="text-zinc-200">{e.description}</span>
            </li>
          ))}
        </ul>
      )}

      {subsLeft === 0 ? (
        <p className="mt-3 text-sm text-zinc-400">
          Jatah pergantian habis — tidak ada pergantian tersisa.
        </p>
      ) : !state ? (
        <p className="mt-3 text-sm text-zinc-400">
          Menunggu match engine — pergantian tersedia begitu laga dimulai.
        </p>
      ) : (
        <>
          <div className="mt-3 space-y-3">
            <GameSelect
              label="Keluar"
              options={homeXi.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.detail})`,
              }))}
              value={outId}
              onChange={setOutId}
              testId="direct-sub-out"
            />
            <GameSelect
              label="Masuk"
              options={bench.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.detail})`,
              }))}
              value={inId}
              onChange={setInId}
              testId="direct-sub-in"
            />
          </div>
          {outPlayer && typeof outStamina === "number" && (
            <p className="mt-2 text-xs text-zinc-400">
              Stamina {outPlayer.name}: {Math.round(outStamina)}
            </p>
          )}
          <button
            type="button"
            onClick={applySub}
            disabled={!canSub}
            data-testid="direct-sub-apply"
            className="cl-press mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[#052e16] disabled:opacity-40"
            style={{ background: "var(--cl-accent, #22c55e)" }}
          >
            Buat Pergantian
          </button>
          <p className="mt-2 text-xs text-zinc-500">
            Pergantian dikirim ke match engine dan diverifikasi — pemain
            masuk harus benar-benar tampil di lapangan.
          </p>
        </>
      )}

      {bench.length > 0 && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="text-xs font-bold text-zinc-400">
            Cadangan ({bench.length})
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-zinc-300">
            {bench.map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{p.name}</span>
                <span className="shrink-0 text-zinc-500">{p.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
