// COACHLINE Phase 3 — Layar Challenge (CHALLENGE-TRAINING).
//
// Daftar skenario → detail (liga + klub otomatis dari data nyata) →
// mulai → hub challenge (objectives, klasemen simulasi, hasil pekan,
// log). Tiap pekan dimainkan lewat match engine Phase 1 via
// playNextRound di challenge-store — hasil dari engine, bukan angka
// acak. Atribut pemain ESTIMASI GAME; klasemen awal SIMULASI (28
// pekan) — keduanya dilabeli jelas di UI.
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CHALLENGE_SCENARIOS,
  COMING_SOON_SCENARIOS,
  createChallenge,
  deleteChallenge,
  formatEuro,
  getScenarioMeta,
  listChallengeSlots,
  loadChallenge,
  pickScenarioClub,
  playNextRound,
  saveChallenge,
  sortTable,
  tablePosition,
  type ChallengeGame,
  type ChallengeScenarioId,
  type ChallengeScenarioMeta,
  type ChallengeSlotSummary,
} from "@/lib/game/challenge-store";
import { getLeagues, loadLeague } from "@/lib/data/loader";
import type { Club, League, Player } from "@/lib/data/types";
import { ConfirmDialog, GameSelect } from "@/components/game/ui-kit";
import { RCheck, RCircle, RRestart } from "../r-icons";

/** Gradien ilustrasi per skenario (original, bukan aset game lain). */
const SCENARIO_ART: Record<string, string> = {
  "avoid-relegation": "linear-gradient(135deg, #7f1d1d, #dc2626 55%, #fca5a5)",
  "injury-crisis": "linear-gradient(135deg, #78350f, #d97706 55%, #fcd34d)",
  "win-league": "linear-gradient(135deg, #14532d, #16a34a 55%, #86efac)",
  "underdog-champion": "linear-gradient(135deg, #4c1d95, #8b5cf6 55%, #c4b5fd)",
  "financial-crisis": "linear-gradient(135deg, #1f2937, #6b7280 55%, #d1d5db)",
  "clean-sheet-streak": "linear-gradient(135deg, #134e4a, #0d9488 55%, #5eead4)",
  "top-scorer-race": "linear-gradient(135deg, #7c2d12, #ea580c 55%, #fdba74)",
  comeback: "linear-gradient(135deg, #1e3a8a, #2563eb 55%, #93c5fd)",
};

interface LeagueData {
  league: League;
  clubs: Club[];
  squads: Record<string, Player[]>;
  clubsById: Record<string, Club>;
}

async function loadLeagueData(leagueId: string): Promise<LeagueData> {
  const file = await loadLeague(leagueId);
  const clubs = [...file.clubs].sort((a, b) => a.name.localeCompare(b.name));
  const squads: Record<string, Player[]> = {};
  for (const club of clubs) {
    squads[club.id] = file.players.filter((p) => p.clubId === club.id);
  }
  return {
    league: file.league,
    clubs,
    squads,
    clubsById: Object.fromEntries(clubs.map((c) => [c.id, c])),
  };
}

const DIFFICULTY_LABEL: Record<string, string> = {
  Mudah: "Mudah",
  Normal: "Normal",
  Sulit: "Sulit",
  Legendaris: "Legendaris",
};

