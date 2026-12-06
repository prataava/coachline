// COACHLINE — Laporan pasca-pertandingan (spec §8).
// /analysis/match/[id]
//
// SUMBER DATA (ditampilkan jujur di halaman):
// 1. Detail tersimpan ("stored") — MatchState final yang ditangkap saat
//    laga selesai. Paling tepercaya.
// 2. Replay deterministik ("replay") — direkonstruksi dari konfigurasi
//    tersimpan; skor replay DIVERIFIKASI terhadap skor tersimpan. Bila
//    tidak cocok, replay ditolak.
// 3. Tanpa keduanya — hanya skor tersimpan + penjelasan.
// Semua angka berasal dari MatchState/events nyata; tidak ada angka karangan.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@/components/coach/legacy-glass.css";
import "@/app/analysis/data-hub.css";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getPlayersByClub } from "@/lib/data/loader";
import type { Player } from "@/lib/data/types";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import {
  loadMatchConfig,
  loadMatchDetail,
  loadMatchResults,
  saveMatchDetail,
} from "@/lib/play/match-store";
import type { MatchConfig, StoredMatchResult } from "@/app/play/types";
import type { MatchDetail } from "@/lib/analysis/types";
import {
  buildActionZones,
  buildHeatmap,
  buildPassingNetwork,
  computePlayerRatings,
  crossCheckStats,
  extractGoals,
  extractHighlights,
  extractScorers,
  parseShotXg,
} from "@/lib/analysis/aggregate";
import {
  canReplay,
  replayMatchAsync,
  verifyReplay,
  withRealPlayers,
} from "@/lib/analysis/replay";
import type { ReplayProgress } from "@/lib/analysis/replay";
import { settleMatchScorers } from "@/lib/career/match-settlement";
import { formatClock } from "@/app/play/types";
import { GameSelect, GameTabs, StatBar } from "@/components/game/ui-kit";
import {
  TEAM_TALKS,
  recommendTeamTalk,
  type TeamTalkKind,
} from "@/lib/coach/tweaks";

const EVENT_LABELS: Record<string, string> = {
  kickoff: "Kick-off",
  goal: "Gol",
  shot: "Tembakan",
  save: "Penyelamatan",
  foul: "Pelanggaran",
  yellow: "Kartu kuning",
  red: "Kartu merah",
  offside: "Offside",
  corner: "Sepak pojok",
  throwin: "Lemparan ke dalam",
  goalkick: "Tendangan gawang",
  freekick: "Tendangan bebas",
  penalty: "Penalti",
  substitution: "Pergantian pemain",
  halftime: "Istirahat babak",
  fulltime: "Full-time",
  injury: "Cedera",
  blocked: "Tembakan diblok",
};

type LoadStatus =
  | "loading"
  | "ready"
  | "replaying"
  | "replay-failed"
  | "score-only"
  | "not-found";


// ---------------------------------------------------------------------------
// Grafik pasca-laga (FM VIDEO REBUILD B2-G) — dibangun dari data replay yang
// sudah ada (event + statistik engine). Bukan gambar tiruan: tiap titik
// berasal dari event nyata; bila event tanpa koordinat, peta jujur kosong.
// Koordinat event: x 0–105 (panjang), y 0–68 (lebar) — lihat buildHeatmap.
// ---------------------------------------------------------------------------

interface ChartEvent {
  minute: number;
  type: string;
  team?: 0 | 1;
  x?: number;
  y?: number;
  description: string;
}

/** Normalisasi x ke arah serangan tim (0 = gawang sendiri, 105 = gawang lawan). */
function attackX(e: ChartEvent, durationMinutes: number): number | null {
  if (e.x === undefined || e.team === undefined) return null;
  const firstHalf = e.minute < durationMinutes / 2;
  if (e.team === 0) return firstHalf ? e.x : 105 - e.x;
  return firstHalf ? 105 - e.x : e.x;
}

