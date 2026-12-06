// COACHLINE — Matchday: panel statistik live DI SAMPING lapangan (Wave B2-D).
// Bentuk FM27 (V01 tile dropdown 3:58–4:47 + V07 analisis 4 panel):
// satu kolom samping dengan tile yang bisa diganti lewat dropdown —
// Ringkasan, Rating, Statistik, Peta Tembakan, xG — ditambah tile yang
// JUJUR membutuhkan data (Pass Map, Heat Map, Skor Langsung, Klasemen
// Live) yang diberi label apa yang kurang, tanpa angka karangan.
//
// Data yang dipakai HANYA dari MatchState engine live:
//  - statistik pasangan (shots, xG, possession, ...) dari state.stats
//  - rating dari computePlayerRatings (kejadian + atribut estimasi game)
//  - peta tembakan dari event shot/goal yang membawa x/y nyata
//  - grafik xG kumulatif dari xG per tembakan yang tertulis di event
// Tidak ada data liga lain / umpan per pemain di engine — tile itu
// dinyatakan butuh data, bukan diisi angka palsu.
"use client";

import { useMemo, useState } from "react";
import type { MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import { GameSelect, StatBar } from "@/components/game/ui-kit";
import { computePlayerRatings } from "@/lib/analysis/aggregate";
import { formatAccuracyPair, formatPossession } from "@/lib/game/format";
import { formatClock } from "@/app/play/types";
import { CL_GLASS_CARD, glassCardStyle } from "./glass";

type TileId =
  | "overview"
  | "ratings"
  | "stats"
  | "shots"
  | "xg"
  | "passmap"
  | "heatmap"
  | "scores"
  | "table";

const TILES: Array<{ value: TileId; label: string }> = [
  { value: "overview", label: "Ringkasan" },
  { value: "ratings", label: "Rating" },
  { value: "stats", label: "Statistik Laga" },
  { value: "shots", label: "Peta Tembakan" },
  { value: "xg", label: "xG" },
  { value: "passmap", label: "Pass Map" },
  { value: "heatmap", label: "Heat Map" },
  { value: "scores", label: "Skor Langsung" },
  { value: "table", label: "Klasemen Live" },
];

function ratingTone(r: number): string {
  if (r >= 7) return "bg-emerald-500 text-emerald-950";
  if (r >= 6) return "bg-amber-400 text-amber-950";
  return "bg-red-400 text-red-950";
}

/** Bar pasangan ala FM: nilai kandang | bar pembanding | nilai tandang. */
function PairBar({
  label,
  home,
  away,
  display,
}: {
  label: string;
  home: number;
  away: number;
  display: string;
}) {
  const total = home + away;
  const homePct = total > 0 ? (home / total) * 100 : 50;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="w-12 text-left font-bold tabular-nums">{home}</span>
        <span className="text-xs text-zinc-400">{label}</span>
        <span className="w-12 text-right font-bold tabular-nums">{away}</span>
      </div>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-sky-400"
          style={{ width: `${total > 0 ? homePct : 50}%` }}
        />
        <div
          className="h-full bg-red-400"
          style={{ width: `${total > 0 ? 100 - homePct : 50}%` }}
        />
      </div>
      <p className="mt-0.5 text-center text-[11px] text-zinc-500">{display}</p>
    </div>
  );
}

function NeedsData({
  title,
  needs,
}: {
  title: string;
  needs: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <p className="font-bold text-white">{title}</p>
      <p className="mt-1 text-sm text-zinc-400">
        Belum tersedia di laga ini — membutuhkan {needs}. Panel ini sengaja
        dikosongkan daripada menampilkan angka karangan.
      </p>
    </div>
  );
}

