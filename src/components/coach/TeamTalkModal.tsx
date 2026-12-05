// COACHLINE — Coach Mode: Team Talk (pre-match & half-time).
//
// Pilihan memetakan langsung ke CoachCommand engine { type: "teamtalk" }:
// calm = +3 stamina semua pemain home; passionate = efek "Demand More"
// 10 menit; demanding = pressing +0,1. Rekomendasi asisten dihitung dari
// skor (lihat recommendTeamTalk) — saran, bukan perintah.
//
// Wave B2-D: panel SAMPING kanan (GameModal variant="side", pola FM26/27)
// — lapangan tetap terlihat di kiri, bukan modal tengah yang menutupi
// laga. Ringkasan memakai formatPossession (terjaga di awal laga), dan
// panel kondisi pemain memakai stamina live nyata dari engine.
"use client";

import { TEAM_TALKS, recommendTeamTalk } from "@/lib/coach/tweaks";
import type { TeamTalkKind } from "@/lib/coach/tweaks";
import { formatClock } from "@/app/play/types";
import { formatPossession } from "@/lib/game/format";
import { GameModal } from "@/components/game/ui-kit";
import type { PlayerState } from "@/lib/engine/live/types";

interface TeamTalkModalProps {
  open: boolean;
  /** "prematch" = sebelum kick-off; "halftime" = jeda babak. */
  moment: "prematch" | "halftime";
  homeName: string;
  awayName: string;
  score: [number, number];
  /**
   * Sisi tim pengguna (0 = kandang, 1 = tandang). Default 0 — asumsi lama
   * bahwa tim pengguna selalu kandang. WAJIB diisi 1 bila klub pengguna
   * adalah tim tandang, kalau tidak saran + penjelasan skor terbalik
   * (bug Des 2026: Madrid tandang unggul 2–4 disarankan "Tuntut Lebih —
   * tim tertinggal"). Stamina "tim" juga mengikuti sisi ini.
   */
  userSide?: 0 | 1;
  /** Ringkasan babak pertama (hanya half-time). */
  summary?: {
    shots: [number, number];
    xG: [number, number];
    possession: [number, number];
    clockSeconds: number;
  };
  /** Pemain live (untuk kondisi stamina tim — hanya half-time). */
  livePlayers?: PlayerState[];
  onChoose: (kind: TeamTalkKind) => void;
  onSkip: () => void;
}

export default function TeamTalkModal({
  open,
  moment,
  homeName,
  awayName,
  score,
  userSide = 0,
  summary,
  livePlayers,
  onChoose,
  onSkip,
}: TeamTalkModalProps) {
  // Skor SELALU dibaca dari sisi tim pengguna (bukan selalu kandang).
  const userScore = score[userSide];
  const oppScore = score[userSide === 0 ? 1 : 0];
  const recommended = recommendTeamTalk(userScore, oppScore);
  const homeLive = (livePlayers ?? []).filter((p) => p.team === userSide);
  const avgStamina =
    homeLive.length > 0
      ? homeLive.reduce((a, p) => a + p.stamina, 0) / homeLive.length
      : null;
  const mostTired =
    homeLive.length > 0
      ? [...homeLive].sort((a, b) => a.stamina - b.stamina)[0]
      : null;

  return (
    <GameModal
      open={open}
      onClose={onSkip}
      title={
        moment === "halftime"
          ? "Team Talk — Jeda Babak"
          : "Team Talk — Pra-pertandingan"
      }
      variant="side"
      testId="team-talk-modal"
    >
      <p className="text-sm text-zinc-400">
        {homeName} {score[0]} – {score[1]} {awayName}
        {summary ? ` · ${formatClock(summary.clockSeconds)}` : ""}
      </p>

      {summary && (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-xl bg-white/[0.06] p-2">
            <dt className="text-xs text-zinc-400">Tembakan</dt>
            <dd className="font-bold">
              {summary.shots[0]} – {summary.shots[1]}
            </dd>
          </div>
          <div className="rounded-xl bg-white/[0.06] p-2">
            <dt className="text-xs text-zinc-400">xG</dt>
            <dd className="font-bold">
              {summary.xG[0].toFixed(2)} – {summary.xG[1].toFixed(2)}
            </dd>
          </div>
          <div className="rounded-xl bg-white/[0.06] p-2">
            <dt className="text-xs text-zinc-400">Penguasaan</dt>
            <dd className="font-bold">
              {formatPossession(summary.possession, {
                clockSeconds: summary.clockSeconds,
              })}
            </dd>
          </div>
        </dl>
      )}

      {moment === "halftime" && avgStamina !== null && mostTired && (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <p className="text-sm font-bold">Kondisi pemain</p>
          <p className="mt-1 text-sm text-zinc-300">
            Stamina rata-rata tim {Math.round(avgStamina)} · paling lelah{" "}
            {mostTired.name} ({Math.round(mostTired.stamina)}).
          </p>
        </div>
      )}

      <p className="mt-3 text-sm text-zinc-300">
        Saran asisten:{" "}
        <strong>
          {TEAM_TALKS.find((t) => t.kind === recommended)?.label}
        </strong>{" "}
        {moment === "halftime"
          ? userScore < oppScore
            ? "— tim tertinggal, tuntut reaksi."
            : userScore - oppScore >= 2
              ? "— tim unggul jauh, jaga emosi tetap tenang."
              : "— laga ketat, bakar semangat untuk babak kedua."
          : "— awali laga dengan pesan yang jelas."}
      </p>

      <div className="mt-4 space-y-2">
        {TEAM_TALKS.map((t) => (
          <button
            key={t.kind}
            type="button"
            onClick={() => onChoose(t.kind)}
            data-testid={`team-talk-${t.kind}`}
            className="w-full rounded-xl border border-night-600 bg-night-700 px-4 py-3 text-left hover:border-pitch-500"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-bold">{t.label}</span>
              {t.kind === recommended && (
                <span className="rounded-full bg-pitch-600 px-2 py-0.5 text-xs font-bold text-white">
                  Disarankan
                </span>
              )}
            </span>
            <span className="mt-0.5 block text-sm text-zinc-400">
              {t.description} <span className="text-zinc-500">({t.engineEffect})</span>
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onSkip}
        data-testid="team-talk-skip"
        className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-zinc-400 hover:bg-night-700"
      >
        Lewati tanpa team talk
      </button>
    </GameModal>
  );
}
