// COACHLINE — Matchday overlay (presentasi yang digerakkan MatchEvent).
//
// Semua overlay di sini muncul dari STATE pertandingan — bukan animasi
// dekoratif: line-up dari fase prematch, selebrasi dari event goal,
// replay dari riwayat MatchState 10 detik terakhir, VAR dari event
// penalti/kartu merah, half-time/full-time dari fase. Tidak ada video;
// semua momen bisa di-skip (tombol Lewati) dan tidak menghentikan laga.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MatchEvent, MatchState } from "@/lib/engine/live/types";
import MatchdayScene from "./StadiumScene";

export interface MatchdayOverlayProps {
  state: MatchState | null;
  homeName: string;
  awayName: string;
  homeColor?: string;
  awayColor?: string;
  /** Susunan pemain (nama) untuk presentasi line-up. */
  homeLineup?: string[];
  awayLineup?: string[];
  /** Riwayat state ~10 detik terakhir (untuk replay). */
  replayHistory?: MatchState[];
  /** Kompetisi memakai VAR? (engine belum meng-emit VAR — overlay hanya tampil bila event penalti/merah tiba). */
  varEnabled?: boolean;
  className?: string;
}

function clockOf(e: MatchEvent): number {
  return e.minute * 60 + e.second;
}

function formatMinute(e: MatchEvent): string {
  return `${e.minute}'`;
}

