// COACHLINE — Classic Match Arena: menjalankan engine live in-page.
//
// Memakai API publik engine saja (createLiveMatch / liveStep / getState).
// Alasan arena in-page (bukan match shell /match/[id]): match shell
// me-rebuild daftar pemain dari getPlayersByClub(clubId) — klub historis
// tidak ada di database modern, sehingga pemain akan disintesis dari ID
// dan nama legenda hilang. Arena ini memakai `config.players` apa adanya,
// jadi nama, posisi, dan atribut estimasi legenda tampil benar.
// Integrasi ke match shell utama menunggu perubahan satu titik di sana
// (hormati `config.players` bila tersedia) — di luar area agen ini.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createLiveMatch, getState, liveStep } from "@/lib/engine/live";
import type { LiveMatch, MatchConfig, MatchState } from "@/lib/engine/live";
import { saveMatchResult } from "@/lib/play/match-store";
import { formatPossession } from "@/lib/game/format";
import { PitchLines } from "@/components/game/ui-kit/PitchLines";
import {
  CL_GLASS_CARD,
  glassCardStyle,
} from "@/components/matchday/glass";

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const PHASE_LABEL: Record<string, string> = {
  prematch: "Pra-pertandingan",
  playing: "Berjalan",
  paused: "Jeda",
  halftime: "Istirahat",
  fulltime: "Selesai",
  extratime: "Extra time",
  penalties: "Adu penalti",
  ended: "Selesai",
};

