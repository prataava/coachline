// COACHLINE — Coach Mode: modal Team Talk (pre-match & half-time).
//
// Pilihan memetakan langsung ke CoachCommand engine { type: "teamtalk" }:
// calm = +3 stamina semua pemain home; passionate = efek "Demand More"
// 10 menit; demanding = pressing +0,1. Rekomendasi asisten dihitung dari
// skor (lihat recommendTeamTalk) — saran, bukan perintah.
"use client";

import { TEAM_TALKS, recommendTeamTalk } from "@/lib/coach/tweaks";
import type { TeamTalkKind } from "@/lib/coach/tweaks";
import { formatClock } from "@/app/play/types";

interface TeamTalkModalProps {
  open: boolean;
  /** "prematch" = sebelum kick-off; "halftime" = jeda babak. */
  moment: "prematch" | "halftime";
  homeName: string;
  awayName: string;
  score: [number, number];
  /** Ringkasan babak pertama (hanya half-time). */
  summary?: {
    shots: [number, number];
    xG: [number, number];
    possession: [number, number];
    clockSeconds: number;
  };
  onChoose: (kind: TeamTalkKind) => void;
  onSkip: () => void;
}

export default function TeamTalkModal({
  open,
  moment,
  homeName,
  awayName,
  score,
  summary,
  onChoose,
  onSkip,
}: TeamTalkModalProps) {
  if (!open) return null;
  const recommended = recommendTeamTalk(score[0], score[1]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={moment === "halftime" ? "Team talk jeda babak" : "Team talk pra-pertandingan"}
      data-testid="team-talk-modal"
    >
      <div className="w-full max-w-lg rounded-2xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-black">
          {moment === "halftime" ? "Team Talk — Jeda Babak" : "Team Talk — Pra-pertandingan"}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          {homeName} {score[0]} – {score[1]} {awayName}
          {summary ? ` · ${formatClock(summary.clockSeconds)}` : ""}
        </p>

        {summary && (
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-night-700 p-2">
              <dt className="text-xs text-zinc-400">Tembakan</dt>
              <dd className="font-bold">
                {summary.shots[0]} – {summary.shots[1]}
              </dd>
            </div>
            <div className="rounded-xl bg-night-700 p-2">
              <dt className="text-xs text-zinc-400">xG</dt>
              <dd className="font-bold">
                {summary.xG[0].toFixed(2)} – {summary.xG[1].toFixed(2)}
              </dd>
            </div>
            <div className="rounded-xl bg-night-700 p-2">
              <dt className="text-xs text-zinc-400">Penguasaan</dt>
              <dd className="font-bold">
                {summary.possession[0]}% – {summary.possession[1]}%
              </dd>
            </div>
          </dl>
        )}

        <p className="mt-3 text-sm text-zinc-300">
          Saran asisten:{" "}
          <strong>
            {TEAM_TALKS.find((t) => t.kind === recommended)?.label}
          </strong>{" "}
          {moment === "halftime"
            ? score[0] < score[1]
              ? "— tim tertinggal, tuntut reaksi."
              : score[0] - score[1] >= 2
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
      </div>
    </div>
  );
}
