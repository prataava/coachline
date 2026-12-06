// COACHLINE Phase 3 — Watch Match di shell game (QUICKPLAY-WATCH).
// Daftar pertandingan tersimpan (coachline:match-results + detail)
// → Full Match Replay (replay deterministik yang ada), Highlights,
// Tactical View, Match Statistics, Player Performance — SEMUA dari
// data nyata yang tersimpan.
//
// SUMBER DATA (jujur, ditampilkan di UI):
// - "stored": MatchState final tersimpan per matchId.
// - "replay": direkonstruksi deterministik dari konfigurasi tersimpan
//   (seed sama = state sama); skor replay DIVERIFIKASI terhadap skor
//   tersimpan — bila berbeda, replay DITOLAK dan tampilan jatuh ke
//   score-only.
// - "score-only": tanpa detail maupun konfigurasi yang bisa di-replay
//   (mis. laga Direct Play — input manusia tidak tercatat) — hanya skor.
// Bila tidak ada laga tersimpan: state kosong yang jujur, bukan dummy.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { getPlayersByClub } from "@/lib/data/loader";
import type { Player } from "@/lib/data/types";
import {
  activeCareerId,
  loadMatchConfig,
  loadMatchDetail,
  loadMatchResults,
  loadMatchResultsForCareer,
  saveMatchDetail,
} from "@/lib/play/match-store";
import type { MatchConfig, StoredMatchResult } from "@/app/play/types";
import type { MatchDetail } from "@/lib/analysis/types";
import type { MatchState } from "@/lib/engine/live/types";
import {
  buildActionZones,
  buildHeatmap,
  computePlayerRatings,
  crossCheckStats,
  extractGoals,
  extractHighlights,
} from "@/lib/analysis/aggregate";
import {
  canReplay,
  replayMatchAsync,
  verifyReplay,
  withRealPlayers,
} from "@/lib/analysis/replay";
import type { ReplayProgress } from "@/lib/analysis/replay";
import { ClubCrest } from "@/components/game/identity";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import { PitchLines } from "@/components/game/ui-kit/PitchLines";
import { RCheck } from "../r-icons";
import "./watch.css";

type TabId = "replay" | "highlights" | "tactical" | "stats" | "players";

const TABS: { id: TabId; label: string }[] = [
  { id: "replay", label: "Full Match Replay" },
  { id: "highlights", label: "Highlights" },
  { id: "tactical", label: "Tactical View" },
  { id: "stats", label: "Match Statistics" },
  { id: "players", label: "Player Performance" },
];

/** Label asal laga — jangan samakan Classic/Draft dengan Quick. */
function sourceLabel(source: StoredMatchResult["source"]): string {
  switch (source) {
    case "career":
      return "Career";
    case "classic":
      return "Classic";
    case "draft":
      return "Draft";
    default:
      return "Quick";
  }
}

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

const STAT_ROWS: {
  key: keyof MatchState["stats"];
  label: string;
  format?: (v: number) => string;
}[] = [
  { key: "possession", label: "Penguasaan bola", format: (v) => `${v.toFixed(1)}%` },
  { key: "shots", label: "Tembakan" },
  { key: "shotsOnTarget", label: "Tembakan tepat sasaran" },
  { key: "xG", label: "xG", format: (v) => v.toFixed(2) },
  { key: "passAccuracy", label: "Akurasi operan", format: (v) => `${v.toFixed(1)}%` },
  { key: "tackles", label: "Tekel" },
  { key: "interceptions", label: "Intersep" },
  { key: "fouls", label: "Pelanggaran" },
  { key: "corners", label: "Sepak pojok" },
  { key: "offsides", label: "Offside" },
];