export default function MatchdayOverlay({
  state,
  homeName,
  awayName,
  homeColor = "#16a34a",
  awayColor = "#dc2626",
  homeLineup = [],
  awayLineup = [],
  replayHistory = [],
  varEnabled = true,
  className,
}: MatchdayOverlayProps) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayFrame, setReplayFrame] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(true);

  const phase = state?.phase ?? "prematch";
  const clock = state?.clockSeconds ?? 0;

  // Selebrasi gol: 8 detik setelah event goal terakhir.
  const goalEvent = useMemo(() => {
    if (!state) return null;
    const goals = state.events.filter((e) => e.type === "goal");
    return goals.length ? goals[goals.length - 1] : null;
  }, [state]);
  const celebrating = goalEvent ? clock - clockOf(goalEvent) < 8 : false;

  // VAR: event penalti / kartu merah dalam 10 detik terakhir.
  const varEvent = useMemo(() => {
    if (!state || !varEnabled) return null;
    const candidates = state.events.filter((e) => e.type === "penalty" || e.type === "red");
    if (!candidates.length) return null;
    const last = candidates[candidates.length - 1];
    return clock - clockOf(last) < 10 ? last : null;
  }, [state, clock, varEnabled]);

  // Replay: buka otomatis sekali per gol (bisa di-skip).
  const autoOpenedGoalRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      goalEvent &&
      clock - clockOf(goalEvent) < 8 &&
      replayHistory.length > 5 &&
      autoOpenedGoalRef.current !== goalEvent.id
    ) {
      autoOpenedGoalRef.current = goalEvent.id;
      setReplayOpen(true);
      setReplayFrame(0);
      setReplayPlaying(true);
    }
  }, [goalEvent, clock, replayHistory.length]);

  // Putar frame replay (riwayat ~10 Hz).
  useEffect(() => {
    if (!replayOpen || !replayPlaying || replayHistory.length === 0) return;
    const id = window.setInterval(() => {
      setReplayFrame((f) => {
        if (f >= replayHistory.length - 1) {
          setReplayPlaying(false);
          return f;
        }
        return f + 1;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [replayOpen, replayPlaying, replayHistory.length]);

  const replayState = replayHistory.length
    ? replayHistory[Math.min(replayFrame, replayHistory.length - 1)]
    : null;

  const overlayKey = celebrating
    ? `goal-${goalEvent?.id}`
    : varEvent
      ? `var-${varEvent.id}`
      : phase === "prematch"
        ? "lineup"
        : phase === "halftime"
          ? "halftime"
          : phase === "fulltime" || phase === "ended"
            ? "fulltime"
            : null;
  const hidden = dismissed === overlayKey;

  return (
    <div className={className}>
      {/* --- Line-up presentation (prematch) --- */}
      {phase === "prematch" && !hidden && (
        <div data-testid="overlay-lineup" className="rounded-2xl border border-white/10 bg-[#0e1512] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Susunan Pemain</h2>
            <button
              type="button"
              onClick={() => setDismissed(overlayKey)}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:bg-white/10"
            >
              Lewati
            </button>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {homeName} vs {awayName} — pertandingan segera dimulai.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {[
              { name: homeName, color: homeColor, lineup: homeLineup },
              { name: awayName, color: awayColor, lineup: awayLineup },
            ].map((t) => (
              <div key={t.name}>
                <p className="flex items-center gap-2 text-sm font-semibold text-white">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: t.color }} />
                  {t.name}
                </p>
                {t.lineup.length ? (
                  <ol className="mt-2 space-y-1 text-sm text-zinc-300">
                    {t.lineup.map((n, i) => (
                      <li key={`${t.name}-${i}`} className="flex gap-2">
                        <span className="w-6 text-zinc-500">{i + 1}.</span>
                        <span>{n}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">Susunan pemain belum tersedia.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- Goal celebration --- */}
      {celebrating && goalEvent && !hidden && (
        <div data-testid="overlay-goal" className="rounded-2xl border border-[#e8b93e]/40 bg-gradient-to-r from-[#14532d] to-[#0e1512] p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-[#e8b93e]">GOOOL! · {formatMinute(goalEvent)}</p>
          <p className="mt-1 text-2xl font-black text-white">{goalEvent.description}</p>
          <p className="mt-1 text-sm text-zinc-300">
            {homeName} {state?.score[0]} – {state?.score[1]} {awayName} · Penonton bersorak
          </p>
          <button
            type="button"
            onClick={() => setDismissed(overlayKey)}
            className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      )}

      {/* --- VAR check --- */}
      {varEvent && !celebrating && !hidden && (
        <div data-testid="overlay-var" className="rounded-2xl border border-red-500/40 bg-[#1a0d0d] p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-red-400">VAR CHECK</p>
          <p className="mt-1 text-lg font-bold text-white">{varEvent.description}</p>
          <p className="mt-1 text-sm text-zinc-400">
            Wasit meninjau insiden di layar · {formatMinute(varEvent)} — keputusan menunggu hasil peninjauan.
            (Engine belum meng-emit keputusan VAR; overlay ini tampil karena event penalti/kartu merah nyata.)
          </p>
          <button
            type="button"
            onClick={() => setDismissed(overlayKey)}
            className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      )}

      {/* --- Half-time --- */}
      {phase === "halftime" && !hidden && (
        <div data-testid="overlay-halftime" className="rounded-2xl border border-white/10 bg-[#0e1512] p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-zinc-400">HALF-TIME</p>
          <p className="mt-1 text-2xl font-black text-white">
            {homeName} {state?.score[0]} – {state?.score[1]} {awayName}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Tembakan {state?.stats.shots[0]}–{state?.stats.shots[1]} · xG{" "}
            {state?.stats.xG[0].toFixed(2)}–{state?.stats.xG[1].toFixed(2)} · Penguasaan{" "}
            {state?.stats.possession[0]}%–{state?.stats.possession[1]}%
          </p>
          <button
            type="button"
            onClick={() => setDismissed(overlayKey)}
            className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      )}

      {/* --- Full-time --- */}
      {(phase === "fulltime" || phase === "ended") && !hidden && (
        <div data-testid="overlay-fulltime" className="rounded-2xl border border-white/10 bg-[#0e1512] p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-zinc-400">FULL-TIME</p>
          <p className="mt-1 text-2xl font-black text-white">
            {homeName} {state?.score[0]} – {state?.score[1]} {awayName}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Tembakan {state?.stats.shots[0]}–{state?.stats.shots[1]} · xG{" "}
            {state?.stats.xG[0].toFixed(2)}–{state?.stats.xG[1].toFixed(2)} · Pelanggaran{" "}
            {state?.stats.fouls[0]}–{state?.stats.fouls[1]}
          </p>
          <button
            type="button"
            onClick={() => setDismissed(overlayKey)}
            className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      )}

      {/* --- Replay (10 detik terakhir, dari riwayat state) --- */}
      {replayOpen && replayState && (
        <div data-testid="overlay-replay" className="rounded-2xl border border-white/10 bg-[#0e1512] p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-white">
              REPLAY · {goalEvent ? goalEvent.description : "Momen terakhir"}
            </p>
            <button
              type="button"
              onClick={() => setReplayOpen(false)}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:bg-white/10"
            >
              Tutup replay
            </button>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Tayangan ulang posisi 10 detik terakhir dari state pertandingan — bukan video.
          </p>
          <div className="mt-3">
            <MatchdayScene
              state={replayState}
              quality="low"
              homeName={homeName}
              awayName={awayName}
              homeColor={homeColor}
              awayColor={awayColor}
              cameraMode="tele"
              className="[&_[data-testid=matchday-scene]]:h-[260px] md:[&_[data-testid=matchday-scene]]:h-[300px]"
            />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setReplayPlaying((v) => !v)}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black"
            >
              {replayPlaying ? "Jeda" : "Putar"}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0, replayHistory.length - 1)}
              value={replayFrame}
              onChange={(e) => {
                setReplayFrame(Number(e.target.value));
                setReplayPlaying(false);
              }}
              aria-label="Geser waktu replay"
              className="w-full"
            />
            <span className="whitespace-nowrap text-xs text-zinc-400">
              {replayFrame + 1}/{replayHistory.length}
            </span>
          </div>
        </div>
      )}

      {/* Tombol buka replay manual (bila riwayat tersedia & replay tertutup). */}
      {!replayOpen && replayHistory.length > 5 && phase === "playing" && (
        <button
          type="button"
          onClick={() => {
            setReplayOpen(true);
            setReplayFrame(0);
            setReplayPlaying(true);
          }}
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
        >
          Tonton replay 10 detik terakhir
        </button>
      )}
    </div>
  );
}
