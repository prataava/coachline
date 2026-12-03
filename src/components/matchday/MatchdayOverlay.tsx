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
import { formatFixture, formatPossession, joinWithSeparator } from "@/lib/game/format";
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
  /**
   * Dipanggil saat panel replay dibuka/ditutup — induk (match shell)
   * memakai ini untuk MENJEDA jam laga selama replay terbuka, supaya
   * replay tidak menutupi layar sementara pertandingan terus berjalan.
   * Opsional: tanpa ini, perilaku lama (jam tetap berjalan) berlaku.
   */
  onReplayOpenChange?: (open: boolean) => void;
  /** Kompetisi memakai VAR? (engine belum meng-emit VAR — overlay hanya tampil bila event penalti/merah tiba). */
  varEnabled?: boolean;
  /**
   * Bila true, kartu gol + VAR diposisikan sebagai OVERLAY di atas
   * lapangan (induk harus relative) — bentuk siaran FM (V07: kartu gol
   * "powered by AWS" di tengah bawah). Bila false (default, dipakai
   * halaman demo stadion), kartu dirender dalam alur normal.
   */
  asPitchOverlay?: boolean;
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
  asPitchOverlay = false,
  onReplayOpenChange,
  className,
}: MatchdayOverlayProps) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayFrame, setReplayFrame] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(true);

  // Beri tahu induk saat replay dibuka/ditutup (induk menjeda jam laga).
  useEffect(() => {
    onReplayOpenChange?.(replayOpen);
  }, [replayOpen, onReplayOpenChange]);

  const phase = state?.phase ?? "prematch";
  const clock = state?.clockSeconds ?? 0;

  // Selebrasi gol: 8 detik — diukur JAM DINDING, bukan jam laga.
  // Jam laga (clockSeconds) bisa macet di perangkat lambat (demo di
  // SwiftShader: ~2 detik demo per 10 detik nyata) sehingga kartu gol
  // yang hanya mengandalkan jam laga tak pernah hilang sendiri (V2:
  // masih terlihat setelah 120 detik dinding). Di laga live pun jendela
  // jam laga terlalu pendek (8 detik laga = 0,8 detik nyata pada 1x).
  // Karena itu kartu tampil selama jendela jam dinding 8 detik (ATAU
  // jendela jam laga, mana yang lebih lama) dan PASTI tertutup oleh
  // timer di bawah — plus tombol "Tutup" manual tetap ada.
  const [goalWallUntil, setGoalWallUntil] = useState(0);
  const [varWallUntil, setVarWallUntil] = useState(0);

  // Selebrasi gol: 8 detik setelah event goal terakhir.
  const goalEvent = useMemo(() => {
    if (!state) return null;
    const goals = state.events.filter((e) => e.type === "goal");
    return goals.length ? goals[goals.length - 1] : null;
  }, [state]);
  // Jendela jam dinding dimulai saat event gol baru muncul.
  useEffect(() => {
    if (!goalEvent) return;
    setGoalWallUntil(Date.now() + 8000);
  }, [goalEvent?.id]);
  // Penutup deterministik berbasis jam dinding: kartu PASTI hilang 8
  // detik setelah gol, walau jam laga macet / tidak ada re-render.
  useEffect(() => {
    if (!goalEvent) return;
    const id = window.setTimeout(() => setDismissed(`goal-${goalEvent.id}`), 8000);
    return () => window.clearTimeout(id);
  }, [goalEvent?.id]);
  // Selebrasi gol: 8 detik JAM DINDING saja (bukan jam laga).
  // Cabang jam laga (`clock - clockOf(goalEvent) < 8`) DIHAPUS: jam laga bisa
  // macet total di perangkat lambat (demo di SwiftShader: ~2 detik demo per
  // 100 detik nyata — terukur V3), sehingga `celebrating` tetap true selamanya
  // dan kartu VAR (yang digerbangi `!celebrating`) tidak pernah tampil setelah
  // gol — padahal kartu gol sendiri sudah hilang lewat timer dinding 8 detik.
  // Di laga live, 8 detik jam laga < 8 detik dinding pada 1x, jadi jendela
  // dinding selalu yang lebih lama; tidak ada perilaku yang hilang.
  // Batch B4: NONAKTIF saat adu penalti — gol penalti cukup dicatat di
  // panel shootout + log; kartu "GOOOL!" tidak boleh menutupi panel dan
  // tidak boleh memicu auto-replay (lihat effect di bawah).
  const celebrating =
    phase === "penalties" ? false : goalEvent ? Date.now() < goalWallUntil : false;

  // VAR: event penalti / kartu merah terakhir (mentah — jendela tampil
  // dihitung di bawah dari jam laga ATAU jam dinding).
  const varEventRaw = useMemo(() => {
    if (!state || !varEnabled) return null;
    const candidates = state.events.filter((e) => e.type === "penalty" || e.type === "red");
    return candidates.length ? candidates[candidates.length - 1] : null;
  }, [state, varEnabled]);
  useEffect(() => {
    if (!varEventRaw) return;
    setVarWallUntil(Date.now() + 10000);
  }, [varEventRaw?.id]);
  useEffect(() => {
    if (!varEventRaw) return;
    const id = window.setTimeout(() => setDismissed(`var-${varEventRaw.id}`), 10000);
    return () => window.clearTimeout(id);
  }, [varEventRaw?.id]);
  const varEvent =
    phase === "penalties"
      ? null // Batch B4: event "Adu penalti dimulai" bertipe penalty —
        // tanpa gate ini kartu VAR akan muncul di tengah shootout
        // begitu celebrating dimatikan di atas (varCard digerbangi
        // !celebrating). Tendangan penalti dicatat di panel shootout.
      : varEventRaw && (clock - clockOf(varEventRaw) < 10 || Date.now() < varWallUntil)
        ? varEventRaw
        : null;

  // Replay: buka otomatis sekali per gol (bisa di-skip).
  // Batch B4: NONAKTIF saat adu penalti — gol penalti tidak membuka
  // panel replay dan tidak menjeda loop lewat onReplayOpenChange.
  const autoOpenedGoalRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      phase !== "penalties" &&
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
  }, [phase, goalEvent, clock, replayHistory.length]);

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

  // Buka (atau putar ulang dari awal) replay 10 detik terakhir.
  // Dipakai tombol manual di bawah lapangan DAN tombol primer di dalam
  // panel full-time — sengaja TIDAK digerbangi replayOpen: bila replay
  // sedang terbuka (mis. auto-replay gol menit akhir), tombol ini
  // memutar ulang dari frame awal, bukan menghilang.
  const openReplay = () => {
    setReplayOpen(true);
    setReplayFrame(0);
    setReplayPlaying(true);
  };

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

  // --- Kartu GOL gaya siaran (V07: kartu gol tengah bawah + ticker) ---
  const goalCard =
    celebrating && goalEvent && !hidden ? (
      <div
        data-testid="overlay-goal"
        className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl border border-[#e8b93e]/50 bg-[#0b120c]/95 text-center shadow-[0_16px_48px_rgba(0,0,0,0.6)]"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#e8b93e] via-[#facc15] to-[#e8b93e]" />
        <div className="px-5 pb-4 pt-3">
          <p className="text-xs font-black tracking-[0.3em] text-[#e8b93e]">
            GOOOL! · {formatMinute(goalEvent)}
          </p>
          <p className="mt-1 text-xl font-black leading-tight text-white md:text-2xl">
            {goalEvent.description}
          </p>
          <p className="mt-2 text-2xl font-black tabular-nums text-white">
            {homeName} {state?.score[0]} – {state?.score[1]} {awayName}
          </p>
          <button
            type="button"
            onClick={() => setDismissed(overlayKey)}
            className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            Tutup
          </button>
        </div>
      </div>
    ) : null;

  const varCard =
    varEvent && !celebrating && !hidden ? (
      <div
        data-testid="overlay-var"
        className="pointer-events-auto w-full max-w-xl rounded-2xl border border-red-500/40 bg-[#1a0d0d]/95 p-5 text-center shadow-[0_16px_48px_rgba(0,0,0,0.6)]"
      >
        <p className="text-xs font-semibold tracking-widest text-red-400">VAR CHECK</p>
        <p className="mt-1 text-lg font-bold text-white">{varEvent.description}</p>
        <p className="mt-1 text-sm text-zinc-400">
          Wasit meninjau insiden di layar · {formatMinute(varEvent)} — keputusan menunggu hasil peninjauan.
        </p>
        <button
          type="button"
          onClick={() => setDismissed(overlayKey)}
          className="mt-3 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
        >
          Tutup
        </button>
      </div>
    ) : null;

  return (
    <div className={className}>
      {asPitchOverlay ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center gap-2 px-3">
          {goalCard}
          {varCard}
        </div>
      ) : (
        <>
          {goalCard}
          {varCard}
        </>
      )}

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
            {formatFixture(homeName, awayName)} — pertandingan segera dimulai.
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

      {/* --- Half-time --- */}
      {phase === "halftime" && !hidden && (
        <div data-testid="overlay-halftime" className="rounded-2xl border border-white/10 bg-[#0e1512] p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-zinc-400">HALF-TIME</p>
          <p className="mt-1 text-2xl font-black text-white">
            {homeName} {state?.score[0]} – {state?.score[1]} {awayName}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {joinWithSeparator(
              " · ",
              `Tembakan ${state?.stats.shots[0] ?? 0}–${state?.stats.shots[1] ?? 0}`,
              `xG ${(state?.stats.xG[0] ?? 0).toFixed(2)}–${(state?.stats.xG[1] ?? 0).toFixed(2)}`,
              `Penguasaan ${formatPossession(state?.stats.possession, { clockSeconds: clock })}`,
            )}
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
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {/* Aksi primer (Temuan 2, 3 Des 2026): panel full-time TIDAK
                boleh hanya menawarkan "Tutup" — replay gol harus bisa
                dibuka dari panel ini juga, bukan hanya dari tombol di
                bawah lapangan. Hanya bila riwayat 3D tersedia (di 2D
                memang tidak ada riwayat — perilaku lama). */}
            {replayHistory.length > 5 && (
              <button
                type="button"
                onClick={openReplay}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black"
              >
                ▶ Tonton Ulang Gol
              </button>
            )}
            <button
              type="button"
              onClick={() => setDismissed(overlayKey)}
              className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
            >
              Tutup
            </button>
          </div>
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
            Tayangan ulang 10 detik terakhir.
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

      {/* Tombol buka replay manual (bila riwayat tersedia & replay tertutup).
          Juga setelah full-time (Sisa Visual, 3 Des 2026): riwayat 10 detik
          terakhir membeku saat laga selesai, jadi replay tetap bisa dibuka
          dari halaman laga — jam sudah berhenti, tidak ada efek ke skor.
          Batch B4: juga selama extra time dan adu penalti — tombol sempat
          hilang di kedua fase itu (gate lama hanya playing/fulltime/ended). */}
      {!replayOpen &&
        replayHistory.length > 5 &&
        (phase === "playing" ||
          phase === "extratime" ||
          phase === "penalties" ||
          phase === "fulltime" ||
          phase === "ended") && (
        <button
          type="button"
          onClick={openReplay}
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
        >
          Tonton replay 10 detik terakhir
        </button>
      )}
    </div>
  );
}