export default function WatchScreen() {
  const [results, setResults] = useState<StoredMatchResult[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<StoredMatchResult | null>(null);
  const [config, setConfig] = useState<MatchConfig | null>(null);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [statusNote, setStatusNote] = useState("");
  const [progress, setProgress] = useState<ReplayProgress | null>(null);
  const [playerMap, setPlayerMap] = useState<Map<string, Player>>(new Map());
  const [tab, setTab] = useState<TabId>("replay");
  const [minute, setMinute] = useState(0);
  const replayStartedRef = useRef(false);
  /** true bila daftar di bawah hanya laga karier aktif (bukan arsip global). */
  const [careerScoped, setCareerScoped] = useState(false);

  useEffect(() => {
    // Scope karier (R3-mixing): bila ada karier aktif, Watch hanya
    // menampilkan laga karier itu — hasil karier lain / Quick / Classic /
    // Draft tidak tercampur. Tanpa karier aktif, tampilkan semua
    // (arsip global).
    try {
      const id = activeCareerId();
      if (id) {
        setResults(loadMatchResultsForCareer(id));
        setCareerScoped(true);
      } else {
        setResults(loadMatchResults());
      }
    } catch {
      setResults(loadMatchResults());
    }
    setStatus("loading");
  }, []);

  const loadMatch = useCallback((matchId: string) => {
    replayStartedRef.current = false;
    setSelectedId(matchId);
    setDetail(null);
    setConfig(null);
    setProgress(null);
    setMinute(0);
    setTab("replay");
    // Cari di daftar yang sudah ter-scope (bukan store global mentah)
    // agar laga karier lain tidak bisa dibuka dari layar ini.
    const found = results.find((r) => r.matchId === matchId) ?? null;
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
    replayStartedRef.current = true;
    setStatus("replaying");
    (async () => {
      try {
        const [homeSquad, awaySquad] = await Promise.all([
          getPlayersByClub(cfg.home.clubId),
          getPlayersByClub(cfg.away.clubId),
        ]);
        const map = new Map<string, Player>();
        for (const p of [...homeSquad, ...awaySquad]) map.set(p.id, p);
        setPlayerMap(map);
        // W1: bila getPlayersByClub mengembalikan [] (klub historis /
        // skuad draft tidak ada di database modern), withRealPlayers
        // akan menimpa `players` eksplisit di config dengan [] — nama
        // legenda/draft hilang dan replay rusak. Dalam kasus itu pakai
        // config apa adanya: config sudah membawa `players` eksplisit.
        const hasRealSquads = homeSquad.length > 0 && awaySquad.length > 0;
        const replayConfig = hasRealSquads
          ? withRealPlayers(cfg, homeSquad, awaySquad)
          : cfg;
        const state = await replayMatchAsync(replayConfig, setProgress);
        const outcome = verifyReplay(state, found);
        if (!outcome.verified) {
          setStatus("replay-failed");
          setStatusNote(
            `Skor replay (${outcome.replayScore[0]}–${outcome.replayScore[1]}) berbeda dari skor tersimpan (${outcome.storedScore[0]}–${outcome.storedScore[1]}). Replay ditolak — tampilan hanya skor tersimpan.`,
          );
          return;
        }
        const reconstructed: MatchDetail = {
          matchId,
          source: "replay",
          state,
          capturedAt: new Date().toISOString(),
          replayVerified: true,
        };
        saveMatchDetail(reconstructed);
        setDetail(reconstructed);
        setStatus("ready");
      } catch (e) {
        setStatus("replay-failed");
        setStatusNote(
          e instanceof Error ? e.message : "Replay gagal dijalankan.",
        );
      }
    })();
  }, [results]);

  // Muat nama pemain untuk detail tersimpan (tanpa replay).
  useEffect(() => {
    if (!detail || !config || playerMap.size > 0) return;
    Promise.all([
      getPlayersByClub(config.home.clubId),
      getPlayersByClub(config.away.clubId),
    ])
      .then(([h, a]) => {
        const map = new Map<string, Player>();
        for (const p of [...h, ...a]) map.set(p.id, p);
        setPlayerMap(map);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, config]);

  const state: MatchState | null = detail?.state ?? null;
  const nameOf = useCallback(
    (playerId?: string): string => {
      if (!playerId) return "—";
      return (
        playerMap.get(playerId)?.name ??
        state?.players.find((p) => p.id === playerId)?.name ??
        playerId
      );
    },
    [playerMap, state],
  );

  const goals = useMemo(
    () => (state ? extractGoals(state, nameOf) : []),
    [state, nameOf],
  );
  const highlights = useMemo(
    () => (state ? extractHighlights(state, nameOf) : []),
    [state, nameOf],
  );
  const ratings = useMemo(() => {
    if (!state || !config) return [];
    return computePlayerRatings(state, playerMap, {
      home: config.home.lineup,
      away: config.away.lineup,
    });
  }, [state, config, playerMap]);
  const heatmap = useMemo(
    () => (state ? buildHeatmap(state) : null),
    [state],
  );
  const zones = useMemo(
    () =>
      state && result ? buildActionZones(state, result.durationMinutes) : null,
    [state, result],
  );
  const crossCheck = useMemo(
    () => (state ? crossCheckStats(state) : null),
    [state],
  );

  const maxMinute = result?.durationMinutes ?? 90;
  const scoreAtMinute = useMemo<[number, number]>(() => {
    let h = 0;
    let a = 0;
    for (const g of goals) {
      if (g.minute <= minute) {
        if (g.team === 0) h += 1;
        else a += 1;
      }
    }
    return [h, a];
  }, [goals, minute]);
  const eventsUpToMinute = useMemo(
    () => (state ? state.events.filter((e) => e.minute <= minute) : []),
    [state, minute],
  );

  return (
    <div className="wt-wrap cl-anim-enter" data-testid="watch-screen">
      <header className="wt-head">
        <p className="wt-eyebrow">COACHLINE · WATCH MATCH</p>
        <h1>Watch Match</h1>
        <p className="wt-sub">
          Tonton ulang pertandingan yang sudah dimainkan — replay
          deterministik, highlights, taktik, statistik, dan rating pemain.
          Semua dari data laga yang tersimpan.
        </p>
      </header>

      <div className="wt-layout">
        {/* Daftar laga tersimpan */}
        <aside className="wt-list cl-glass" aria-label="Daftar pertandingan">
          <h2>Pertandingan Tersimpan ({results.length})</h2>
          {careerScoped && (
            <p className="wt-muted">
              Hanya laga karier aktif — hasil karier lain tidak tercampur.
            </p>
          )}
          {results.length === 0 ? (
            <div data-testid="watch-empty" className="wt-empty cl-glass">
              <div className="wt-empty-art" aria-hidden="true">
                <PitchLines orientation="horizontal" />
                <span className="wt-empty-ball" />
              </div>
              <p>
                {careerScoped
                  ? "Belum ada pertandingan karier aktif yang tersimpan. Mainkan dulu satu laga Career — hasilnya akan muncul di sini dan bisa ditonton ulang."
                  : "Belum ada pertandingan tersimpan. Mainkan dulu satu laga di Quick Play — hasilnya akan muncul di sini dan bisa ditonton ulang."}
              </p>
              <Link
                href={careerScoped ? "/play/career" : "/game/quickplay"}
                className="wt-cta"
              >
                {careerScoped ? "Buka Career →" : "Buka Quick Play →"}
              </Link>
            </div>
          ) : (
            <ul>
              {results.map((r) => (
                <li key={r.matchId}>
                  <button
                    type="button"
                    onClick={() => loadMatch(r.matchId)}
                    data-testid={`watch-match-${r.matchId}`}
                    aria-pressed={selectedId === r.matchId}
                    className={`wt-item ${selectedId === r.matchId ? "wt-item-active" : ""}`}
                  >
                    <span className="wt-item-score">
                      {r.homeName} {r.score[0]}–{r.score[1]} {r.awayName}
                    </span>
                    <span className="wt-item-meta">
                      {new Date(r.playedAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      · {sourceLabel(r.source)} ·{" "}
                      {r.mode === "direct" ? "Direct Play" : "Coach Mode"} ·{" "}
                      {r.durationMinutes} mnt · {r.stadium}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Detail laga terpilih */}
        <section className="wt-detail cl-glass" aria-label="Detail pertandingan">
          {!selectedId ? (
            <p className="wt-muted" data-testid="watch-no-selection">
              Pilih satu pertandingan dari daftar untuk menonton ulang.
            </p>
          ) : status === "loading" || status === "replaying" ? (
            <div data-testid="watch-replaying">
              <p>
                {status === "replaying"
                  ? `Merekonstruksi ulang laga (replay deterministik)… ${progress?.percent ?? 0}%`
                  : "Memuat pertandingan…"}
              </p>
              <p className="wt-muted">
                Replay menjalankan ulang engine dengan seed yang sama — skor
                hasil replay diverifikasi terhadap skor tersimpan.
              </p>
            </div>
          ) : status === "not-found" ? (
            <p>Pertandingan tidak ditemukan di penyimpanan.</p>
          ) : status === "score-only" || status === "replay-failed" ? (
            <div data-testid="watch-score-only">
              <h2>
                {result?.homeName} {result?.score[0]}–{result?.score[1]}{" "}
                {result?.awayName}
              </h2>
              <p>
                Hanya skor tersimpan yang bisa ditampilkan. {statusNote}
              </p>
              <p className="wt-muted">
                Detail lengkap (event log, statistik, rating) tidak tersedia
                untuk laga ini — bukan data dummy.
              </p>
              <p className="wt-muted">
                <Link href="/game/quickplay" className="wt-link">
                  Buka Quick Play →
                </Link>{" "}
                ·{" "}
                <button
                  type="button"
                  className="wt-link"
                  onClick={() => {
                    setSelectedId(null);
                    setResult(null);
                    setDetail(null);
                    setConfig(null);
                    setStatus("loading");
                  }}
                >
                  ← Kembali ke daftar
                </button>
              </p>
            </div>
          ) : state && result ? (
            <div data-testid="watch-detail">
              <div className="wt-scoreboard">
                <TeamCrest name={result.homeName} />
                <h2 data-testid="watch-title">
                  {result.homeName}{" "}
                  {detail?.shootout
                    ? `${result.score[0] - detail.shootout.score[0]}–${result.score[1] - detail.shootout.score[1]} (pen. ${detail.shootout.score[0]}–${detail.shootout.score[1]})`
                    : `${result.score[0]}–${result.score[1]}`}{" "}
                  {result.awayName}
                </h2>
                <TeamCrest name={result.awayName} />
              </div>
              <p className="wt-source" data-testid="watch-source">
                Sumber data:{" "}
                {detail?.source === "stored"
                  ? "tersimpan saat laga selesai (paling tepercaya)"
                  : "replay deterministik — skor terverifikasi sama dengan skor tersimpan"}
                {detail?.replayVerified ? (<><RCheck size={13} /> terverifikasi</>) : ""}
                {" · "}
                {result.stadium} · {result.durationMinutes} menit
              </p>

              <div className="wt-tabs" role="tablist" aria-label="Tampilan laga">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    data-testid={`watch-tab-${t.id}`}
                    className={`wt-tab ${tab === t.id ? "wt-tab-active" : ""}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "replay" && (
                <div data-testid="watch-replay" className="wt-replay-grid">
                  <div className="wt-replay-left">
                    <div className="wt-scrub">
                      <label htmlFor="wt-minute" data-testid="watch-minute-label">
                        Menit {minute} — skor {scoreAtMinute[0]}–
                        {scoreAtMinute[1]}
                      </label>
                      <input
                        id="wt-minute"
                        type="range"
                        min={0}
                        max={maxMinute}
                        value={minute}
                        onChange={(e) => setMinute(Number(e.target.value))}
                        data-testid="watch-minute"
                        aria-label="Menit replay"
                      />
                      <div className="wt-scrub-btns">
                        <button
                          type="button"
                          onClick={() => setMinute(0)}
                          className="wt-btn-small"
                        >
                          ⏮ Awal
                        </button>
                        <button
                          type="button"
                          onClick={() => setMinute(maxMinute)}
                          className="wt-btn-small"
                        >
                          Full-time ⏭
                        </button>
                      </div>
                    </div>
                    <div className="wt-pitch" aria-label="Posisi akhir pemain">
                      <PitchLines orientation="horizontal" />
                      {state.players
                        .filter((p) => p.team === 0)
                        .map((p) => (
                          <span
                            key={p.id}
                            className="wt-dot wt-dot-home"
                            style={{
                              left: `${(p.x / 105) * 100}%`,
                              top: `${(p.y / 68) * 100}%`,
                            }}
                            title={`${p.name} (${p.position})`}
                          >
                            {p.position}
                          </span>
                        ))}
                      {state.players
                        .filter((p) => p.team === 1)
                        .map((p) => (
                          <span
                            key={p.id}
                            className="wt-dot wt-dot-away"
                            style={{
                              left: `${(p.x / 105) * 100}%`,
                              top: `${(p.y / 68) * 100}%`,
                            }}
                            title={`${p.name} (${p.position})`}
                          >
                            {p.position}
                          </span>
                        ))}
                    </div>
                    <p className="wt-muted">
                      Timeline event sampai menit {minute} (
                      {eventsUpToMinute.length} event). Posisi pemain di
                      lapangan adalah posisi akhir laga — engine tidak
                      menyimpan posisi per menit.
                    </p>
                  </div>
                  <div className="wt-replay-right">
                    <h3 className="wt-h3 wt-h3-first">Timeline Event</h3>
                    <ol className="wt-events">
                      {eventsUpToMinute.map((e) => (
                        <li key={e.id} className="wt-event">
                          <span className="wt-event-min">
                            {e.minute}&apos;
                          </span>
                          <span className="wt-event-type">
                            {EVENT_LABELS[e.type] ?? e.type}
                          </span>
                          <span>{e.description}</span>
                        </li>
                      ))}
                      {eventsUpToMinute.length === 0 && (
                        <li className="wt-muted">
                          Belum ada event sampai menit ini.
                        </li>
                      )}
                    </ol>
                  </div>
                </div>
              )}

              {tab === "highlights" && (
                <div data-testid="watch-highlights">
                  {highlights.length === 0 ? (
                    <p className="wt-muted">
                      Tidak ada momen kunci (gol, penalti, penyelamatan,
                      kartu, tembakan) di event log laga ini.
                    </p>
                  ) : (
                    <ol className="wt-events">
                      {highlights.map((h) => (
                        <li key={h.id} className="wt-event">
                          <span className="wt-event-min">
                            {h.minute}&apos;
                          </span>
                          <span className="wt-event-type">{h.label}</span>
                          <button
                            type="button"
                            className="wt-link"
                            onClick={() => {
                              setTab("replay");
                              setMinute(h.jumpMinute);
                            }}
                          >
                            Lihat di replay →
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  <h3 className="wt-h3">Timeline Gol</h3>
                  {goals.length === 0 ? (
                    <p className="wt-muted">Laga ini tanpa gol.</p>
                  ) : (
                    <ol className="wt-events">
                      {goals.map((g, i) => (
                        <li key={`${g.minute}-${i}`} className="wt-event">
                          <span className="wt-event-min">
                            {g.minute}&apos;
                          </span>
                          <span>
                            {g.scorerName} ({g.team === 0 ? result.homeName : result.awayName})
                            — skor {g.scoreAfter}
                            {g.xg !== null ? ` · xG ${g.xg.toFixed(2)}` : ""}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {tab === "tactical" && (
                <div data-testid="watch-tactical">
                  <p>
                    Formasi: {config?.home.formation ?? "—"} (
                    {result.homeName}) vs {config?.away.formation ?? "—"} (
                    {result.awayName})
                  </p>
                  {zones && (
                    <div>
                      <h3 className="wt-h3">Zona Aksi (perkiraan)</h3>
                      <p className="wt-muted">{zones.note}</p>
                      {([0, 1] as const).map((t) => (
                        <div key={t} className="wt-zone">
                          <span className="wt-zone-team">
                            {t === 0 ? result.homeName : result.awayName}
                          </span>
                          <div className="wt-zone-bars">
                            {["Bertahan", "Tengah", "Serang"].map((label, z) => {
                              const total =
                                zones.zones[t][0] +
                                zones.zones[t][1] +
                                zones.zones[t][2];
                              const pct =
                                total > 0
                                  ? Math.round(
                                      (zones.zones[t][z] / total) * 100,
                                    )
                                  : 0;
                              return (
                                <div key={label} className="wt-zone-row">
                                  <span>{label}</span>
                                  <div className="wt-zone-bar">
                                    <div
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span>{pct}%</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {heatmap && (
                    <div>
                      <h3 className="wt-h3">Heatmap (perkiraan)</h3>
                      <p className="wt-muted">{heatmap.note}</p>
                      <div
                        className="wt-heat"
                        style={{
                          gridTemplateColumns: `repeat(${heatmap.cols}, 1fr)`,
                        }}
                      >
                        {heatmap.counts.flat().map((v, i) => (
                          <div
                            key={i}
                            className="wt-heat-cell"
                            style={{
                              opacity:
                                heatmap.max > 0 ? 0.15 + (v / heatmap.max) * 0.85 : 0.15,
                            }}
                            title={`${v} event/posisi`}
                          >
                            {v}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="wt-muted">
                    Passing network tidak tersedia: engine live tidak mencatat
                    event operan per pemain — hanya akurasi operan per tim
                    (lihat tab Statistik).
                  </p>
                </div>
              )}

              {tab === "stats" && (
                <div data-testid="watch-stats">
                  <div className="wt-vs">
                    <VsBar
                      label="Penguasaan bola"
                      home={state.stats.possession[0]}
                      away={state.stats.possession[1]}
                      max={100}
                      format={(v) => `${v.toFixed(1)}%`}
                    />
                    <VsBar
                      label="Tembakan"
                      home={state.stats.shots[0]}
                      away={state.stats.shots[1]}
                      max={Math.max(state.stats.shots[0], state.stats.shots[1], 1)}
                    />
                    <VsBar
                      label="xG"
                      home={state.stats.xG[0]}
                      away={state.stats.xG[1]}
                      max={Math.max(state.stats.xG[0], state.stats.xG[1], 0.5)}
                      format={(v) => v.toFixed(2)}
                    />
                    <VsBar
                      label="Akurasi operan"
                      home={state.stats.passAccuracy[0]}
                      away={state.stats.passAccuracy[1]}
                      max={100}
                      format={(v) => `${v.toFixed(1)}%`}
                    />
                  </div>
                  <table className="wt-table">
                    <thead>
                      <tr>
                        <th>Statistik</th>
                        <th>{result.homeName}</th>
                        <th>{result.awayName}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {STAT_ROWS.map((row) => (
                        <tr key={row.key}>
                          <td>{row.label}</td>
                          <td>
                            {row.format
                              ? row.format(state.stats[row.key][0])
                              : state.stats[row.key][0]}
                          </td>
                          <td>
                            {row.format
                              ? row.format(state.stats[row.key][1])
                              : state.stats[row.key][1]}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td>Gol</td>
                        <td>{state.score[0]}</td>
                        <td>{state.score[1]}</td>
                      </tr>
                    </tbody>
                  </table>
                  {crossCheck && (
                    <p className="wt-muted">
                      Cross-check: {crossCheck.consistent
                        ? "statistik konsisten dengan event log."
                        : `perbedaan terdeteksi — ${crossCheck.mismatches.join("; ")}`}
                    </p>
                  )}
                  <p className="wt-muted">
                    <Link href={`/analysis/match/${result.matchId}`}>
                      Buka laporan analisis lengkap →
                    </Link>
                  </p>
                </div>
              )}

              {tab === "players" && (
                <div data-testid="watch-players">
                  {ratings.length === 0 ? (
                    <p className="wt-muted">
                      Rating tidak bisa dihitung — peta pemain belum termuat.
                    </p>
                  ) : (
                    <table className="wt-table">
                      <thead>
                        <tr>
                          <th>Pemain</th>
                          <th>Tim</th>
                          <th>Pos</th>
                          <th>Rating</th>
                          <th>Gol</th>
                          <th>Tembakan</th>
                          <th>Penyl.</th>
                          <th>Pelanggaran</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ratings.map((r) => (
                          <tr key={r.playerId}>
                            <td>{r.name}</td>
                            <td>
                              {r.team === 0 ? result.homeName : result.awayName}
                            </td>
                            <td>{r.position}</td>
                            <td>
                              {r.played ? r.rating.toFixed(1) : "—"}
                              {r.played && (
                                <span
                                  className="wt-muted"
                                  title={r.breakdown}
                                >
                                  {" "}
                                  ⓘ
                                </span>
                              )}
                            </td>
                            <td>{r.goals}</td>
                            <td>{r.shots}</td>
                            <td>{r.saves}</td>
                            <td>{r.fouls}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <p className="wt-muted">
                    Rating 4.0–10.0 dari kontribusi event + atribut (dasar
                    6.0; gol +0.9, penyelamatan +0.25, kartu −0.3/−1.0).
                    Cadangan tak terpakai tidak mendapat rating.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function TeamCrest({ name }: { name: string }) {
  const colours = clubColours(name);
  const style = clubCrestStyle(name);
  return (
    <ClubCrest
      name={name}
      primary={colours.primary}
      secondary={colours.secondary}
      shape={style.shape}
      pattern={style.pattern}
      size={44}
    />
  );
}

/** Bar perbandingan dua tim (kandang kiri hijau, tandang kanan merah). */
function VsBar({
  label,
  home,
  away,
  max,
  format = (v: number) => String(v),
}: {
  label: string;
  home: number;
  away: number;
  max: number;
  format?: (v: number) => string;
}) {
  const hp = max > 0 ? Math.min(100, (home / max) * 100) : 0;
  const ap = max > 0 ? Math.min(100, (away / max) * 100) : 0;
  return (
    <div className="wt-vs-row">
      <span className="wt-vs-val">{format(home)}</span>
      <div className="wt-vs-mid">
        <div className="wt-vs-bar wt-vs-bar-home">
          <div style={{ width: `${hp}%` }} />
        </div>
        <span className="wt-vs-label">{label}</span>
        <div className="wt-vs-bar wt-vs-bar-away">
          <div style={{ width: `${ap}%` }} />
        </div>
      </div>
      <span className="wt-vs-val">{format(away)}</span>
    </div>
  );
}