export default function ClassicMatchArena({
  config,
  matchId,
  onExit,
  onReplay,
}: {
  config: MatchConfig;
  /** ID hasil tersimpan (dibuat parent saat arena dimulai). */
  matchId?: string;
  onExit: () => void;
  /** Mulai ulang Classic Match dari awal (config + matchId baru). */
  onReplay?: () => void;
}) {
  const matchRef = useRef<LiveMatch | null>(null);
  const [state, setState] = useState<MatchState | null>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  /** Hasil sudah tersimpan (idempotent per matchId). */
  const [saved, setSaved] = useState(false);
  const savedRef = useRef(false);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // Buat pertandingan sekali per config (key dari parent memaksa remount).
  useEffect(() => {
    try {
      const m = createLiveMatch(config);
      matchRef.current = m;
      setState(getState(m));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat pertandingan.");
    }
    return () => {
      matchRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const m = matchRef.current;
      if (!m) return;
      try {
        liveStep(m, 100 * speedRef.current);
        const st = getState(m);
        setState(st);
        if (st.phase === "fulltime" || st.phase === "ended") setRunning(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Engine gagal melangkah.");
        setRunning(false);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [running]);

  const finished = state?.phase === "fulltime" || state?.phase === "ended";
  const events = useMemo(() => [...(state?.events ?? [])].slice(-8).reverse(), [state]);

  // L1: simpan hasil Classic Match sekali saat full-time (skor + detail
  // MatchState final) agar bisa ditonton ulang di Watch Match. Idempotent:
  // saveMatchResult menolak duplikat per matchId, dan savedRef menjaga
  // dari penyimpanan ganda di render ini.
  function saveResult(finalState: MatchState): boolean {
    if (!matchId || savedRef.current) return savedRef.current;
    savedRef.current = true;
    saveMatchResult({
      matchId,
      source: "classic",
      homeName: config.home.name,
      awayName: config.away.name,
      score: finalState.score,
      difficulty: config.difficulty,
      durationMinutes: config.durationMinutes,
      stadium: config.stadium,
      weather: config.weather,
      mode: "coach",
      engine: "live",
      playedAt: new Date().toISOString(),
      detail: {
        matchId,
        source: "stored",
        state: finalState,
        capturedAt: new Date().toISOString(),
      },
    });
    setSaved(true);
    return true;
  }

  useEffect(() => {
    if (finished && state) saveResult(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, state, matchId]);

  if (error) {
    return (
      <div className="rounded-2xl border border-red-800 bg-red-950/50 p-6 text-sm text-red-200" data-testid="classic-arena">
        <p className="font-bold">Classic Match gagal dimulai</p>
        <p className="mt-1">{error}</p>
        <button type="button" onClick={onExit} className="mt-4 rounded-lg bg-night-700 px-4 py-2 font-semibold text-white">
          ← Kembali ke persiapan
        </button>
      </div>
    );
  }

  return (
    <div className="cl-glass cl-anim-enter rounded-2xl border border-night-600 bg-night-800 p-4 sm:p-5" data-testid="classic-arena">
      {/* Papan skor — kaca (Rombak Total) */}
      <div className={`${CL_GLASS_CARD} flex flex-wrap items-center justify-between gap-3 p-4`} style={glassCardStyle} data-testid="arena-scoreboard">
        <div className="min-w-0">
          <p className="truncate text-lg font-black text-white" data-testid="arena-home-name">
            {config.home.name}
          </p>
          <p className="truncate text-lg font-black text-white" data-testid="arena-away-name">
            {config.away.name}
          </p>
        </div>
        <div className="text-center">
          <p className="text-4xl font-black tracking-tight text-white" data-testid="arena-score">
            {state?.score[0] ?? 0} – {state?.score[1] ?? 0}
          </p>
          <p className="mt-1 text-sm font-bold text-pitch-400" data-testid="arena-clock">
            {formatClock(state?.clockSeconds ?? 0)} · {PHASE_LABEL[state?.phase ?? "prematch"] ?? state?.phase}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            disabled={finished}
            data-testid={running ? "arena-pause" : "arena-start"}
            className="rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-black text-white hover:bg-pitch-500 disabled:opacity-40"
          >
            {running ? "Jeda" : finished ? "Selesai" : "Mulai"}
          </button>
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`rounded-xl px-3 py-2.5 text-sm font-bold ${speed === s ? "bg-amber-400 text-black" : "bg-night-700 text-zinc-300"}`}
            >
              {s}x
            </button>
          ))}
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl bg-night-700 px-4 py-2.5 text-sm font-semibold text-zinc-200"
          >
            Keluar
          </button>
        </div>
      </div>

      {/* Lapangan 2D — dikunci rasio 105:68 + dibatasi tinggi viewport
          (kontrak fit Rombak Total): lebar penuh, tinggi mengikuti rasio,
          tidak pernah meluber — perbaikan bug "lapangan nge-zoom".
          Token pemain diposisikan % terhadap kotak ini, jadi posisinya
          tetap proporsional di 844x390 / 390x844 / 1280x800. */}
      <div
        className="relative mx-auto mt-4 w-full overflow-hidden rounded-xl border border-night-600"
        style={{
          aspectRatio: "105 / 68",
          maxWidth: "calc(min(62dvh, 420px) * 105 / 68)",
          background: "repeating-linear-gradient(90deg, #14532d 0 52px, #166534 52px 104px)",
        }}
        role="img"
        aria-label="Lapangan pertandingan Classic Match"
        data-testid="arena-pitch"
      >
        {/* Garis lapangan lengkap */}
        <PitchLines orientation="horizontal" />
        {state?.players.map((p) => (
          <div
            key={p.id}
            title={`${p.name} (${p.position})`}
            className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-black ring-2 ${
              p.team === 0 ? "bg-white text-black ring-pitch-400" : "bg-amber-400 text-black ring-white"
            }`}
            style={{ left: `${(p.x / 105) * 100}%`, top: `${(p.y / 68) * 100}%` }}
          >
            {p.position}
          </div>
        ))}
        {state && (
          <div
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-2 ring-black"
            style={{ left: `${(state.ball.x / 105) * 100}%`, top: `${(state.ball.y / 68) * 100}%` }}
            title="Bola"
          />
        )}
      </div>

      {/* Statistik + kejadian */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="cl-glass rounded-xl bg-night-900 p-4">
          <h3 className="text-sm font-bold text-white">Statistik</h3>
          <dl className="mt-2 space-y-1 text-sm text-zinc-300">
            <div className="flex justify-between"><dt>Penguasaan bola</dt><dd className="font-bold text-white">{formatPossession(state?.stats.possession, { clockSeconds: state?.clockSeconds ?? 0 })}</dd></div>
            <div className="flex justify-between"><dt>Tembakan</dt><dd className="font-bold text-white">{state?.stats.shots[0] ?? 0} – {state?.stats.shots[1] ?? 0}</dd></div>
            <div className="flex justify-between"><dt>Tembakan tepat sasaran</dt><dd className="font-bold text-white">{state?.stats.shotsOnTarget[0] ?? 0} – {state?.stats.shotsOnTarget[1] ?? 0}</dd></div>
            <div className="flex justify-between"><dt>xG</dt><dd className="font-bold text-white">{(state?.stats.xG[0] ?? 0).toFixed(2)} – {(state?.stats.xG[1] ?? 0).toFixed(2)}</dd></div>
            <div className="flex justify-between"><dt>Stadion</dt><dd className="font-bold text-white">{config.stadium}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-zinc-500">
            Laga klasik dimainkan dengan engine live COACHLINE. Rating pemain adalah estimasi game.
          </p>
        </div>
        <div className="cl-glass rounded-xl bg-night-900 p-4">
          <h3 className="text-sm font-bold text-white">Kejadian terakhir</h3>
          {events.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-400">Belum ada kejadian — tekan Mulai untuk kickoff.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm text-zinc-300">
              {events.map((e) => (
                <li key={e.id}>
                  <span className="font-bold text-pitch-400">{formatClock(e.minute * 60 + e.second)}</span>{" "}
                  {e.description}
                </li>
              ))}
            </ul>
          )}
          {finished && (
            <>
              <p className="mt-3 rounded-lg bg-pitch-600/20 px-3 py-2 text-sm font-bold text-white" data-testid="arena-fulltime">
                Full-time: {config.home.name} {state?.score[0]} – {state?.score[1]} {config.away.name}
              </p>
              <p className="mt-2 text-sm text-zinc-300" data-testid="arena-save-status">
                {saved
                  ? "Hasil tersimpan — bisa ditonton ulang di Watch Match."
                  : "Hasil belum tersimpan — tekan “Simpan Hasil” di bawah."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!saved && (
                  <button
                    type="button"
                    onClick={() => state && saveResult(state)}
                    data-testid="arena-save-result"
                    className="rounded-xl bg-pitch-600 px-4 py-2 text-sm font-black text-white hover:bg-pitch-500"
                  >
                    Simpan Hasil
                  </button>
                )}
                {onReplay && (
                  <button
                    type="button"
                    onClick={onReplay}
                    data-testid="arena-play-again"
                    className="rounded-xl bg-night-700 px-4 py-2 text-sm font-bold text-white hover:bg-night-600"
                  >
                    Main Lagi
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
