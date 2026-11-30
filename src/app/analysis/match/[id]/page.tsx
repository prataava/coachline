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
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">
          Laporan Pertandingan
        </h1>
        {status === "replaying" ? (
          <div className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6">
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
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">
          Laporan tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Tidak ada hasil tersimpan untuk ID pertandingan {matchId}.
        </p>
        <Link
          href="/analysis/hub"
          className="mt-4 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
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

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
        <Link href="/analysis/hub" className="hover:text-zinc-300">
          Data Hub
        </Link>{" "}
        / Laporan Pertandingan
      </p>
      <h1 className="mt-2 text-3xl font-black tracking-tight">
        {result.homeName} vs {result.awayName}
      </h1>
      <p className="mt-1 text-sm text-zinc-400">
        {result.stadium} · {result.durationMinutes} menit ·{" "}
        {result.mode === "direct" ? "Direct Play" : "Coach Mode"} ·{" "}
        {result.engine === "live" ? "Engine live" : "Simulasi Phase 1"} ·{" "}
        {new Date(result.playedAt).toLocaleString("id-ID")}
      </p>

      {/* Skor akhir */}
      <div className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6 text-center">
        <p
          className="text-5xl font-black tabular-nums"
          data-testid="analysis-score"
        >
          {result.score[0]} – {result.score[1]}
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          {result.homeName} vs {result.awayName}
        </p>
        <p className="mt-3 text-xs text-zinc-500" data-testid="analysis-source">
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

      {!state || !analysis ? (
        <div className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6">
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
            className="mt-4 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Main pertandingan baru →
          </Link>
        </div>
      ) : (
        <>
          {/* Statistik lengkap */}
          <section className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6">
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
            <div
              className="mt-4 space-y-2"
              data-testid="analysis-stats"
            >
              {statRows.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm"
                >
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
              ))}
            </div>
            <p className="mt-3 text-xs text-zinc-500">
              Kiri: {result.homeName} · Kanan: {result.awayName}. Semua angka
              dari MatchStats engine live.
            </p>
          </section>

          {/* Timeline gol + highlights */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-night-600 bg-night-800 p-6">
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

            <section className="rounded-2xl border border-night-600 bg-night-800 p-6">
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

          {/* Rating pemain */}
          <section className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6">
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

          {/* Heatmap + zona aksi */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-night-600 bg-night-800 p-6">
              <h2 className="text-lg font-bold">Heatmap</h2>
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
                <select
                  value={heatPlayer}
                  onChange={(e) => setHeatPlayer(e.target.value)}
                  className="rounded-lg bg-night-700 px-3 py-1.5 text-xs font-semibold"
                  aria-label="Heatmap per pemain"
                >
                  <option value="">Semua pemain tim</option>
                  {heatPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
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
                </svg>
                <p className="mt-2 text-xs text-zinc-500">
                  {analysis.heatmap.total} titik (event + posisi akhir) ·{" "}
                  {heatPlayer
                    ? `pemain: ${nameOf(heatPlayer)}`
                    : `tim: ${heatTeam === 0 ? result.homeName : result.awayName}`}
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-night-600 bg-night-800 p-6">
              <h2 className="text-lg font-bold">Zona Aksi</h2>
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

              <h3 className="mt-6 font-bold">Passing Network</h3>
              <p className="mt-1 text-sm text-zinc-400">
                {analysis.passing.reason}
              </p>
              <p className="mt-2 text-sm">
                Akurasi operan tim (dari MatchStats engine):{" "}
                <span className="font-bold tabular-nums">
                  {result.homeName} {analysis.passing.teamPassAccuracy[0]}%
                </span>{" "}
                ·{" "}
                <span className="font-bold tabular-nums">
                  {result.awayName} {analysis.passing.teamPassAccuracy[1]}%
                </span>
              </p>
            </section>
          </div>

          {/* Daftar kejadian lengkap */}
          <section className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6">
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

      {/* Status settlement career */}
      {result.source === "career" && (
        <section
          className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6"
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
            className="mt-3 inline-block rounded-xl bg-pitch-600 px-5 py-2 text-sm font-semibold text-white"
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
