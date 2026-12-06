// COACHLINE — Direct Play: bar atas + scoreboard kaca gabungan
// (Rombak Total, Agen M; mengikuti konsep matchday-glas).
//
// SATU baris kaca: merek + crest prosedural & nama kedua tim + skor
// besar + jam/fase + Jeda + Keluar. Nama tim TIDAK di-truncate —
// dibiarkan membungkus dua baris supaya "Al-Hilal" (cacat D4) tampil
// utuh di portrait 390. Skor memakai .cl-score-bump (kontrak motion
// Agen A): key berubah tiap skor berubah sehingga animasi terpicu ulang.
// Crest memakai ClubCrest prosedural kita — BUKAN logo asli.
"use client";

import { ClubCrest } from "@/components/game/identity";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import { CL_TOPBAR, glassTopbarStyle } from "@/components/matchday/glass";

export default function DirectScoreboard({
  homeName,
  awayName,
  score,
  clock,
  phaseLabel,
  paused,
  disabled,
  onTogglePause,
  onExit,
}: {
  homeName: string;
  awayName: string;
  /** Skor [kandang, tandang] dari engine. */
  score: [number, number];
  /** Jam laga terformat ("45:00"). */
  clock: string;
  /** Label fase ("Berlangsung", "Jeda", ...). */
  phaseLabel: string;
  paused: boolean;
  disabled?: boolean;
  onTogglePause: () => void;
  /** Membuka konfirmasi keluar laga. */
  onExit: () => void;
}) {
  const homeC = clubColours(homeName);
  const awayC = clubColours(awayName);
  const homeS = clubCrestStyle(homeName);
  const awayS = clubCrestStyle(awayName);
  const scoreKey = `${score[0]}-${score[1]}`;

  return (
    <div
      className={`${CL_TOPBAR} flex items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4`}
      style={glassTopbarStyle}
      data-testid="direct-scoreboard"
    >
      <p className="hidden shrink-0 text-sm font-black tracking-wide text-white md:block">
        COACHLINE
      </p>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ClubCrest
          name={homeName}
          primary={homeC.primary}
          secondary={homeC.secondary}
          shape={homeS.shape}
          pattern={homeS.pattern}
          size={30}
        />
        <p className="min-w-0 flex-1 break-words text-sm font-black leading-tight text-white">
          {homeName}
        </p>
      </div>
      <div className="shrink-0 text-center">
        <p
          key={scoreKey}
          className="cl-score-bump text-2xl font-black tabular-nums text-white sm:text-3xl"
          data-testid="direct-score"
        >
          {score[0]} – {score[1]}
        </p>
        <p
          className="text-[11px] font-bold tabular-nums text-white sm:text-xs"
          data-testid="direct-clock"
        >
          {clock} · {phaseLabel}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <p className="min-w-0 flex-1 break-words text-right text-sm font-black leading-tight text-white">
          {awayName}
        </p>
        <ClubCrest
          name={awayName}
          primary={awayC.primary}
          secondary={awayC.secondary}
          shape={awayS.shape}
          pattern={awayS.pattern}
          size={30}
        />
      </div>
      <button
        type="button"
        onClick={onTogglePause}
        disabled={disabled}
        data-testid="direct-pause-top"
        className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-[#052e16] disabled:opacity-40 sm:text-sm"
        style={{ background: "var(--cl-accent, #22c55e)" }}
      >
        {paused ? "Lanjutkan" : "Jeda"}
      </button>
      <button
        type="button"
        onClick={onExit}
        aria-label="Keluar dari laga"
        data-testid="direct-exit-top"
        className="cl-press shrink-0 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-sm font-bold text-zinc-200"
      >
        ✕
      </button>
    </div>
  );
}