/** Peta tembakan di atas lapangan (titik = tembakan, cincin = gol). */
function ShotMapSvg({
  events,
  durationMinutes,
  homeName,
  awayName,
}: {
  events: ChartEvent[];
  durationMinutes: number;
  homeName: string;
  awayName: string;
}) {
  const shots = events.filter(
    (e) => (e.type === "shot" || e.type === "goal") && e.x !== undefined && e.y !== undefined,
  );
  const W = 420;
  const H = 272;
  const px = (x: number) => (x / 105) * W;
  const py = (y: number) => (y / 68) * H;
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-xl border border-night-600"
        role="img"
        aria-label={`Peta tembakan ${homeName} vs ${awayName}`}
        data-testid="analysis-shotmap"
      >
        <rect width={W} height={H} fill="#14532d" />
        {Array.from({ length: 7 }, (_, i) => (
          <rect
            key={i}
            x={(i * W) / 7}
            y={0}
            width={W / 7}
            height={H}
            fill={i % 2 === 0 ? "rgba(255,255,255,0.03)" : "transparent"}
          />
        ))}
        <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke="rgba(255,255,255,0.35)" />
        <circle cx={W / 2} cy={H / 2} r={36} fill="none" stroke="rgba(255,255,255,0.35)" />
        <rect x={0} y={H / 2 - 52} width={34} height={104} fill="none" stroke="rgba(255,255,255,0.35)" />
        <rect x={W - 34} y={H / 2 - 52} width={34} height={104} fill="none" stroke="rgba(255,255,255,0.35)" />
        <rect x={0} y={H / 2 - 26} width={14} height={52} fill="none" stroke="rgba(255,255,255,0.35)" />
        <rect x={W - 14} y={H / 2 - 26} width={14} height={52} fill="none" stroke="rgba(255,255,255,0.35)" />
        {shots.map((e, i) => {
          const ax = attackX(e, durationMinutes);
          if (ax === null || e.y === undefined) return null;
          const isGoal = e.type === "goal";
          const fill = e.team === 0 ? "#4ade80" : "#f87171";
          return (
            <g key={`${e.minute}-${i}`}>
              <circle
                cx={px(ax)}
                cy={py(e.y)}
                r={isGoal ? 8 : 5}
                fill={fill}
                fillOpacity={isGoal ? 1 : 0.75}
                stroke="#ffffff"
                strokeWidth={isGoal ? 2 : 1}
              />
              {isGoal && (
                <text
                  x={px(ax)}
                  y={py(e.y) - 11}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={800}
                  fill="#ffffff"
                >
                  {e.minute}&apos;
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-xs text-zinc-500">
        {shots.length} tembakan berkoordinat · hijau = {homeName}, merah ={" "}
        {awayName} · cincin besar = gol. Arah serangan dinormalisasi (kiri =
        gawang sendiri, kanan = gawang lawan); event tanpa koordinat tidak
        digambar.
      </p>
    </div>
  );
}

/** Grafik timeline xG kumulatif kedua tim. */
function XgTimelineSvg({
  events,
  durationMinutes,
  finalXg,
  homeName,
  awayName,
}: {
  events: ChartEvent[];
  durationMinutes: number;
  finalXg: [number, number];
  homeName: string;
  awayName: string;
}) {
  const W = 420;
  const H = 180;
  const PAD = 8;
  const maxXg = Math.max(0.5, finalXg[0], finalXg[1]);
  const px = (m: number) => PAD + (m / Math.max(1, durationMinutes)) * (W - PAD * 2);
  const py = (v: number) => H - PAD - (v / maxXg) * (H - PAD * 2 - 18);
  const series: { team: 0 | 1; points: { m: number; v: number }[] }[] = [
    { team: 0, points: [{ m: 0, v: 0 }] },
    { team: 1, points: [{ m: 0, v: 0 }] },
  ];
  const running: [number, number] = [0, 0];
  const ordered = [...events]
    .filter((e) => e.type === "shot" && e.team !== undefined)
    .sort((a, b) => a.minute - b.minute);
  for (const e of ordered) {
    const xg = parseShotXg(e.description);
    if (xg === null || e.team === undefined) continue;
    running[e.team] += xg;
    series[e.team].points.push({ m: e.minute, v: running[e.team] });
  }
  series[0].points.push({ m: durationMinutes, v: finalXg[0] });
  series[1].points.push({ m: durationMinutes, v: finalXg[1] });
  const line = (pts: { m: number; v: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.m).toFixed(1)},${py(p.v).toFixed(1)}`).join(" ");
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-xl border border-night-600 bg-night-900/60"
        role="img"
        aria-label={`Grafik timeline xG ${homeName} vs ${awayName}`}
        data-testid="analysis-xg-timeline"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD}
            y1={py(maxXg * f)}
            x2={W - PAD}
            y2={py(maxXg * f)}
            stroke="rgba(255,255,255,0.08)"
          />
        ))}
        <path d={line(series[0].points)} fill="none" stroke="#4ade80" strokeWidth={2.5} />
        <path d={line(series[1].points)} fill="none" stroke="#f87171" strokeWidth={2.5} />
        <text x={PAD} y={14} fontSize={10} fill="#4ade80" fontWeight={700}>
          {homeName} {finalXg[0].toFixed(2)}
        </text>
        <text x={W - PAD} y={14} fontSize={10} fill="#f87171" fontWeight={700} textAnchor="end">
          {awayName} {finalXg[1].toFixed(2)}
        </text>
        <text x={PAD} y={H - 2} fontSize={10} fill="#a1a1aa">
          0&apos;
        </text>
        <text x={W - PAD} y={H - 2} fontSize={10} fill="#a1a1aa" textAnchor="end">
          {durationMinutes}&apos;
        </text>
      </svg>
      <p className="mt-2 text-xs text-zinc-500">
        xG kumulatif dari event tembakan (nilai xG per tembakan dari deskripsi
        engine). Garis hijau = {homeName}, merah = {awayName}.
      </p>
    </div>
  );
}

/** Bar momentum: dominasi serangan per segmen waktu (tembakan + gol). */
function MomentumBar({
  events,
  durationMinutes,
  homeName,
  awayName,
}: {
  events: ChartEvent[];
  durationMinutes: number;
  homeName: string;
  awayName: string;
}) {
  const SEGMENTS = 6;
  const segLen = durationMinutes / SEGMENTS;
  const blocks = Array.from({ length: SEGMENTS }, (_, i) => {
    const from = i * segLen;
    const to = (i + 1) * segLen;
    let h = 0;
    let a = 0;
    for (const e of events) {
      if (e.minute < from || e.minute >= to) continue;
      if (e.type !== "shot" && e.type !== "goal") continue;
      const w = e.type === "goal" ? 2 : 1;
      if (e.team === 0) h += w;
      else if (e.team === 1) a += w;
    }
    const total = h + a;
    return { from: Math.round(from), to: Math.round(to), homeShare: total > 0 ? h / total : 0.5, empty: total === 0 };
  });
  return (
    <div data-testid="analysis-momentum">
      <div className="flex gap-1">
        {blocks.map((b, i) => (
          <div key={i} className="h-4 flex-1 overflow-hidden rounded bg-night-700" title={`${b.from}′–${b.to}′`}>
            <div
              className="h-full"
              style={{
                width: `${b.empty ? 50 : b.homeShare * 100}%`,
                background: b.empty ? "#52525b" : "#4ade80",
              }}
            />
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        Momentum per segmen {Math.round(segLen)} menit — hijau = dominasi{" "}
        {homeName}, abu-abu = tanpa tembakan. Dihitung dari tembakan + gol
        (gol berbobot 2×), bukan data tracking.
      </p>
    </div>
  );
}

export default function MatchAnalysisPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const [result, setResult] = useState<StoredMatchResult | null>(null);
  const [config, setConfig] = useState<MatchConfig | null>(null);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [statusNote, setStatusNote] = useState("");
  const [progress, setProgress] = useState<ReplayProgress | null>(null);
  const [playerMap, setPlayerMap] = useState<Map<string, Player>>(new Map());
  const [heatTeam, setHeatTeam] = useState<0 | 1>(0);
  const [heatPlayer, setHeatPlayer] = useState<string>("");
  const [selectedMinute, setSelectedMinute] = useState<number | null>(null);
  const [tab, setTab] = useState<
    "ringkasan" | "analysis" | "ratings" | "stats" | "meeting"
  >("ringkasan");
  // Sub-tab Data Hub ala konsep (xG / Heat Map / Tembakan / Umpan).
  // Keempat panel tetap ter-render di bawah (seperti konsep yang
  // menampilkan semuanya sekaligus); tab melompat + menyorot panel
  // yang dipilih, bukan menyembunyikan data lain.
  const [hubTab, setHubTab] = useState<"xg" | "heatmap" | "shots" | "passes">(
    "heatmap",
  );
  const jumpToHubPanel = (panel: "xg" | "heatmap" | "shots" | "passes") => {
    setHubTab(panel);
    const el = document.getElementById(`hub-panel-${panel}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const [meetingTalk, setMeetingTalk] = useState<TeamTalkKind | null>(null);
  const [meetingNote, setMeetingNote] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(
        `coachline:game:team-meeting:${matchId}`,
      );
    } catch {
      return null;
    }
  });
  const [settlementInfo, setSettlementInfo] = useState<{
    settled: boolean;
    scorersSettled: boolean;
    tablePoints: number | null;
  } | null>(null);
  const scorersSettledRef = useRef(false);
  const replayStartedRef = useRef(false);

  useEffect(() => {
    const found =
      loadMatchResults().find((r) => r.matchId === matchId) ?? null;
    setResult(found);
    if (!found) {
      setStatus("not-found");
      return;
    }
    const cfg = loadMatchConfig(matchId);
    setConfig(cfg);
    const stored = loadMatchDetail(matchId);
    if (stored) {
      setDetail(stored);
      setStatus("ready");
      return;
    }
    const check = canReplay(found);
    if (!check.ok || !cfg) {
      setStatus("score-only");
      setStatusNote(
        check.reason ??
          "Konfigurasi pertandingan tidak tersimpan — detail tidak bisa direkonstruksi.",
      );
      return;
    }
    if (replayStartedRef.current) return;
    replayStartedRef.current = true;
    setStatus("replaying");
    (async () => {
      try {
        // Replay HARUS memakai Player DB asli (atribut + fitness) yang
        // dipakai match shell — tanpanya engine mensintesis pemain dan
        // hasil replay menyimpang dari laga asli (lihat withRealPlayers).
        const [homeSquad, awaySquad] = await Promise.all([
          getPlayersByClub(cfg.home.clubId),
          getPlayersByClub(cfg.away.clubId),
        ]);
        const replayConfig = withRealPlayers(cfg, homeSquad, awaySquad);
        const state = await replayMatchAsync(replayConfig, setProgress);
        const outcome = verifyReplay(state, found);
        if (!outcome.verified) {
          setStatus("replay-failed");
          setStatusNote(
            `Replay deterministik menghasilkan skor ${outcome.replayScore[0]}–${outcome.replayScore[1]}, berbeda dengan skor tersimpan ${outcome.storedScore[0]}–${outcome.storedScore[1]}. Kemungkinan ada perintah pelatih/input langsung selama laga asli yang tidak tercatat — angka replay TIDAK ditampilkan.`,
          );
          return;
        }
        const d: MatchDetail = {
          matchId,
          source: "replay",
          state,
          capturedAt: new Date().toISOString(),
          replayVerified: true,
        };
        saveMatchDetail(d);
        setDetail(d);
        setStatus("ready");
      } catch (err) {
        setStatus("replay-failed");
        setStatusNote(
          `Replay gagal: ${err instanceof Error ? err.message : "error tidak diketahui"}.`,
        );
      }
    })();
  }, [matchId]);

  // Nama + atribut pemain asli dari DB (replay memakai nama sintetis = ID).
  useEffect(() => {
    if (!config) return;
    (async () => {
      try {
        const [home, away] = await Promise.all([
          getPlayersByClub(config.home.clubId),
          getPlayersByClub(config.away.clubId),
        ]);
        const map = new Map<string, Player>();
        for (const p of [...home, ...away]) map.set(p.id, p);
        setPlayerMap(map);
      } catch {
        setPlayerMap(new Map());
      }
    })();
  }, [config]);

  // Lengkapi gol/assist career SETELAH detail tersedia (idempotent).
  useEffect(() => {
    if (
      !detail ||
      !result ||
      result.source !== "career" ||
      scorersSettledRef.current
    ) {
      return;
    }
    scorersSettledRef.current = true;
    try {
      const career = loadCareer();
      if (!career) return;
      const scorers = extractScorers(detail.state);
      const outcome = settleMatchScorers(career, matchId, scorers);
      if (outcome.status === "settled") saveCareer(outcome.career);
    } catch {
      // Settlement pencetak tidak boleh merusak laporan.
    }
  }, [detail, result, matchId]);

  // Status settlement career — dibaca dari career tersimpan, TIDAK butuh
  // detail (jadi tampil juga untuk hasil simulasi / score-only).
  useEffect(() => {
    if (!result || result.source !== "career") return;
    try {
      const career = loadCareer();
      if (!career) return;
      const settled = (career.settledMatchIds ?? []).includes(matchId);
      const scorersDone = (career.scorerSettledMatchIds ?? []).includes(
        matchId,
      );
      const table = career.leagueTable ?? {};
      const managerClubId = career.contract.clubId;
      setSettlementInfo({
        settled,
        scorersSettled: scorersDone,
        tablePoints: managerClubId
          ? (table[managerClubId]?.points ?? null)
          : null,
      });
    } catch {
      // Abaikan — kartu settlement menampilkan teks fallback.
    }
  }, [result, matchId, detail]);

  const nameOf = useCallback(
    (playerId?: string): string => {
      if (!playerId) return "—";
      const p = playerMap.get(playerId);
      if (p) return p.name;
      // Nama sintetis replay = ID mentah — tampilkan apa adanya.
      return playerId;
    },
    [playerMap],
  );

  const analysis = useMemo(() => {
    if (!detail || !config) return null;
    const state = detail.state;
    return {
      crossCheck: crossCheckStats(state),
      goals: extractGoals(state, nameOf),
      highlights: extractHighlights(state, nameOf),
      ratings: computePlayerRatings(state, playerMap, {
        home: config.home.lineup,
        away: config.away.lineup,
      }),
      heatmap: buildHeatmap(
        state,
        heatPlayer || undefined,
        heatPlayer ? undefined : heatTeam,
      ),
      zones: buildActionZones(state, config.durationMinutes),
      passing: buildPassingNetwork(state.stats),
    };
  }, [detail, config, playerMap, nameOf, heatTeam, heatPlayer]);

  const heatPlayers = useMemo(() => {
    if (!detail) return [];
    const ids = new Set<string>();
    for (const e of detail.state.events) {
      if (e.playerId && e.team === heatTeam) ids.add(e.playerId);
    }
    return [...ids].map((id) => ({ id, name: nameOf(id) }));
  }, [detail, heatTeam, nameOf]);

  const jumpToMinute = (minute: number) => {
    setSelectedMinute(minute);
    const el = document.getElementById(`timeline-minute-${minute}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (status === "loading" || status === "replaying") {
    return (
      <main className="cl-legacy-page cl-dh-page cl-anim-enter mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">
          Laporan Pertandingan
        </h1>
        {status === "replaying" ? (
          <div className="mt-6 cl-glass-card">
            <p className="font-bold" data-testid="analysis-replaying">
              Merekonstruksi pertandingan dari konfigurasi tersimpan…
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Engine live dijalankan ulang secara deterministik (seed sama =
              hasil sama). Skor hasil replay akan diverifikasi dengan skor
              tersimpan sebelum ditampilkan.
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-night-700">
              <div
                className="h-full bg-pitch-500 transition-all"
                style={{ width: `${progress?.percent ?? 0}%` }}
              />
            </div>
            <p className="mt-2 text-xs tabular-nums text-zinc-400">
              {progress?.percent ?? 0}% ·{" "}
              {progress ? formatClock(progress.clockSeconds) : "00:00"} ·{" "}
              {progress?.phase ?? "memulai"}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-zinc-400">Memuat laporan…</p>
        )}
      </main>
    );
  }

  if (status === "not-found" || !result) {
    return (
      <main className="cl-legacy-page cl-dh-page cl-anim-enter mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">
          Laporan tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Tidak ada hasil tersimpan untuk ID pertandingan {matchId}.
        </p>
        <Link
          href="/analysis/hub"
          className="cl-btn-primary mt-4"
        >
          Buka Data Hub →
        </Link>
      </main>
    );
  }

  const state = detail?.state ?? null;
  const stats = state?.stats;

  const statRows: {
    label: string;
    home: string;
    away: string;
    testId?: string;
  }[] = stats
    ? [
        {
          label: "Penguasaan bola",
          home: `${stats.possession[0]}%`,
          away: `${stats.possession[1]}%`,
          testId: "analysis-stat-possession",
        },
        {
          label: "Tembakan",
          home: String(stats.shots[0]),
          away: String(stats.shots[1]),
          testId: "analysis-stat-shots",
        },
        {
          label: "Tembakan tepat sasaran",
          home: String(stats.shotsOnTarget[0]),
          away: String(stats.shotsOnTarget[1]),
          testId: "analysis-stat-shots-on-target",
        },
        {
          label: "xG",
          home: stats.xG[0].toFixed(2),
          away: stats.xG[1].toFixed(2),
          testId: "analysis-stat-xg",
        },
        {
          label: "Akurasi operan",
          home: `${stats.passAccuracy[0]}%`,
          away: `${stats.passAccuracy[1]}%`,
          testId: "analysis-stat-pass-accuracy",
        },
        {
          label: "Tekel",
          home: String(stats.tackles[0]),
          away: String(stats.tackles[1]),
          testId: "analysis-stat-tackles",
        },
        {
          label: "Intersep",
          home: String(stats.interceptions[0]),
          away: String(stats.interceptions[1]),
          testId: "analysis-stat-interceptions",
        },
        {
          label: "Pelanggaran",
          home: String(stats.fouls[0]),
          away: String(stats.fouls[1]),
          testId: "analysis-stat-fouls",
        },
        {
          label: "Sepak pojok",
          home: String(stats.corners[0]),
          away: String(stats.corners[1]),
          testId: "analysis-stat-corners",
        },
        {
          label: "Offside",
          home: String(stats.offsides[0]),
          away: String(stats.offsides[1]),
          testId: "analysis-stat-offsides",
        },
      ]
    : [];

  // Orientasi saran team talk (Des 2026): untuk laga karier, saran
  // dibaca dari sisi klub manajer — bila klub manajer tandang, skor
  // dibalik. Laga non-karier memakai konvensi lama (kandang dulu).
  const managerIsAway = (() => {
    if (result.source !== "career") return false;
    try {
      const managerClubId = loadCareer()?.contract.clubId;
      return !!managerClubId && result.awayClubId === managerClubId;
    } catch {
      return false;
    }
  })();
  const recommendedTalk = managerIsAway
    ? recommendTeamTalk(result.score[1], result.score[0])
    : recommendTeamTalk(result.score[0], result.score[1]);

  function saveMeeting(talk: TeamTalkKind) {
    if (!result) return;
    setMeetingTalk(talk);
    const label = TEAM_TALKS.find((t) => t.kind === talk)?.label ?? talk;
    const note = `Team meeting pasca-laga — ${label} — ${result.homeName} ${result.score[0]}–${result.score[1]} ${result.awayName} (${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}).`;
    setMeetingNote(note);
    try {
      window.localStorage.setItem(
        `coachline:game:team-meeting:${matchId}`,
        note,
      );
    } catch {
      // localStorage tidak tersedia: catatan hanya tampil di sesi ini.
    }
  }

  return (
    <main className="cl-legacy-page cl-dh-page cl-anim-enter mx-auto max-w-6xl px-4 py-8">
      {/* Bar atas kaca ala konsep Data Hub */}
      <header className="cl-glass cl-dh-topbar">
        <div className="cl-dh-brand">
          <span className="cl-dh-brand-mark" aria-hidden>
            C
          </span>
          <span className="min-w-0">
            <span className="cl-dh-brand-name block">COACHLINE</span>
            <span className="cl-dh-brand-sub block">
              Data Hub · Analisis
            </span>
          </span>
        </div>
        <span className="cl-dh-pill">
          Diperbarui:{" "}
          {new Date(result.playedAt).toLocaleString("id-ID", {
            timeZone: "Asia/Jakarta",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </header>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
        <Link href="/analysis/hub" className="hover:text-zinc-300">
          Data Hub
        </Link>{" "}
        / Laporan Pertandingan
      </p>

      {/* Header skor besar ala siaran (V07 post-match) */}
      <div className="mt-4 cl-glass-card">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-center">
          <p className="cl-dh-teamname text-left font-black leading-tight">
            {result.homeName}
          </p>
          <p
            className="cl-dh-score font-black"
            data-testid="analysis-score"
          >
            {result.score[0]} – {result.score[1]}
          </p>
          <p className="cl-dh-teamname text-right font-black leading-tight">
            {result.awayName}
          </p>
        </div>
        <p className="mt-3 text-center text-sm text-zinc-400">
          {result.stadium} · {result.durationMinutes} menit ·{" "}
          {result.mode === "direct" ? "Direct Play" : "Coach Mode"} ·{" "}
          {result.engine === "live" ? "Engine live" : "Simulasi Phase 1"} ·{" "}
          {new Date(result.playedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
        </p>
        <p className="mt-2 text-center text-xs text-zinc-500" data-testid="analysis-source">
          Sumber data:{" "}
          {detail?.source === "stored"
            ? "detail tersimpan saat laga selesai (MatchState engine)"
            : detail?.source === "replay"
              ? "replay deterministik dari konfigurasi tersimpan — skor replay terverifikasi sama dengan skor tersimpan"
              : "hanya skor tersimpan (detail tidak tersedia)"}
        </p>
        {(status === "score-only" || status === "replay-failed") && (
          <p className="mx-auto mt-3 max-w-2xl rounded-lg bg-amber-900/30 px-4 py-3 text-left text-sm text-amber-100">
            {statusNote}
          </p>
        )}
      </div>

      {state && analysis && stats ? (
        <>
          <div className="mt-6">
            <GameTabs
              tabs={[
                { id: "ringkasan", label: "Ringkasan" },
                { id: "analysis", label: "Analysis" },
                { id: "ratings", label: "Ratings" },
                { id: "stats", label: "Stats" },
                { id: "meeting", label: "Team Meeting" },
              ]}
              active={tab}
              onChange={(id) =>
                setTab(
                  id as
                    | "ringkasan"
                    | "analysis"
                    | "ratings"
                    | "stats"
                    | "meeting",
                )
              }
              testId="analysis-tabs"
            />
          </div>

          {/* ---- RINGKASAN: gol + highlight ---- */}
          {tab === "ringkasan" && (
            <div className="cl-stagger mt-6 grid gap-6 lg:grid-cols-2">
              <section className="cl-glass-card">
                <h2 className="text-lg font-bold">Timeline Gol</h2>
                {analysis.goals.length === 0 ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    Tidak ada gol di pertandingan ini.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2" data-testid="analysis-timeline">
                    {analysis.goals.map((g, i) => (
                      <li
                        key={`${g.minute}-${i}`}
                        id={`timeline-minute-${g.minute}`}
                        className={`rounded-xl px-3 py-2 text-sm ${
                          selectedMinute === g.minute
                            ? "bg-pitch-600/30 ring-1 ring-pitch-500"
                            : "bg-night-700"
                        }`}
                      >
                        <span className="font-mono font-bold text-pitch-400">
                          {g.minute}&apos;
                        </span>{" "}
                        <span className="font-semibold">{g.scorerName}</span>{" "}
                        <span className="text-zinc-400">
                          ({g.team === 0 ? result.homeName : result.awayName}) ·{" "}
                          {g.scoreAfter}
                          {g.xg !== null ? ` · xG ${g.xg.toFixed(2)}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-zinc-500">
                  xG per gol diambil dari event tembakan pencetak yang sama
                  sesaat sebelumnya; bila tidak ditemukan, kolom xG
                  dikosongkan (tidak dikarang).
                </p>
              </section>

              <section className="cl-glass-card">
                <h2 className="text-lg font-bold">Highlight</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Klik highlight untuk lompat ke menit itu di timeline gol &
                  ringkasan kejadian.
                </p>
                {analysis.highlights.length === 0 ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    Tidak ada kejadian kunci.
                  </p>
                ) : (
                  <ul
                    className="mt-3 max-h-72 space-y-1 overflow-y-auto"
                    data-testid="analysis-highlights"
                  >
                    {analysis.highlights.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => jumpToMinute(h.jumpMinute)}
                          className="flex w-full gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-night-700"
                        >
                          <span className="w-10 shrink-0 font-mono text-zinc-400">
                            {formatClock(h.minute * 60 + h.second)}
                          </span>
                          <span>{h.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* ---- ANALYSIS: Data Hub kaca ala konsep ----
              Tab xG / Heat Map / Tembakan / Umpan melompat ke panel
              yang sesuai; semua panel ter-render dari data analisis
              asli (xG, timeline, shot map, heatmap, action zones).
              Peta umpan JUJUR belum tersedia (engine tidak merekam
              event operan per pemain) — tile "butuh data", bukan
              grafik karangan. Angka konsep (1.82, 62%, 84%, 423)
              TIDAK dipakai. */}
          {tab === "analysis" && (
            <>
              <div
                className="cl-tabstrip cl-dh-tabs mt-6"
                role="tablist"
                aria-label="Panel Data Hub"
                data-testid="analysis-hubtabs"
              >
                {(
                  [
                    ["xg", "xG"],
                    ["heatmap", "Heat Map"],
                    ["shots", "Tembakan"],
                    ["passes", "Umpan"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={hubTab === id}
                    data-active={hubTab === id}
                    data-testid={`analysis-hubtab-${id}`}
                    onClick={() => jumpToHubPanel(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm font-bold">
                Analisis Pertandingan
                <span className="ml-2 text-xs font-normal text-zinc-400">
                  {result.homeName} vs {result.awayName} · {result.stadium} ·{" "}
                  {result.durationMinutes} menit
                </span>
              </p>

              <div className="cl-dh-hubgrid mt-4">
                <div className="cl-dh-col">
                <section
                  id="hub-panel-heatmap"
                  data-active={hubTab === "heatmap"}
                  className="cl-glass-card cl-dh-panel cl-anim-enter"
                >
                  <h2 className="text-lg font-bold">Peta Panas (Heat Map)</h2>
                  <p className="mt-1 text-xs text-zinc-500">
                    {analysis.heatmap.note}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {([0, 1] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setHeatTeam(t);
                          setHeatPlayer("");
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          heatTeam === t && !heatPlayer
                            ? "bg-pitch-600 text-white"
                            : "bg-night-700"
                        }`}
                      >
                        {t === 0 ? result.homeName : result.awayName}
                      </button>
                    ))}
                    <GameSelect
                      label="Heatmap per pemain"
                      value={heatPlayer || null}
                      testId="analysis-heatmap-player"
                      options={[
                        { value: "", label: "Semua pemain tim" },
                        ...heatPlayers.map((p) => ({ value: p.id, label: p.name })),
                      ]}
                      onChange={(v) => setHeatPlayer(v)}
                    />
                  </div>
                  <div data-testid="analysis-heatmap" className="mt-4">
                    <svg
                      viewBox="0 0 350 250"
                      className="w-full rounded-xl border border-night-600 bg-green-950/40"
                      role="img"
                      aria-label="Heatmap lapangan"
                    >
                      {analysis.heatmap.counts.map((row, r) =>
                        row.map((v, c) => (
                          <rect
                            key={`${r}-${c}`}
                            x={c * 50}
                            y={r * 50}
                            width={50}
                            height={50}
                            fill={
                              v === 0
                                ? "transparent"
                                : `rgba(34, 197, 94, ${0.15 + 0.85 * (v / Math.max(1, analysis.heatmap.max))})`
                            }
                            stroke="rgba(255,255,255,0.08)"
                          />
                        )),
                      )}
                      <line x1={175} y1={0} x2={175} y2={250} stroke="rgba(255,255,255,0.25)" />
                      <circle cx={175} cy={125} r={30} fill="none" stroke="rgba(255,255,255,0.25)" />
                      <rect x={0} y={125 - 52} width={34} height={104} fill="none" stroke="rgba(255,255,255,0.25)" />
                      <rect x={350 - 34} y={125 - 52} width={34} height={104} fill="none" stroke="rgba(255,255,255,0.25)" />
                      <rect x={0} y={125 - 26} width={14} height={52} fill="none" stroke="rgba(255,255,255,0.25)" />
                      <rect x={350 - 14} y={125 - 26} width={14} height={52} fill="none" stroke="rgba(255,255,255,0.25)" />
                    </svg>
                    <p className="mt-2 text-xs text-zinc-500">
                      {analysis.heatmap.total} titik (event + posisi akhir) ·{" "}
                      {heatPlayer
                        ? `pemain: ${nameOf(heatPlayer)}`
                        : `tim: ${heatTeam === 0 ? result.homeName : result.awayName}`}
                    </p>
                    <div className="cl-dh-legend mt-3">
                      <p className="text-center text-xs font-bold text-zinc-300">
                        Intensitas Aktivitas
                      </p>
                      <div className="cl-dh-legend-bar mt-2" aria-hidden />
                      <p className="cl-dh-legend-labels">
                        <span>Rendah</span>
                        <span>Tinggi</span>
                      </p>
                    </div>
                    <div className="cl-dh-statgrid mt-3">
                      <div className="cl-dh-stat">
                        <p className="cl-dh-stat-label">
                          Penguasaan Bola ·{" "}
                          {heatTeam === 0 ? result.homeName : result.awayName}
                        </p>
                        <p className="cl-dh-stat-num">
                          {stats.possession[heatTeam]}%
                        </p>
                        <div className="cl-dh-stat-bar" aria-hidden>
                          <span style={{ width: `${stats.possession[heatTeam]}%` }} />
                        </div>
                      </div>
                      <div className="cl-dh-stat">
                        <p className="cl-dh-stat-label">
                          Akurasi Umpan ·{" "}
                          {heatTeam === 0 ? result.homeName : result.awayName}
                        </p>
                        <p className="cl-dh-stat-num">
                          {stats.passAccuracy[heatTeam]}%
                        </p>
                        <div className="cl-dh-stat-bar" aria-hidden>
                          <span style={{ width: `${stats.passAccuracy[heatTeam]}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                </div>

                <div className="cl-dh-col">
                <section
                  id="hub-panel-xg"
                  data-active={hubTab === "xg"}
                  className="cl-glass-card cl-dh-panel cl-anim-enter"
                >
                  <h2 className="text-lg font-bold">xG · Expected Goals</h2>
                  <p className="mt-1 text-xs text-zinc-500">
                    {analysis.crossCheck.consistent
                      ? "Cross-check: gol & tembakan dari event log cocok dengan statistik engine."
                      : `Peringatan cross-check: ${analysis.crossCheck.mismatches.join(" ")}`}
                  </p>
                  <div className="mt-4 space-y-3">
                    <StatBar
                      label={`xG ${result.homeName}`}
                      value={stats.xG[0]}
                      max={Math.max(0.5, stats.xG[0], stats.xG[1])}
                      display={stats.xG[0].toFixed(2)}
                      tone="good"
                      testId="analysis-xg-home"
                    />
                    <StatBar
                      label={`xG ${result.awayName}`}
                      value={stats.xG[1]}
                      max={Math.max(0.5, stats.xG[0], stats.xG[1])}
                      display={stats.xG[1].toFixed(2)}
                      tone="bad"
                      testId="analysis-xg-away"
                    />
                    <StatBar
                      label={`Tembakan ${result.homeName}`}
                      value={stats.shots[0]}
                      max={Math.max(1, stats.shots[0], stats.shots[1])}
                      display={String(stats.shots[0])}
                      tone="good"
                      testId="analysis-shots-home"
                    />
                    <StatBar
                      label={`Tembakan ${result.awayName}`}
                      value={stats.shots[1]}
                      max={Math.max(1, stats.shots[0], stats.shots[1])}
                      display={String(stats.shots[1])}
                      tone="bad"
                      testId="analysis-shots-away"
                    />
                  </div>
                  <h3 className="mt-6 font-bold">Grafik Timeline xG</h3>
                  <div className="mt-3">
                    <XgTimelineSvg
                      events={state.events}
                      durationMinutes={result.durationMinutes}
                      finalXg={stats.xG}
                      homeName={result.homeName}
                      awayName={result.awayName}
                    />
                  </div>
                  <h3 className="mt-6 font-bold">Momentum</h3>
                  <div className="mt-3">
                    <MomentumBar
                      events={state.events}
                      durationMinutes={result.durationMinutes}
                      homeName={result.homeName}
                      awayName={result.awayName}
                    />
                  </div>
                </section>

                <section
                  id="hub-panel-shots"
                  data-active={hubTab === "shots"}
                  className="cl-glass-card cl-dh-panel cl-anim-enter"
                >
                  <h2 className="text-lg font-bold">Peta Tembakan</h2>
                  <div className="mt-3">
                    <ShotMapSvg
                      events={state.events}
                      durationMinutes={result.durationMinutes}
                      homeName={result.homeName}
                      awayName={result.awayName}
                    />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="cl-dh-stat">
                      <dt className="cl-dh-stat-label">Total Tembakan</dt>
                      <dd className="cl-dh-stat-num">
                        {stats.shots[0] + stats.shots[1]}
                      </dd>
                    </div>
                    <div className="cl-dh-stat">
                      <dt className="cl-dh-stat-label">Tepat Sasaran</dt>
                      <dd className="cl-dh-stat-num">
                        {stats.shotsOnTarget[0] + stats.shotsOnTarget[1]}
                      </dd>
                    </div>
                    <div className="cl-dh-stat">
                      <dt className="cl-dh-stat-label">Melenceng</dt>
                      <dd className="cl-dh-stat-num">
                        {stats.shots[0] + stats.shots[1] -
                          (stats.shotsOnTarget[0] + stats.shotsOnTarget[1])}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-zinc-500">
                    {result.homeName} {stats.shots[0]} tembakan (
                    {stats.shotsOnTarget[0]} tepat sasaran) ·{" "}
                    {result.awayName} {stats.shots[1]} tembakan (
                    {stats.shotsOnTarget[1]} tepat sasaran).
                  </p>
                  <h3 className="mt-6 font-bold">Zona Aksi</h3>
                  <p className="mt-1 text-xs text-zinc-500">
                    {analysis.zones.note}
                  </p>
                  <div className="mt-4 space-y-4">
                    {([0, 1] as const).map((team) => {
                      const z = analysis.zones.zones[team];
                      const total = z[0] + z[1] + z[2];
                      return (
                        <div key={team}>
                          <p className="text-sm font-bold">
                            {team === 0 ? result.homeName : result.awayName}
                            <span className="ml-2 text-xs font-normal text-zinc-400">
                              {total} event berkoordinat
                            </span>
                          </p>
                          <div className="mt-2 space-y-1 text-xs">
                            {["Sepertiga bertahan", "Sepertiga tengah", "Sepertiga menyerang"].map(
                              (label, i) => (
                                <div key={label} className="flex items-center gap-2">
                                  <span className="w-36 text-zinc-400">{label}</span>
                                  <div className="h-3 flex-1 overflow-hidden rounded bg-night-700">
                                    <div
                                      className="h-full bg-pitch-500"
                                      style={{
                                        width: `${total > 0 ? (z[i] / total) * 100 : 0}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="w-8 text-right font-bold tabular-nums">
                                    {z[i]}
                                  </span>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section
                  id="hub-panel-passes"
                  data-active={hubTab === "passes"}
                  className="cl-glass-card cl-dh-panel cl-anim-enter"
                >
                  <h2 className="text-lg font-bold">Peta Umpan</h2>
                  <div className="cl-dh-empty mt-3">
                    <p className="text-sm font-bold">
                      Peta umpan belum tersedia — butuh data
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">
                      {analysis.passing.reason}
                    </p>
                  </div>
                  <p className="mt-4 text-sm">
                    Akurasi operan tim (dari MatchStats engine):{" "}
                    <span className="font-bold tabular-nums">
                      {result.homeName} {analysis.passing.teamPassAccuracy[0]}%
                    </span>{" "}
                    ·{" "}
                    <span className="font-bold tabular-nums">
                      {result.awayName} {analysis.passing.teamPassAccuracy[1]}%
                    </span>
                  </p>
                  <div className="mt-4 space-y-3">
                    <StatBar
                      label={`Akurasi operan ${result.homeName}`}
                      value={analysis.passing.teamPassAccuracy[0]}
                      max={100}
                      display={`${analysis.passing.teamPassAccuracy[0]}%`}
                      tone="good"
                    />
                    <StatBar
                      label={`Akurasi operan ${result.awayName}`}
                      value={analysis.passing.teamPassAccuracy[1]}
                      max={100}
                      display={`${analysis.passing.teamPassAccuracy[1]}%`}
                      tone="bad"
                    />
                  </div>
                  <p className="mt-3 text-xs text-zinc-500">
                    Umpan kunci dan pengumpan terbanyak juga belum tersedia —
                    engine tidak mencatat operan per pemain, jadi tidak ada
                    angka yang bisa ditampilkan di sini.
                  </p>
                </section>
                </div>
              </div>

              {/* Strip bawah ala konsep: hanya angka yang benar-benar ada */}
              <div
                className="cl-glass cl-dh-strip mt-4"
                data-testid="analysis-hub-strip"
              >
                <span className="cl-dh-chip">
                  Tembakan: {stats.shots[0] + stats.shots[1]}
                </span>
                <span className="cl-dh-chip">
                  Umpan Kunci: <span>belum tersedia</span>
                </span>
                <span className="cl-dh-chip">
                  Pass Terbanyak: <span>belum tersedia</span>
                </span>
              </div>
            </>
          )}

          {/* ---- RATINGS ---- */}
          {tab === "ratings" && (
            <section className="cl-anim-enter mt-6 cl-glass-card">
              <h2 className="text-lg font-bold">Rating Pemain</h2>
              <p className="mt-1 text-xs text-zinc-500">
                Skala 4,0–10,0 dari kontribusi event + atribut estimasi game.
                Rumus: dasar 6,0; gol +0,9; tembakan +0,05; penyelamatan
                +0,25; clean sheet +0,3; pelanggaran −0,1; kuning −0,3; merah
                −1,0; offside −0,05; hasil tim ±0,2; atribut ±0,3. Tembakan
                tepat sasaran per pemain tidak tersedia dari engine (hanya
                total tim) sehingga tidak dihitung.
              </p>
              <div
                className="mt-4 grid gap-6 md:grid-cols-2"
                data-testid="analysis-ratings"
              >
                {([0, 1] as const).map((team) => (
                  <div key={team}>
                    <h3 className="font-bold">
                      {team === 0 ? result.homeName : result.awayName}
                    </h3>
                    <ul className="mt-2 space-y-1 text-sm">
                      {analysis.ratings
                        .filter((r) => r.team === team)
                        .map((r) => (
                          <li
                            key={r.playerId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-night-700 px-3 py-2"
                            title={r.breakdown}
                          >
                            <span>
                              <span className="font-semibold">{r.name}</span>{" "}
                              <span className="text-xs text-zinc-400">
                                {r.detail}
                                {r.goals > 0 ? ` · ${r.goals} gol` : ""}
                                {r.saves > 0 ? ` · ${r.saves} penyelamatan` : ""}
                                {r.yellow > 0 ? ` · ${r.yellow} kuning` : ""}
                                {r.red > 0 ? ` · ${r.red} merah` : ""}
                              </span>
                            </span>
                            <span
                              className="font-black tabular-nums"
                              data-testid={`analysis-rating-${r.playerId}`}
                            >
                              {r.rating.toFixed(1)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ---- STATS: bar perbandingan dua tim ---- */}
          {tab === "stats" && (
            <>
              <section className="cl-anim-enter mt-6 cl-glass-card">
                <h2 className="text-lg font-bold">Statistik Pertandingan</h2>
                {analysis.crossCheck.consistent ? (
                  <p className="mt-1 text-xs text-zinc-500">
                    Cross-check: gol & tembakan dari event log cocok dengan
                    statistik engine.
                  </p>
                ) : (
                  <p className="mt-1 rounded-lg bg-amber-900/30 px-3 py-2 text-xs text-amber-100">
                    Peringatan cross-check:{" "}
                    {analysis.crossCheck.mismatches.join(" ")}
                  </p>
                )}
                <div className="mt-4 space-y-3" data-testid="analysis-stats">
                  {statRows.map((row) => {
                    const h = parseFloat(row.home) || 0;
                    const a = parseFloat(row.away) || 0;
                    const total = h + a;
                    const homeShare = total > 0 ? (h / total) * 100 : 50;
                    return (
                      <div key={row.label}>
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
                          <span
                            className="text-right font-bold tabular-nums"
                            data-testid={row.testId ? `${row.testId}-home` : undefined}
                          >
                            {row.home}
                          </span>
                          <span className="w-40 text-center text-xs text-zinc-400">
                            {row.label}
                          </span>
                          <span
                            className="font-bold tabular-nums"
                            data-testid={row.testId ? `${row.testId}-away` : undefined}
                          >
                            {row.away}
                          </span>
                        </div>
                        <div
                          className="mt-1 flex h-2 overflow-hidden rounded-full bg-night-700"
                          role="meter"
                          aria-label={`${row.label}: ${row.home} vs ${row.away}`}
                        >
                          <div className="h-full bg-green-500" style={{ width: `${homeShare}%` }} />
                          <div className="h-full flex-1 bg-red-400/70" />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-zinc-500">
                  Kiri (hijau): {result.homeName} · Kanan (merah): {result.awayName}.
                  Semua angka dari MatchStats engine live.
                </p>
              </section>

              <section className="mt-6 cl-glass-card">
                <h2 className="text-lg font-bold">Semua Kejadian</h2>
                <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto text-sm">
                  {[...state.events].reverse().map((e) => (
                    <li key={e.id} className="flex gap-2">
                      <span className="w-12 shrink-0 font-mono text-zinc-400">
                        {formatClock(e.minute * 60 + e.second)}
                      </span>
                      <span className="w-28 shrink-0 text-zinc-400">
                        {EVENT_LABELS[e.type] ?? e.type}
                      </span>
                      <span>
                        {e.playerId ? `${nameOf(e.playerId)} — ` : ""}
                        {EVENT_LABELS[e.type] ?? e.type}
                        {e.type === "shot" &&
                          parseShotXg(e.description) !== null &&
                          ` (xG ${parseShotXg(e.description)?.toFixed(2)})`}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-zinc-500">
                  Deskripsi asli engine kadang memakai nama sintetis (ID pemain)
                  untuk laga hasil replay — nama di atas sudah dipetakan ke
                  database pemain bila tersedia.
                </p>
              </section>
            </>
          )}

          {/* ---- TEAM MEETING pasca-laga (V10 16:00) ---- */}
          {tab === "meeting" && (
            <div className="cl-stagger mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
              <section className="cl-glass-card">
                <h2 className="text-lg font-bold">Team Meeting — Pasca-Laga</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {result.homeName} {result.score[0]} – {result.score[1]}{" "}
                  {result.awayName} · Ruang ganti, seusai laga.
                </p>
                <p className="mt-3 text-sm text-zinc-300">
                  Saran asisten:{" "}
                  <strong>
                    {TEAM_TALKS.find((t) => t.kind === recommendedTalk)?.label}
                  </strong>{" "}
                  {result.score[0] > result.score[1]
                    ? "— tim menang, jaga momentum."
                    : result.score[0] < result.score[1]
                      ? "— tim kalah, tuntut reaksi di laga berikutnya."
                      : "— hasil imbang, evaluasi tanpa menyalahkan."}
                </p>
                <div className="mt-4 space-y-2">
                  {TEAM_TALKS.map((t) => (
                    <button
                      key={t.kind}
                      type="button"
                      onClick={() => saveMeeting(t.kind)}
                      data-testid={`team-meeting-${t.kind}`}
                      className={`w-full rounded-xl border px-4 py-3 text-left ${
                        meetingTalk === t.kind
                          ? "border-pitch-500 bg-pitch-600/20"
                          : "border-night-600 bg-night-700 hover:border-pitch-500"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold">{t.label}</span>
                        {t.kind === recommendedTalk && (
                          <span className="rounded-full bg-pitch-600 px-2 py-0.5 text-xs font-bold text-white">
                            Disarankan
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-sm text-zinc-400">
                        {t.description}{" "}
                        <span className="text-zinc-500">({t.engineEffect})</span>
                      </span>
                    </button>
                  ))}
                </div>
                {meetingNote && (
                  <p
                    className="mt-4 rounded-xl bg-green-900/30 px-4 py-3 text-sm text-green-100"
                    role="status"
                    data-testid="team-meeting-saved"
                  >
                    {meetingNote}
                  </p>
                )}
                <p className="mt-3 text-xs text-zinc-500">
                  Team meeting dicatat di perangkat ini (bukan data engine).
                  Efek ke laga berikutnya tetap lewat Team Talk pra-laga di
                  match shell — pesan di sini bisa kamu ulangi di sana.
                </p>
              </section>

              <section className="cl-glass-card">
                <h2 className="text-lg font-bold">Reaksi Pemain</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Mood di bawah ini diturunkan dari rating laga (≥7,5 Senang,
                  6,5–7,5 Netral, &lt;6,5 Kecewa) — bukan data body language
                  engine.
                </p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {[...analysis.ratings]
                    .sort((a, b) => b.rating - a.rating)
                    .slice(0, 8)
                    .map((r) => {
                      const mood =
                        r.rating >= 7.5
                          ? "Senang"
                          : r.rating >= 6.5
                            ? "Netral"
                            : "Kecewa";
                      return (
                        <li
                          key={r.playerId}
                          className="rounded-xl bg-night-700 px-3 py-2 text-sm"
                        >
                          <span className="font-semibold">{r.name}</span>{" "}
                          <span className="text-xs text-zinc-400">
                            {r.detail} · {r.rating.toFixed(1)}
                          </span>
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${
                              mood === "Senang"
                                ? "bg-green-600/30 text-green-300"
                                : mood === "Netral"
                                  ? "bg-zinc-600/50 text-zinc-200"
                                  : "bg-red-600/30 text-red-300"
                            }`}
                          >
                            {mood}
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </section>
            </div>
          )}
        </>
      ) : (
        <div className="mt-6 cl-glass-card">
          <h2 className="font-bold">Statistik detail tidak tersedia</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Pertandingan ini hanya menyimpan skor akhir. Laporan statistik
            lengkap (event, rating, heatmap) butuh MatchState engine live —
            tersedia untuk pertandingan live yang dimainkan setelah fitur
            analisis aktif, atau lewat replay deterministik bila
            konfigurasinya tersimpan.
          </p>
          <Link
            href="/play"
            className="cl-btn-primary mt-4"
          >
            Main pertandingan baru →
          </Link>
        </div>
      )}

      {/* Status settlement career */}
      {result.source === "career" && (
        <section
          className="mt-6 cl-glass-card"
          data-testid="analysis-settlement"
        >
          <h2 className="text-lg font-bold">Integrasi Career</h2>
          {settlementInfo ? (
            <div className="mt-2 text-sm">
              <p>
                Status settlement:{" "}
                <span className="font-bold">
                  {settlementInfo.settled
                    ? "Tercatat sekali di career (idempotency key = matchId)"
                    : "Belum tercatat di career"}
                </span>
              </p>
              <p className="mt-1">
                Gol/assist pemain:{" "}
                <span className="font-bold">
                  {settlementInfo.scorersSettled
                    ? "sudah diterapkan"
                    : "belum diterapkan (butuh event log)"}
                </span>
              </p>
              {settlementInfo.tablePoints !== null && (
                <p className="mt-1">
                  Poin klub manajer di klasemen (parsial — hanya laga yang
                  dimainkan):{" "}
                  <span className="font-bold tabular-nums">
                    {settlementInfo.tablePoints}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-400">
              Settlement career dicatat saat hasil disimpan (hook di
              match-store). Buka Data Hub untuk melihat klasemen lengkap.
            </p>
          )}
          <Link
            href="/analysis/hub"
            className="mt-3 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Buka Data Hub →
          </Link>
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Link
          href="/analysis/hub"
          className="rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold"
        >
          ← Data Hub
        </Link>
        <Link
          href="/play"
          className="rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold"
        >
          Play Center
        </Link>
      </div>
    </main>
  );
}