function MiniPitch({
  shots,
  homeColor,
  awayColor,
}: {
  shots: Array<{ x: number; y: number; team: 0 | 1; goal: boolean }>;
  homeColor: string;
  awayColor: string;
}) {
  return (
    <svg
      viewBox="0 0 105 68"
      className="w-full rounded-xl"
      role="img"
      aria-label="Peta tembakan"
    >
      {Array.from({ length: 10 }, (_, i) => (
        <rect
          key={i}
          x={i * 10.5}
          y={0}
          width={10.5}
          height={68}
          fill={i % 2 === 0 ? "#15803d" : "#166534"}
        />
      ))}
      <g stroke="rgba(255,255,255,0.85)" strokeWidth={0.4} fill="none">
        <rect x={0.5} y={0.5} width={104} height={67} />
        <line x1={52.5} y1={0.5} x2={52.5} y2={67.5} />
        <circle cx={52.5} cy={34} r={9.15} />
        <rect x={0.5} y={13.84} width={16.5} height={40.32} />
        <rect x={88} y={13.84} width={16.5} height={40.32} />
        <rect x={0.5} y={24.84} width={5.5} height={18.32} />
        <rect x={99} y={24.84} width={5.5} height={18.32} />
      </g>
      {shots.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.goal ? 2.4 : 1.6}
          fill={s.team === 0 ? homeColor : awayColor}
          stroke={s.goal ? "#facc15" : "rgba(0,0,0,0.6)"}
          strokeWidth={s.goal ? 0.7 : 0.3}
        />
      ))}
    </svg>
  );
}

