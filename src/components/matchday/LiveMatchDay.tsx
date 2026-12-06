// COACHLINE — Rombak Total (Agen 2: Lapangan + Laga Live 2D).
//
// Layar Match Day kaca ala FM27: lapangan 2D MUAT PENUH + scoreboard
// kaca + strip statistik live + panel pergantian + pengalih kamera +
// jeda/lanjutkan. Padat tapi rapi.
//
// ATURAN DATA (keras): semua angka HANYA dari MatchState engine yang
// sudah ada (state.stats / state.events / state.players). Bila suatu
// stat tidak dihitung engine, tampil "—" — JANGAN mengarang angka.
// Pergantian memakai logika sub yang SUDAH ADA di halaman induk
// (onSubstitute) — komponen ini hanya memilih pemain keluar/masuk.
// Bahasa Indonesia; tanpa logo/nama FM/SEGA/Sports Interactive; tanpa
// gradien ungu/biru generik, glowing orb, atau ikon emoji.
"use client";

import { useState, type ReactNode } from "react";
import type { MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import type { MatchView } from "@/lib/play/match-view";
import PitchCanvas from "@/components/play/PitchCanvas";
import type { PrematchDot } from "@/components/play/PitchCanvas";
import { GameSelect } from "@/components/game/ui-kit";
import { ClubCrest } from "@/components/game/identity";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import {
  formatAccuracyPair,
  formatPossession,
} from "@/lib/game/format";
import { formatClock } from "@/app/play/types";
import {
  CL_GLASS_CARD,
  CL_SECTION_LABEL,
  CL_TABSTRIP,
  CL_TOPBAR,
  glassCardStyle,
  glassTopbarStyle,
  sectionLabelStyle,
} from "./glass";

export interface LiveMatchDayProps {
  state: MatchState | null;
  homeName: string;
  awayName: string;
  /** Skor [kandang, tandang] dari engine. */
  score: [number, number];
  /** Jam laga terformat ("45:00") — diformat induk dari clockSeconds. */
  clock: string;
  /** Label fase ("Berlangsung", "Istirahat babak", ...). */
  phaseLabel: string;
  /** Satu baris info: stadion · cuaca · kesulitan · durasi · mode. */
  meta?: string;
  /** Susunan awal untuk mode prematch (bila engine belum ada). */
  prematchDots?: PrematchDot[];
  /** Nomor punggung per ID pemain (dari skuad nyata). */
  numbers: Map<string, number | null>;
  /** XI kandang saat ini (urut slot formasi) + cadangan kandang. */
  xiPlayers: Player[];
  benchPlayers: Player[];
  subsUsed: number;
  maxSubs: number;
  paused: boolean;
  /** Dijeda otomatis (mis. replay gol terbuka) — tombol tetap "Lanjutkan". */
  autoPaused?: boolean;
  disabled?: boolean;
  onTogglePause: () => void;
  view: MatchView;
  onViewChange: (view: MatchView) => void;
  /** Node stadion 3D dari induk (dirender bila view === "3d"). */
  pitch3d?: ReactNode;
  /** Overlay di atas lapangan (MatchdayOverlay asPitchOverlay). */
  pitchOverlay?: ReactNode;
  /** Panel di bawah lapangan (mis. ShootoutPanel saat adu penalti). */
  belowPitch?: ReactNode;
  /** Pergantian NYATA (logika sub induk — verifikasi ke engine). */
  onSubstitute: (outId: string, inId: string) => void;
}

function StatCell({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}) {
  // R3 (ROMBAK TOTAL gelombang 2): truncate DIHAPUS — sama seperti
  // DirectLiveStrip (label "Penguasaan" / "Tepat sasaran" /
  // "Akurasi umpan" + nilai "0.00 – 0.00" terpotong di strip sempit).
  // Label boleh bungkus 2 baris, nilai break-words; sel membungkus
  // via flex-wrap di wadah.
  return (
    <div
      className="min-w-[104px] flex-1 basis-0 px-2 py-2.5 text-center"
      data-testid={testId}
    >
      <p className="text-[11px] font-bold uppercase leading-tight tracking-wide text-zinc-400">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-black leading-tight tabular-nums text-white">
        {value}
      </p>
    </div>
  );
}

export default function LiveMatchDay({
  state,
  homeName,
  awayName,
  score,
  clock,
  phaseLabel,
  meta,
  prematchDots,
  numbers,
  xiPlayers,
  benchPlayers,
  subsUsed,
  maxSubs,
  paused,
  autoPaused,
  disabled,
  onTogglePause,
  view,
  onViewChange,
  pitch3d,
  pitchOverlay,
  belowPitch,
  onSubstitute,
}: LiveMatchDayProps) {
  const [outId, setOutId] = useState("");
  const [inId, setInId] = useState("");

  const homeC = clubColours(homeName);
  const awayC = clubColours(awayName);
  const homeS = clubCrestStyle(homeName);
  const awayS = clubCrestStyle(awayName);

  const stats = state?.stats ?? null;
  const clockSeconds = state?.clockSeconds ?? 0;
  const eventCount = state?.events.length ?? 0;
  const events = [...(state?.events ?? [])].slice(-5).reverse();
  const subsLeft = Math.max(0, maxSubs - subsUsed);
  const canSub =
    !disabled && subsLeft > 0 && outId !== "" && inId !== "" && outId !== inId;

  const outPlayer = xiPlayers.find((p) => p.id === outId);
  const outStamina = outPlayer
    ? state?.players.find((p) => p.id === outId)?.stamina
    : undefined;

  const applySub = () => {
    if (!canSub) return;
    onSubstitute(outId, inId);
    setOutId("");
    setInId("");
  };

  return (
    <section
      className="min-w-0"
      data-testid="live-matchday"
      aria-label={`Laga live ${homeName} melawan ${awayName}`}
    >
      {/* Scoreboard kaca — crest + nama, skor besar, jam + fase. */}
      <div
        className={`${CL_TOPBAR} cl-scoreboard-stack p-3`}
        style={glassTopbarStyle}
        data-testid="live-scoreboard"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <ClubCrest
              name={homeName}
              primary={homeC.primary}
              secondary={homeC.secondary}
              shape={homeS.shape}
              pattern={homeS.pattern}
              size={36}
            />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-black leading-tight text-white">
                {homeName}
              </p>
              <p className="text-xs" style={{ color: "var(--cl-text-2, #8fa3c0)" }}>
                Kandang
              </p>
            </div>
          </div>
          <div className="shrink-0 text-center">
            <p
              className="text-3xl font-black tabular-nums text-white sm:text-4xl"
              data-testid="match-score"
            >
              {score[0]} – {score[1]}
            </p>
            <p
              className="text-sm font-bold tabular-nums text-white"
              data-testid="match-clock"
            >
              {clock}
            </p>
            <p className="text-xs" style={{ color: "var(--cl-text-2, #8fa3c0)" }}>
              {phaseLabel}
              {autoPaused ? " · Dijeda otomatis" : ""}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
            <div className="min-w-0 flex-1 text-right">
              <p className="break-words text-sm font-black leading-tight text-white">
                {awayName}
              </p>
              <p className="text-xs" style={{ color: "var(--cl-text-2, #8fa3c0)" }}>
                Tandang
              </p>
            </div>
            <ClubCrest
              name={awayName}
              primary={awayC.primary}
              secondary={awayC.secondary}
              shape={awayS.shape}
              pattern={awayS.pattern}
              size={36}
            />
          </div>
          <button
            type="button"
            onClick={onTogglePause}
            disabled={disabled}
            data-testid="live-match-pause"
            className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052e16] disabled:opacity-40"
            style={{ background: "var(--cl-accent, #22c55e)" }}
          >
            {paused ? "Lanjutkan" : "Jeda"}
          </button>
        </div>
        {meta && (
          <p
            className="mt-2 text-center text-xs"
            style={{ color: "var(--cl-text-2, #8fa3c0)" }}
          >
            {meta}
          </p>
        )}
      </div>

      <div className="mt-2 grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Kolom lapangan: muat penuh + strip statistik live. */}
        <div className="min-w-0">
          <div className="relative">
            {view === "3d" ? (
              pitch3d ?? (
                <p className="flex h-[300px] items-center justify-center rounded-2xl border border-night-600 bg-night-800 text-sm text-zinc-400">
                  Stadion 3D tidak tersedia — kembali ke tampilan 2D.
                </p>
              )
            ) : (
              <PitchCanvas
                state={state}
                prematch={state ? undefined : prematchDots}
                homeName={homeName}
                awayName={awayName}
                numbers={numbers}
                fitHeight="min(50dvh, 500px)"
              />
            )}
            {pitchOverlay}
          </div>

          {belowPitch}

          {/* Strip statistik live — HANYA dari state.stats engine. */}
          <div
            className={`${CL_GLASS_CARD} mt-3 flex flex-wrap overflow-hidden`}
            style={glassCardStyle}
            data-testid="live-stats-strip"
          >
            <StatCell
              label="xG"
              value={
                stats
                  ? `${stats.xG[0].toFixed(2)} – ${stats.xG[1].toFixed(2)}`
                  : "—"
              }
              testId="live-stat-xg"
            />
            <StatCell
              label="Penguasaan"
              value={formatPossession(stats?.possession, {
                clockSeconds,
                eventCount,
              })}
              testId="live-stat-possession"
            />
            <StatCell
              label="Tembakan"
              value={stats ? `${stats.shots[0]} – ${stats.shots[1]}` : "—"}
              testId="live-stat-shots"
            />
            <StatCell
              label="Tepat sasaran"
              value={
                stats
                  ? `${stats.shotsOnTarget[0]} – ${stats.shotsOnTarget[1]}`
                  : "—"
              }
              testId="live-stat-shots-on-target"
            />
            <StatCell
              label="Akurasi umpan"
              value={formatAccuracyPair(stats?.passAccuracy, {
                clockSeconds,
                eventCount,
              })}
              testId="live-stat-pass-accuracy"
            />
          </div>
        </div>

        {/* Rel kanan: pergantian + kamera + kejadian. */}
        <aside className="min-w-0 space-y-3">
          {/* Panel pergantian — memakai logika sub induk. */}
          <div
            className={`${CL_GLASS_CARD} p-4`}
            style={glassCardStyle}
            data-testid="live-subs-panel"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className={CL_SECTION_LABEL} style={sectionLabelStyle}>
                Pergantian
              </p>
              <p className="text-xs font-bold tabular-nums text-white">
                {subsUsed}/{maxSubs} dipakai
              </p>
            </div>
            {subsLeft === 0 ? (
              <p className="mt-2 text-sm text-zinc-400">
                Jatah pergantian habis — tidak ada pergantian tersisa.
              </p>
            ) : (
              <>
                <div className="mt-3 space-y-3">
                  <GameSelect
                    label="Keluar"
                    options={xiPlayers.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${p.detail})`,
                    }))}
                    value={outId}
                    onChange={setOutId}
                    testId="live-sub-out"
                  />
                  <GameSelect
                    label="Masuk"
                    options={benchPlayers.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${p.detail})`,
                    }))}
                    value={inId}
                    onChange={setInId}
                    testId="live-sub-in"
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
                  data-testid="live-sub-apply"
                  className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-bold text-[#052e16] disabled:opacity-40"
                  style={{ background: "var(--cl-accent, #22c55e)" }}
                >
                  Ganti
                </button>
                <p className="mt-2 text-xs text-zinc-500">
                  Pergantian dikirim ke match engine dan diverifikasi —
                  pemain masuk harus benar-benar tampil di lapangan.
                </p>
              </>
            )}
          </div>

          {/* Pengalih kamera / tampilan. */}
          <div
            className={`${CL_GLASS_CARD} p-4`}
            style={glassCardStyle}
            data-testid="live-camera-panel"
          >
            <p className={CL_SECTION_LABEL} style={sectionLabelStyle}>
              Kamera
            </p>
            <div
              className={`${CL_TABSTRIP} mt-3 flex rounded-xl border border-white/10`}
              role="group"
              aria-label="Tampilan pertandingan"
            >
              {(["2d", "3d"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onViewChange(v)}
                  aria-pressed={view === v}
                  data-testid={`view-${v}`}
                  className={`flex-1 px-4 py-2.5 text-sm font-bold first:rounded-l-xl last:rounded-r-xl ${
                    view === v ? "text-[#052e16]" : "text-zinc-300"
                  }`}
                  style={
                    view === v
                      ? { background: "var(--cl-accent, #22c55e)" }
                      : undefined
                  }
                >
                  {v === "2d" ? "2D" : "3D Stadion"}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              {view === "2d"
                ? "Tampilan 2D: seluruh lapangan muat penuh di layar — semua pemain dan label terlihat."
                : "Tampilan 3D: stadion dan tribun dari kamera siaran."}
            </p>
          </div>

          {/* Kejadian terakhir — dari state.events engine. */}
          <div
            className={`${CL_GLASS_CARD} p-4`}
            style={glassCardStyle}
            data-testid="live-events-panel"
          >
            <p className={CL_SECTION_LABEL} style={sectionLabelStyle}>
              Kejadian Terakhir
            </p>
            {events.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-400">
                Belum ada kejadian — laga baru dimulai.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {events.map((e) => (
                  <li key={e.id} className="flex gap-2">
                    <span className="w-12 shrink-0 font-mono text-xs leading-5 text-zinc-400">
                      {formatClock(e.minute * 60 + e.second)}
                    </span>
                    <span className="min-w-0 text-zinc-200">{e.description}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
