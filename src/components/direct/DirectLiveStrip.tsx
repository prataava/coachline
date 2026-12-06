// COACHLINE — Direct Play: strip statistik live + kejadian terakhir
// (Rombak Total, Agen M; mengikuti konsep matchday-glas).
//
// ATURAN DATA (keras): semua angka HANYA dari MatchState engine yang
// sudah ada (state.stats / state.events). Bila engine belum ada,
// semua stat tampil "—" — JANGAN mengarang angka.
"use client";

import type { MatchState } from "@/lib/engine/live/types";
import { formatAccuracyPair, formatPossession } from "@/lib/game/format";
import { formatClock } from "@/app/play/types";
import { CL_GLASS_CARD, glassCardStyle } from "@/components/matchday/glass";

function StatCell({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}) {
  // R3 (ROMBAK TOTAL gelombang 2): truncate DIHAPUS — label "Penguasaan" /
  // "Tepat sasaran" / "Akurasi umpan" dan nilai "0.00 – 0.00" terpotong
  // di strip sempit (verifikasi V: 48 instance). Label boleh bungkus
  // 2 baris (leading-tight), nilai break-words; sel membungkus via
  // flex-wrap di wadah (min-w 104px) sehingga tidak ada scroll
  // horizontal dan tidak ada teks terpotong.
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

export default function DirectLiveStrip({
  state,
  homeName,
  awayName,
}: {
  state: MatchState | null;
  homeName: string;
  awayName: string;
}) {
  const stats = state?.stats ?? null;
  const clockSeconds = state?.clockSeconds ?? 0;
  const eventCount = state?.events.length ?? 0;
  const events = [...(state?.events ?? [])].slice(-5).reverse();

  return (
    <div className="space-y-3">
      <div
        className={`${CL_GLASS_CARD} flex flex-wrap overflow-hidden`}
        style={glassCardStyle}
        data-testid="direct-live-strip"
      >
        <StatCell
          label="xG"
          value={stats ? `${stats.xG[0].toFixed(2)} – ${stats.xG[1].toFixed(2)}` : "—"}
          testId="direct-stat-xg"
        />
        <StatCell
          label="Penguasaan"
          value={formatPossession(stats?.possession, { clockSeconds, eventCount })}
          testId="direct-stat-possession"
        />
        <StatCell
          label="Tembakan"
          value={stats ? `${stats.shots[0]} – ${stats.shots[1]}` : "—"}
          testId="direct-stat-shots"
        />
        <StatCell
          label="Tepat sasaran"
          value={stats ? `${stats.shotsOnTarget[0]} – ${stats.shotsOnTarget[1]}` : "—"}
          testId="direct-stat-shots-on-target"
        />
        <StatCell
          label="Akurasi umpan"
          value={formatAccuracyPair(stats?.passAccuracy, { clockSeconds, eventCount })}
          testId="direct-stat-pass-accuracy"
        />
      </div>

      <div
        className={`${CL_GLASS_CARD} p-4`}
        style={glassCardStyle}
        data-testid="direct-events-panel"
      >
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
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
        <p className="mt-2 text-xs text-zinc-500">
          {homeName} vs {awayName} — statistik dari match engine live.
        </p>
      </div>
    </div>
  );
}
