// COACHLINE — Panel adu penalti (Batch B4).
//
// Ditampilkan match shell HANYA saat phase === "penalties": skor penalti,
// ronde, nama penendang aktif + daftar tendangan — semuanya dari
// MatchState.shootout (diisi getState dari m.shootout). Dirender dalam
// alur normal halaman (bukan overlay absolut) supaya tidak pernah
// menutupi tombol Keluar / kontrol di bawah lapangan.
"use client";

import type { MatchState } from "@/lib/engine/live/types";

export interface ShootoutPanelProps {
  state: MatchState | null;
  homeName: string;
  awayName: string;
}

function kickMark(result: string): string {
  if (result === "goal") return "✓";
  if (result === "save" || result === "miss") return "✗";
  return "•";
}

function kickLabel(result: string): string {
  if (result === "goal") return "Gol";
  if (result === "save") return "Diselamatkan";
  if (result === "miss") return "Meleset";
  return "Menunggu";
}

export default function ShootoutPanel({ state, homeName, awayName }: ShootoutPanelProps) {
  const so = state?.phase === "penalties" ? state.shootout : null;
  if (!so) return null;

  const nameById = new Map(state!.players.map((p) => [p.id, p.name]));
  const shooterName = (id: string) => nameById.get(id) ?? "Penendang";
  const currentName =
    so.currentShooterName ??
    (so.currentShooterId ? shooterName(so.currentShooterId) : null);

  return (
    <div
      data-testid="shootout-panel"
      className="mt-4 rounded-2xl border border-amber-500/50 bg-amber-900/20 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold tracking-widest text-amber-200">
          ADU PENALTI · RONDE {so.round}
          {so.round > 5 ? " · SUDDEN DEATH" : ""}
        </p>
        <p className="text-xs text-amber-100/70">
          {so.stage === "setup"
            ? "Penendang menuju titik putih…"
            : so.stage === "kick"
              ? "Tendangan berlangsung…"
              : "Adu penalti selesai"}
        </p>
      </div>
      <p className="mt-2 text-center text-2xl font-black tabular-nums text-white">
        {homeName} {so.score[0]} – {so.score[1]} {awayName}
      </p>
      {currentName && so.stage !== "done" && (
        <p className="mt-1 text-center text-sm text-amber-100">
          Penendang: <span className="font-bold text-white">{currentName}</span>{" "}
          <span className="text-amber-100/70">
            ({so.currentTeam === 0 ? homeName : awayName})
          </span>
        </p>
      )}
      {so.kicks.length > 0 && (
        <ol className="mt-3 space-y-1 text-sm">
          {so.kicks.map((k, i) => (
            <li key={`${k.team}-${k.shooterId}-${i}`} className="flex items-center gap-2 text-zinc-200">
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                  k.result === "goal"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : k.result === "pending"
                      ? "bg-white/10 text-zinc-300"
                      : "bg-red-500/20 text-red-300"
                }`}
                aria-label={kickLabel(k.result)}
              >
                {kickMark(k.result)}
              </span>
              <span className="min-w-0 truncate">
                {shooterName(k.shooterId)}{" "}
                <span className="text-zinc-400">
                  ({k.team === 0 ? homeName : awayName}) — {kickLabel(k.result)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-amber-100/60">
        Skor laga mengikuti adu penalti; pemenang ditentukan setelah salah satu
        tim unggul di akhir ronde.
      </p>
    </div>
  );
}