export default function ChallengeScreen() {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [leagueId, setLeagueId] = useState("premier-league");
  const [leagueData, setLeagueData] = useState<LeagueData | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState<ChallengeScenarioId | null>(null);
  const [active, setActive] = useState<ChallengeGame | null>(null);
  const [slots, setSlots] = useState<ChallengeSlotSummary[]>([]);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** C2: konfirmasi 2-tahap sebelum menghapus challenge (konsisten dengan MyClub/PlayerCareer). */
  const [abandonOpen, setAbandonOpen] = useState(false);

  useEffect(() => {
    getLeagues()
      .then((list) => {
        setLeagues(list);
        if (!list.some((l) => l.id === "premier-league") && list.length > 0) {
          setLeagueId(list[0].id);
        }
      })
      .catch(() => setDataError("Gagal memuat daftar liga."));
    setSlots(listChallengeSlots());
  }, []);

  // Muat data liga yang dipilih (untuk detail skenario & hub aktif).
  const leagueToLoad = active ? active.leagueId : leagueId;
  useEffect(() => {
    let cancelled = false;
    setLeagueData(null);
    setDataError(null);
    loadLeagueData(leagueToLoad)
      .then((data) => {
        if (!cancelled) setLeagueData(data);
      })
      .catch(() => {
        if (!cancelled) setDataError("Gagal memuat data liga. Coba muat ulang halaman.");
      });
    return () => {
      cancelled = true;
    };
  }, [leagueToLoad]);

  const meta = scenarioId ? getScenarioMeta(scenarioId) : null;
  const pickedClub = useMemo(() => {
    if (!meta || !leagueData) return null;
    return pickScenarioClub(meta.id, leagueData.clubs);
  }, [meta, leagueData]);

  const openChallenge = useCallback((id: string) => {
    const game = loadChallenge(id);
    if (game) {
      setActive(game);
      setScenarioId(null);
      setNotice(null);
      setAbandonOpen(false);
    }
  }, []);

  const startChallenge = useCallback(() => {
    if (!meta || !leagueData || !pickedClub) return;
    const game = createChallenge({
      scenarioId: meta.id,
      club: pickedClub,
      leagueName: leagueData.league.name,
      clubs: leagueData.clubs,
      squads: leagueData.squads,
    });
    saveChallenge(game);
    setActive(game);
    setSlots(listChallengeSlots());
    setNotice(`Challenge "${meta.title}" dimulai — ${pickedClub.name}.`);
  }, [meta, leagueData, pickedClub]);

  const playRound = useCallback(() => {
    if (!active || !leagueData || playing) return;
    setPlaying(true);
    try {
      const next = playNextRound(active, leagueData.squads, leagueData.clubsById);
      saveChallenge(next);
      setActive(next);
      setSlots(listChallengeSlots());
      if (next.status === "won") {
        setNotice("CHALLENGE SELESAI — MENANG! Semua objective tercapai.");
      } else if (next.status === "lost") {
        setNotice("Challenge selesai — GAGAL. Tidak semua objective tercapai.");
      }
    } finally {
      setPlaying(false);
    }
  }, [active, leagueData, playing]);

  // Hapus challenge — langsung menghapus; konfirmasi ditangani
  // ConfirmDialog terpadu (dulu klik-dua-kali via abandonOpen).
  const abandonChallenge = useCallback(() => {
    if (!active) return;
    deleteChallenge(active.id);
    setActive(null);
    setAbandonOpen(false);
    setSlots(listChallengeSlots());
    setNotice("Challenge dihapus.");
  }, [active]);

  // C3: mulai ulang skenario yang sama setelah menang/kalah.
  const restartChallenge = useCallback(() => {
    if (!active || !leagueData) return;
    const club = leagueData.clubsById[active.clubId];
    if (!club) return;
    const oldId = active.id;
    const game = createChallenge({
      scenarioId: active.scenarioId,
      club,
      leagueName: active.leagueName,
      clubs: leagueData.clubs,
      squads: leagueData.squads,
    });
    deleteChallenge(oldId);
    saveChallenge(game);
    setActive(game);
    setAbandonOpen(false);
    setSlots(listChallengeSlots());
    setNotice(
      `Challenge "${getScenarioMeta(active.scenarioId).title}" dimulai ulang — ${club.name}.`,
    );
  }, [active, leagueData]);

  /* ------------------------------ HUB ------------------------------ */
  if (active) {
    const position = tablePosition(active.table, active.clubId);
    const sorted = sortTable(active.table);
    const userResults = active.results.filter(
      (r) => r.homeId === active.clubId || r.awayId === active.clubId,
    );
    return (
      <div className="cl-challenge-root cl-anim-enter" data-testid="challenge-screen">
        <div className="cl-challenge-inner cl-challenge-inner-wide" data-testid="challenge-hub">
          <p className="cl-challenge-eyebrow">Challenge · {active.leagueName}</p>
          <h1 className="cl-challenge-title">
            {getScenarioMeta(active.scenarioId).title}
          </h1>
          <p className="cl-challenge-subtitle">
            {active.clubName} · Status:{" "}
            <strong>
              {active.status === "active"
                ? "Berjalan"
                : active.status === "won"
                  ? "MENANG"
                  : "GAGAL"}
            </strong>
          </p>
          <p className="cl-challenge-note" data-testid="challenge-round-label">
            Pekan {active.roundPlayed} / {active.roundsTotal} · Peringkat{" "}
            {position > 0 ? position : "—"} dari {sorted.length}
          </p>
          {notice && <p className="cl-challenge-notice">{notice}</p>}

          <section className="cl-challenge-panel cl-glass" data-testid="challenge-objectives">
            <h2>Objectives</h2>
            <ul className="cl-challenge-obj-list">
              {active.objectives.map((o) => (
                <li
                  key={o.id}
                  data-testid={`challenge-objective-${o.id}`}
                  data-done={o.done ? "true" : "false"}
                  className={o.done ? "is-done" : ""}
                >
                  <span className="cl-challenge-obj-check">
                    {o.done ? <RCheck size={15} /> : <RCircle size={15} />}
                  </span>
                  <span>{o.text}</span>
                  <strong>
                    {o.kind === "balance-min"
                      ? `${formatEuro(o.current)} / ${formatEuro(o.target)}`
                      : o.kind === "position-max"
                        ? `Peringkat ${o.current > 0 ? o.current : "—"} / target ≤ ${o.target}`
                        : `${o.current} / ${o.target}`}
                  </strong>
                </li>
              ))}
            </ul>
            {active.scenarioId === "financial-crisis" && (
              <p className="cl-challenge-fact">
                Kas klub: <strong>{formatEuro(active.balance)}</strong>
                {active.soldPlayer
                  ? ` · Terjual: ${active.soldPlayer.name} (${formatEuro(active.soldPlayer.value)})`
                  : ""}
                {active.academyPlayers.length > 0
                  ? ` · Akademi U21: ${active.academyPlayers.map((p) => p.name).join(", ")} (estimasi game)`
                  : ""}
              </p>
            )}
            {active.injuredPlayerNames.length > 0 && (
              <p className="cl-challenge-fact">
                Cedera: <strong>{active.injuredPlayerNames.join(", ")}</strong>
              </p>
            )}
            {active.teamBoost && (
              <p className="cl-challenge-fact">
                Efek momentum: moral +{active.teamBoost.morale}, ketajaman +
                {active.teamBoost.sharpness} (mekanik game, transparan).
              </p>
            )}
            {active.targetPlayer && (
              <p className="cl-challenge-fact" data-testid="challenge-target-player">
                Striker target: <strong>{active.targetPlayer.name}</strong> —
                golnya dihitung untuk objective Top Scorer.
              </p>
            )}
          </section>

          <div className="cl-challenge-actions">
            <button
              type="button"
              className="cl-btn-primary cl-press"
              data-testid="challenge-play-round"
              onClick={playRound}
              disabled={active.status !== "active" || playing || !leagueData}
            >
              {playing
                ? "Mensimulasikan…"
                : active.roundPlayed >= active.roundsTotal
                  ? "Challenge Selesai"
                  : "Mainkan Pekan Berikutnya"}
            </button>
            {active.status !== "active" && (
              <button
                type="button"
                className="cl-btn-primary cl-press"
                data-testid="challenge-restart"
                onClick={restartChallenge}
                disabled={!leagueData}
              >
                <RRestart size={15} /> Mulai Ulang Skenario
              </button>
            )}
            <button
              type="button"
              className="cl-btn-ghost cl-press"
              data-testid="challenge-delete"
              onClick={() => setAbandonOpen(true)}
            >
              Hapus Challenge
            </button>
            <button
              type="button"
              className="cl-btn-ghost cl-press"
              data-testid="challenge-back-list"
              onClick={() => {
                setActive(null);
                setScenarioId(null);
                setAbandonOpen(false);
              }}
            >
              ← Daftar Skenario
            </button>
          </div>
          <p className="cl-challenge-fineprint">
            Setiap pekan disimulasikan match engine Phase 1 dari skuad nyata
            musim 2026/27 — bukan angka acak. Klasemen awal 28 pekan adalah
            SIMULASI mesin game, bukan hasil nyata. Atribut pemain ESTIMASI
            GAME.
          </p>

          <div className="cl-challenge-hub-grid">
          <section className="cl-challenge-panel cl-glass">
            <h2>Hasil Lagamu</h2>
            {userResults.length === 0 ? (
              <p className="cl-challenge-empty">
                Belum ada laga dimainkan — tekan “Mainkan Pekan Berikutnya”.
              </p>
            ) : (
              <ul className="cl-challenge-results" data-testid="challenge-results">
                {[...userResults].reverse().map((r) => {
                  const isHome = r.homeId === active.clubId;
                  const gf = isHome ? r.homeGoals : r.awayGoals;
                  const ga = isHome ? r.awayGoals : r.homeGoals;
                  const opp = isHome ? r.awayName : r.homeName;
                  return (
                    <li key={`${r.round}-${r.homeId}-${r.awayId}`}>
                      <span>Pekan {r.round}</span>
                      <strong>
                        {gf}–{ga} vs {opp} ({isHome ? "kandang" : "tandang"})
                      </strong>
                      <span>
                        xG {isHome ? r.homeXg : r.awayXg} · Tembakan{" "}
                        {isHome ? r.homeShots : r.awayShots}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="cl-challenge-panel cl-glass">
            <h2>Klasemen (SIMULASI)</h2>
            <ol className="cl-challenge-table" data-testid="challenge-table">
              {sorted.map((row, i) => (
                <li
                  key={row.clubId}
                  data-testid={`challenge-table-row-${row.clubId}`}
                  className={row.clubId === active.clubId ? "is-user" : ""}
                >
                  <span>{i + 1}</span>
                  <strong>{row.name}</strong>
                  <span>
                    {row.played} laga · {row.won}M {row.drawn}S {row.lost}K ·{" "}
                    {row.goalsFor}–{row.goalsAgainst}
                  </span>
                  <strong>{row.points} pts</strong>
                </li>
              ))}
            </ol>
          </section>

          <section className="cl-challenge-panel cl-glass">
            <h2>Log Challenge</h2>
            <ul className="cl-challenge-log" data-testid="challenge-log">
              {[...active.log].reverse().map((entry, i) => (
                <li key={`${entry.round}-${i}`}>
                  {entry.round > 0 ? `Pekan ${entry.round}: ` : ""}
                  {entry.text}
                </li>
              ))}
            </ul>
          </section>
          </div>
        </div>

        {/* Konfirmasi hapus challenge */}
        <ConfirmDialog
          open={abandonOpen}
          onConfirm={abandonChallenge}
          onCancel={() => setAbandonOpen(false)}
          title="Hapus Challenge?"
          message="Yakin menghapus challenge ini? Tindakan ini tidak bisa dibatalkan."
          confirmLabel="Ya, hapus challenge ini"
          testId="challenge-delete-confirm-dialog"
          confirmTestId="challenge-delete-confirm"
        />
      </div>
    );
  }

  /* ----------------------------- DETAIL ----------------------------- */
  // Panel detail ditampilkan DI SAMPING daftar (landscape), bukan menggantikannya.
  const detailPanel = meta ? (
    <div className="cl-challenge-detail" data-testid="challenge-detail">
      <div className="cl-challenge-detail-inner">
          <p className="cl-challenge-eyebrow">Challenge · Skenario</p>
          <h1 className="cl-challenge-title">{meta.title}</h1>
          <p className="cl-challenge-subtitle">{meta.tagline}</p>
          <p className="cl-challenge-desc">{meta.desc}</p>
          <p className="cl-challenge-fact">
            Kesulitan: <strong>{DIFFICULTY_LABEL[meta.difficulty]}</strong> ·{" "}
            {meta.rounds} pekan tersisa · Aturan klub: {meta.clubRule}
          </p>

          <div className="cl-challenge-field">
            <GameSelect
              label="Liga"
              options={leagues.map((l) => ({
                value: l.id,
                label: `${l.name} (${l.country})`,
              }))}
              value={leagueId}
              onChange={setLeagueId}
              testId="challenge-league-select"
            />
          </div>

          <section className="cl-challenge-panel cl-glass">
            <h2>Klubmu (dipilih otomatis dari data nyata)</h2>
            {dataError ? (
              <p className="cl-challenge-error">{dataError}</p>
            ) : !leagueData || !pickedClub ? (
              <p>Memuat klub…</p>
            ) : (
              <p data-testid="challenge-club-name">
                <strong>{pickedClub.name}</strong> · {leagueData.league.name} ·{" "}
                Reputasi {pickedClub.reputation} · Keuangan{" "}
                {pickedClub.finances} · Stadion {pickedClub.stadium}
              </p>
            )}
            <h2>Kondisi Awal</h2>
            <ul className="cl-challenge-conditions">
              {meta.initialConditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <h2>Objectives</h2>
            <ul className="cl-challenge-obj-list">
              {meta.objectives.map((o) => (
                <li key={o.id}>
                  <span className="cl-challenge-obj-check">○</span>
                  <span>{o.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="cl-challenge-actions">
            <button
              type="button"
              className="cl-btn-primary cl-press"
              data-testid="challenge-start"
              onClick={startChallenge}
              disabled={!leagueData || !pickedClub}
            >
              Mulai Challenge
            </button>
            <button
              type="button"
              className="cl-btn-ghost cl-press"
              onClick={() => setScenarioId(null)}
            >
              ← Daftar Skenario
            </button>
          </div>
          <p className="cl-challenge-fineprint">
            Skuad dari database nyata musim 2026/27 (7.977 pemain / 250 klub /
            13 liga). Atribut pemain ESTIMASI GAME, bukan data resmi.
          </p>
        </div>
      </div>
  ) : null;

  /** Kartu skenario berilustrasi: target jelas + progres tersimpan. */
  const scenarioCard = (s: ChallengeScenarioMeta) => {
    const slot = slots.find((x) => x.scenarioId === s.id);
    const target = s.objectives[0]?.text ?? "";
    return (
      <article
        key={s.id}
        className={`cl-challenge-card ${meta?.id === s.id ? "is-selected" : ""}`}
        data-testid={`challenge-scenario-${s.id}`}
      >
        <span
          className="cl-challenge-art"
          style={{
            background:
              SCENARIO_ART[s.id] ??
              "linear-gradient(135deg, #14532d, #16a34a 55%, #86efac)",
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 48" className="cl-challenge-art-svg">
            <circle cx="96" cy="24" r="16" fill="#ffffff" opacity="0.92" />
            <polygon points="96,17 102,21 100,28 92,28 90,21" fill="#111827" />
            <line x1="8" y1="40" x2="60" y2="40" stroke="#ffffff" strokeWidth="2" opacity="0.7" />
            <line x1="8" y1="33" x2="44" y2="33" stroke="#ffffff" strokeWidth="2" opacity="0.45" />
          </svg>
          <span className="cl-challenge-art-tag">
            {DIFFICULTY_LABEL[s.difficulty]}
          </span>
        </span>
        <p className="cl-challenge-card-eyebrow">
          {DIFFICULTY_LABEL[s.difficulty]} · {s.rounds} pekan
        </p>
        <h2>{s.title}</h2>
        <p>{s.tagline}</p>
        <p className="cl-challenge-card-desc">{s.desc}</p>
        <p className="cl-challenge-target">
          <strong>Target:</strong> {target}
        </p>
        <p className="cl-challenge-progress">
          {slot
            ? `Tersimpan · Pekan ${slot.roundPlayed}/${slot.roundsTotal} · ${
                slot.status === "active"
                  ? "Berjalan"
                  : slot.status === "won"
                    ? "MENANG"
                    : "GAGAL"
              }`
            : "Belum dimulai"}
        </p>
        <ul className="cl-challenge-obj-list">
          {s.objectives.map((o) => (
            <li key={o.id}>
              <span className="cl-challenge-obj-check">○</span>
              <span>{o.text}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="cl-btn-primary cl-press"
          data-testid={`challenge-open-${s.id}`}
          onClick={() => setScenarioId(s.id)}
        >
          Pilih Skenario
        </button>
      </article>
    );
  };

  /* ------------------------------ LIST ------------------------------ */
  return (
    <div className="cl-challenge-root cl-anim-enter" data-testid="challenge-screen">
      <div className="cl-challenge-inner cl-challenge-inner-wide" data-testid="challenge-list">
        <p className="cl-challenge-eyebrow">COACHLINE · Challenge Mode</p>
        <h1 className="cl-challenge-title">Challenge</h1>
        <p className="cl-challenge-subtitle">
          Skenario menantang dengan kondisi awal nyata dari database 2026/27
          dan objectives terukur. Tiap pekan disimulasikan match engine —
          hasilnya dari engine, bukan angka acak.
        </p>
        {notice && <p className="cl-challenge-notice">{notice}</p>}
        {dataError && <p className="cl-challenge-error">{dataError}</p>}

        {slots.length > 0 && (
          <section className="cl-challenge-panel cl-glass" data-testid="challenge-slots">
            <h2>Challenge Tersimpan</h2>
            <ul className="cl-challenge-slots">
              {slots.map((s) => (
                <li key={s.id}>
                  <span>
                    <strong>{getScenarioMeta(s.scenarioId).title}</strong> ·{" "}
                    {s.clubName} · Pekan {s.roundPlayed}/{s.roundsTotal} ·{" "}
                    {s.status === "active"
                      ? "Berjalan"
                      : s.status === "won"
                        ? "MENANG"
                        : "GAGAL"}
                  </span>
                  <button
                    type="button"
                    className="cl-btn-ghost cl-press"
                    data-testid={`challenge-continue-${s.id}`}
                    onClick={() => openChallenge(s.id)}
                  >
                    Lanjutkan
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {meta ? (
          <div className="cl-challenge-split">
            <div className="cl-challenge-split-list">
              <div className="cl-challenge-grid cl-challenge-grid-1col">
                {CHALLENGE_SCENARIOS.map((s) => scenarioCard(s))}
              </div>
            </div>
            {detailPanel}
          </div>
        ) : (
          <>
            <div className="cl-challenge-grid">
              {CHALLENGE_SCENARIOS.map((s) => scenarioCard(s))}
            </div>

            <h2 className="cl-challenge-section-title">Skenario berikutnya</h2>
            <p className="cl-challenge-subtitle">
              Skenario di bawah ini belum bisa dimainkan — alasannya jujur, bukan
              tombol palsu.
            </p>
            <div className="cl-challenge-grid">
              {COMING_SOON_SCENARIOS.map((s) => (
                <article
                  key={s.id}
                  className="cl-challenge-card is-soon"
                  data-testid={`challenge-comingsoon-${s.id}`}
                >
                  <span
                    className="cl-challenge-art is-soon-art"
                    aria-hidden="true"
                  >
                    <span className="cl-challenge-art-tag">Segera Hadir</span>
                  </span>
                  <h2>{s.title}</h2>
                  <p>{s.tagline}</p>
                  <p className="cl-challenge-card-desc">{s.reason}</p>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