export default function MatchdayStatsPanel({
  state,
  homeName,
  awayName,
  homeColor = "#38bdf8",
  awayColor = "#f87171",
  playersById,
  lineupIds,
}: {
  state: MatchState | null;
  homeName: string;
  awayName: string;
  homeColor?: string;
  awayColor?: string;
  /** Pemain DB asli (untuk rating: nama + overall estimasi game). */
  playersById: Map<string, Player>;
  lineupIds: { home: string[]; away: string[] };
}) {
  const [tile, setTile] = useState<TileId>("overview");
  const stats = state?.stats;
  const clock = state?.clockSeconds ?? 0;
  const events = state?.events ?? [];

  const ratings = useMemo(() => {
    if (!state) return [];
    return computePlayerRatings(state, playersById, lineupIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, playersById, lineupIds]);

  const shotEvents = useMemo(
    () =>
      events.filter(
        (e) =>
          (e.type === "shot" || e.type === "goal") &&
          e.x !== undefined &&
          e.y !== undefined,
      ),
    [events],
  );

  // Grafik xG kumulatif dari xG per tembakan (tertulis di deskripsi event).
  const xgSeries = useMemo(() => {
    const pts: Array<{ minute: number; home: number; away: number }> = [
      { minute: 0, home: 0, away: 0 },
    ];
    let h = 0;
    let a = 0;
    for (const e of events) {
      if (e.type !== "shot") continue;
      const m = /\(xG ([0-9.]+)\)/.exec(e.description);
      if (!m) continue;
      const v = Number(m[1]);
      if (!Number.isFinite(v)) continue;
      if (e.team === 0) h += v;
      else a += v;
      pts.push({ minute: e.minute + e.second / 60, home: h, away: a });
    }
    return pts;
  }, [events]);

  const staminaOf = (id: string) =>
    state?.players.find((p) => p.id === id)?.stamina;

  const maxMinute = Math.max(
    45,
    ...xgSeries.map((p) => p.minute),
    clock / 60,
  );
  const maxXg = Math.max(
    1,
    ...xgSeries.map((p) => Math.max(p.home, p.away)),
  );
  const xgPoint = (p: { minute: number; home: number; away: number }) =>
    `${((p.minute / maxMinute) * 100).toFixed(1)},${(58 - (p.home / maxXg) * 54).toFixed(1)}`;
  const xgPointAway = (p: { minute: number; home: number; away: number }) =>
    `${((p.minute / maxMinute) * 100).toFixed(1)},${(58 - (p.away / maxXg) * 54).toFixed(1)}`;

  return (
    <div
      className={`${CL_GLASS_CARD} p-4`}
      style={glassCardStyle}
      data-testid="matchday-stats-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Statistik Live</h2>
        <span className="text-xs text-zinc-500" data-testid="matchday-stats-clock">
          {state ? formatClock(clock) : "—"}
        </span>
      </div>
      <div className="mt-3">
        <GameSelect
          label="Panel statistik"
          options={TILES.map((t) => ({ value: t.value, label: t.label }))}
          value={tile}
          onChange={(v) => setTile(v as TileId)}
          testId="matchday-stats-tile"
        />
      </div>

      {/* Transisi halus tiap ganti tile (kontrak motion Agen A):
          key berubah -> .cl-anim-enter jalan ulang. */}
      <div className="mt-3" key={tile}>
        <div className="cl-anim-enter">
        {!state && (
          <p className="text-sm text-zinc-400">
            Menunggu match engine — statistik muncul begitu laga dimulai.
          </p>
        )}

        {state && tile === "overview" && (
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs text-zinc-400">
                <span>{homeName}</span>
                <span>
                  Penguasaan{" "}
                  {formatPossession(stats!.possession, {
                    clockSeconds: clock,
                    eventCount: events.length,
                  })}
                </span>
                <span>{awayName}</span>
              </div>
              <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${stats!.possession[0]}%` }}
                />
                <div
                  className="h-full bg-red-400"
                  style={{ width: `${stats!.possession[1]}%` }}
                />
              </div>
            </div>
            <StatBar
              label="Tembakan"
              value={stats!.shots[0]}
              max={Math.max(1, stats!.shots[0] + stats!.shots[1])}
              display={`${stats!.shots[0]} – ${stats!.shots[1]}`}
              tone="accent"
            />
            <StatBar
              label="xG"
              value={Math.round(stats!.xG[0] * 100)}
              max={Math.max(100, Math.round((stats!.xG[0] + stats!.xG[1]) * 100))}
              display={`${stats!.xG[0].toFixed(2)} – ${stats!.xG[1].toFixed(2)}`}
              tone="gold"
            />
            <StatBar
              label="Tendangan sudut"
              value={stats!.corners[0]}
              max={Math.max(1, stats!.corners[0] + stats!.corners[1])}
              display={`${stats!.corners[0]} – ${stats!.corners[1]}`}
              tone="purple"
            />
            <div>
              <h3 className="text-sm font-bold">Kejadian terakhir</h3>
              {events.length === 0 ? (
                <p className="mt-1 text-sm text-zinc-400">Belum ada kejadian.</p>
              ) : (
                <ul className="mt-1 max-h-44 space-y-1 overflow-y-auto text-sm">
                  {[...events].reverse().slice(0, 6).map((e) => (
                    <li key={e.id} className="flex gap-2">
                      <span className="w-10 shrink-0 font-mono text-zinc-400">
                        {formatClock(e.minute * 60 + e.second)}
                      </span>
                      <span>{e.description}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {state && tile === "ratings" && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-500">
              Rating live — dihitung dari kejadian laga + atribut (estimasi
              game); rating final ada di analisis pasca-laga.
            </p>
            {([0, 1] as const).map((team) => (
              <div key={team}>
                <h3 className="text-sm font-bold">
                  {team === 0 ? homeName : awayName}
                </h3>
                <ul className="mt-1 space-y-1">
                  {ratings
                    .filter((r) => r.team === team && r.played)
                    .map((r) => {
                      const stamina = staminaOf(r.playerId);
                      return (
                        <li
                          key={r.playerId}
                          className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5 text-sm"
                          title={r.breakdown}
                        >
                          <span
                            className={`w-9 shrink-0 rounded-md px-1 py-0.5 text-center text-xs font-black tabular-nums ${ratingTone(r.rating)}`}
                          >
                            {r.rating.toFixed(1)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">
                              {r.name}
                            </span>
                            <span className="block text-xs text-zinc-400">
                              {r.detail}
                              {r.goals > 0 ? ` · ${r.goals} gol` : ""}
                              {r.shots > 0 ? ` · ${r.shots} tembakan` : ""}
                              {typeof stamina === "number"
                                ? ` · Stamina ${Math.round(stamina)}`
                                : ""}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        )}

        {state && tile === "stats" && (
          <div className="space-y-3">
            <PairBar
              label="Tembakan"
              home={stats!.shots[0]}
              away={stats!.shots[1]}
              display={`Tepat sasaran ${stats!.shotsOnTarget[0]} – ${stats!.shotsOnTarget[1]}`}
            />
            <PairBar
              label="xG"
              home={Math.round(stats!.xG[0] * 100)}
              away={Math.round(stats!.xG[1] * 100)}
              display={`${stats!.xG[0].toFixed(2)} – ${stats!.xG[1].toFixed(2)}`}
            />
            <PairBar
              label="Penguasaan"
              home={stats!.possession[0]}
              away={stats!.possession[1]}
              display={formatPossession(stats!.possession, {
                clockSeconds: clock,
                eventCount: events.length,
              })}
            />
            <PairBar
              label="Akurasi umpan"
              home={stats!.passAccuracy[0]}
              away={stats!.passAccuracy[1]}
              display={formatAccuracyPair(stats!.passAccuracy, {
                clockSeconds: clock,
                eventCount: events.length,
              })}
            />
            <PairBar
              label="Tendangan sudut"
              home={stats!.corners[0]}
              away={stats!.corners[1]}
              display={`${stats!.corners[0]} – ${stats!.corners[1]}`}
            />
            <PairBar
              label="Pelanggaran"
              home={stats!.fouls[0]}
              away={stats!.fouls[1]}
              display={`${stats!.fouls[0]} – ${stats!.fouls[1]}`}
            />
            <PairBar
              label="Tekel"
              home={stats!.tackles[0]}
              away={stats!.tackles[1]}
              display={`${stats!.tackles[0]} – ${stats!.tackles[1]}`}
            />
            <PairBar
              label="Intersepsi"
              home={stats!.interceptions[0]}
              away={stats!.interceptions[1]}
              display={`${stats!.interceptions[0]} – ${stats!.interceptions[1]}`}
            />
            <PairBar
              label="Offside"
              home={stats!.offsides[0]}
              away={stats!.offsides[1]}
              display={`${stats!.offsides[0]} – ${stats!.offsides[1]}`}
            />
          </div>
        )}

        {state && tile === "shots" && (
          <div className="space-y-2">
            <MiniPitch
              shots={shotEvents.map((e) => ({
                x: e.x ?? 52.5,
                y: e.y ?? 34,
                team: (e.team ?? 0) as 0 | 1,
                goal: e.type === "goal",
              }))}
              homeColor={homeColor}
              awayColor={awayColor}
            />
            <p className="text-xs text-zinc-400">
              Titik = posisi penembak saat tembakan (data engine); cincin emas
              = gol. Tembakan {stats!.shots[0]} – {stats!.shots[1]} · tepat
              sasaran {stats!.shotsOnTarget[0]} – {stats!.shotsOnTarget[1]}.
            </p>
            {shotEvents.length === 0 && (
              <p className="text-sm text-zinc-400">Belum ada tembakan.</p>
            )}
          </div>
        )}

        {state && tile === "xg" && (
          <div className="space-y-2">
            <svg
              viewBox="0 0 100 60"
              className="w-full rounded-xl bg-white/[0.03]"
              role="img"
              aria-label="Grafik xG kumulatif"
            >
              <g stroke="rgba(255,255,255,0.12)" strokeWidth={0.3}>
                <line x1={0} y1={58} x2={100} y2={58} />
                <line x1={0} y1={30} x2={100} y2={30} />
                <line x1={0} y1={4} x2={100} y2={4} />
              </g>
              <polyline
                points={xgSeries.map(xgPoint).join(" ")}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.2}
              />
              <polyline
                points={xgSeries.map(xgPointAway).join(" ")}
                fill="none"
                stroke="#f87171"
                strokeWidth={1.2}
              />
            </svg>
            <p className="text-xs text-zinc-400">
              <span className="text-sky-400">—</span> {homeName} ·{" "}
              <span className="text-red-400">—</span> {awayName} · xG
              kumulatif dari tembakan (xG tercatat di event engine). Saat ini{" "}
              {stats!.xG[0].toFixed(2)} – {stats!.xG[1].toFixed(2)}.
            </p>
            {shotEvents.length === 0 && (
              <p className="text-sm text-zinc-400">Belum ada tembakan.</p>
            )}
          </div>
        )}

        {state && tile === "passmap" && (
          <NeedsData
            title="Pass Map"
            needs="data umpan per pemain (pengumpan, penerima, koordinat) dari engine"
          />
        )}
        {state && tile === "heatmap" && (
          <NeedsData
            title="Heat Map"
            needs="jejak posisi pemain sepanjang laga dari engine"
          />
        )}
        {state && tile === "scores" && (
          <NeedsData
            title="Skor Langsung"
            needs="data skor laga lain yang sedang berjalan"
          />
        )}
        {state && tile === "table" && (
          <NeedsData
            title="Klasemen Live"
            needs="data klasemen liga yang diperbarui langsung"
          />
        )}
        </div>
      </div>
    </div>
  );
}
