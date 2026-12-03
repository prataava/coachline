// COACHLINE Phase 3 — Layar Training & Practice (CHALLENGE-TRAINING).
//
// Individual / Team / Tactical / Shooting / Free Kick / Penalty /
// Goalkeeper Practice / Friendly Training Match — semuanya di dalam
// shell game. TIAP latihan mengubah state nyata: atribut (via training
// engine Phase 1 — 26 drill, efek nyata, deterministik), kebugaran,
// kelelahan, moral, ketajaman, dan risiko cedera; hasilnya dipersist
// per klub di coachline:game:training:states. Friendly match memakai
// match engine Phase 1 (simulateMatch) tanpa konsekuensi liga.
// Atribut pemain ESTIMASI GAME, bukan data resmi.
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { simulateMatch } from "@/lib/engine/match-engine";
import {
  DRILLS,
  DRILLS_BY_CATEGORY,
  DURATION_OPTIONS,
  applyTrainingWeek,
  defaultSchedule,
  getDrillById,
  type PlayerWeekResult,
  type TrainingWeekReport,
} from "@/lib/engine/training-engine";
import {
  buildSimTeamSetup,
  toMatchInput,
} from "@/lib/game/challenge-store";
import { hashString, loadActiveGameCareer } from "@/lib/game/career-store";
import { loadCareer } from "@/lib/store/career-store";
import type { MatchPlayerInput, TeamSetup } from "@/lib/engine/match-engine";
import {
  applySingleSessionToState,
  applyWeekReportToState,
  buildSingleSessionSchedule,
  effectiveAttributes,
  loadTrainingState,
  newTrainingState,
  practiceScore,
  practiceSeed,
  runSingleSession,
  saveTrainingState,
  totalGainOf,
  type GameTrainingMatchRecord,
  type GameTrainingSessionRecord,
  type GameTrainingState,
} from "@/lib/game/training-store";
import { getLeagues, loadLeague } from "@/lib/data/loader";
import { GameTabs } from "@/components/game/ui-kit";
import type {
  Club,
  League,
  Player,
  PlayerAttributes,
} from "@/lib/data/types";

const TABS = [
  { id: "individual", label: "Individual Training" },
  { id: "team", label: "Team Training" },
  { id: "tactical", label: "Tactical Training" },
  { id: "shooting", label: "Shooting Practice" },
  { id: "freekick", label: "Free Kick Practice" },
  { id: "penalty", label: "Penalty Practice" },
  { id: "goalkeeper", label: "Goalkeeper Practice" },
  { id: "friendly", label: "Friendly Training Match" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const PRACTICE: Record<
  string,
  { drillId: string; attrKey: keyof PlayerAttributes; title: string; desc: string }
> = {
  shooting: {
    drillId: "finishing",
    attrKey: "finishing",
    title: "Shooting Practice",
    desc: "Latihan tembakan ke gawang dari berbagai sudut — 10 percobaan, hasil simulasi latihan dari atribut Finishing (mekanik game).",
  },
  freekick: {
    drillId: "set-pieces",
    attrKey: "setPieces",
    title: "Free Kick Practice",
    desc: "Latihan tendangan bebas — 10 percobaan, hasil simulasi latihan dari atribut Set Pieces (mekanik game).",
  },
  penalty: {
    drillId: "finishing-under-pressure",
    attrKey: "finishing",
    title: "Penalty Practice",
    desc: "Latihan adu penalti di bawah tekanan — 10 percobaan, hasil simulasi latihan dari atribut Finishing (mekanik game).",
  },
  goalkeeper: {
    drillId: "goalkeeper-training",
    attrKey: "reflexes",
    title: "Goalkeeper Practice",
    desc: "Latihan kiper: menepis tembakan, duel 1 lawan 1, bola udara — 10 percobaan penyelamatan, hasil simulasi latihan dari atribut Refleks (mekanik game).",
  },
};

/** Kapten yang ditunjuk (kontrak kunci sama dengan Skuad/Profil —
 * CareerState/CareerGame tidak punya field kapten). */
const CAPTAIN_KEY = "coachline:captain";

function loadAppointedCaptainId(clubId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CAPTAIN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as { clubId?: unknown }).clubId === clubId &&
      typeof (parsed as { playerId?: unknown }).playerId === "string"
    ) {
      return (parsed as { playerId: string }).playerId;
    }
    return null;
  } catch {
    return null;
  }
}

function formatAttrKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase());
}

function fmt(n: number | undefined): string {
  return typeof n === "number" ? n.toFixed(2) : "—";
}

interface LeagueData {
  league: League;
  clubs: Club[];
  squads: Record<string, Player[]>;
}

export default function TrainingScreen() {
  // Batch 7: karier AKTIF dihormati — bila ada karier game aktif, liga +
  // klub default mengikuti karier itu (dulu selalu default ke Arsenal /
  // klub pertama, walau ada karier aktif).
  const activeGame = useMemo(() => {
    try {
      return loadActiveGameCareer();
    } catch {
      return null;
    }
  }, []);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [leagueId, setLeagueId] = useState("premier-league");
  const [leagueData, setLeagueData] = useState<LeagueData | null>(null);
  const [clubId, setClubId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("individual");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [drillId, setDrillId] = useState("finishing");
  const [tacticalDrillId, setTacticalDrillId] = useState("build-up-play");
  const [intensity, setIntensity] = useState<1 | 2 | 3>(3);
  const [durationMin, setDurationMin] = useState(90);
  const [opponentId, setOpponentId] = useState<string | null>(null);
  const [tstate, setTstate] = useState<GameTrainingState | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    record: GameTrainingSessionRecord;
    before: PlayerAttributes;
    after: PlayerAttributes;
  } | null>(null);
  const [teamReport, setTeamReport] = useState<TrainingWeekReport | null>(null);
  const [tacticalReport, setTacticalReport] = useState<{
    report: TrainingWeekReport;
    drillName: string;
  } | null>(null);
  const [friendlyResult, setFriendlyResult] =
    useState<GameTrainingMatchRecord | null>(null);

  useEffect(() => {
    getLeagues()
      .then((list) => {
        setLeagues(list);
        // Karier aktif dulu: liga dari karier (leagueIds, lalu nama liga).
        const preferred =
          (activeGame?.leagueIds?.[0] &&
            list.some((l) => l.id === activeGame.leagueIds[0])
            ? activeGame.leagueIds[0]
            : list.find((l) => l.name === activeGame?.leagueName)?.id) ??
          null;
        if (preferred) {
          setLeagueId(preferred);
        } else if (!list.some((l) => l.id === "premier-league") && list.length > 0) {
          setLeagueId(list[0].id);
        }
      })
      .catch(() => setDataError("Gagal memuat daftar liga."));
  }, [activeGame]);

  useEffect(() => {
    let cancelled = false;
    setLeagueData(null);
    setClubId(null);
    loadLeague(leagueId)
      .then((file) => {
        if (cancelled) return;
        const clubs = [...file.clubs].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        const squads: Record<string, Player[]> = {};
        for (const club of clubs) {
          squads[club.id] = [...file.players.filter((p) => p.clubId === club.id)].sort(
            (a, b) => b.overall - a.overall || a.name.localeCompare(b.name),
          );
        }
        setLeagueData({ league: file.league, clubs, squads });
        // Karier aktif dulu: klub dari karier, baru Arsenal / klub pertama.
        const def =
          clubs.find((c) => c.id === activeGame?.clubId) ??
          clubs.find((c) => c.name === "Arsenal") ?? clubs[0] ?? null;
        setClubId(def ? def.id : null);
        setOpponentId(clubs[1]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) setDataError("Gagal memuat data liga. Coba muat ulang halaman.");
      });
    return () => {
      cancelled = true;
    };
  }, [leagueId, activeGame]);

  const club = useMemo(
    () => leagueData?.clubs.find((c) => c.id === clubId) ?? null,
    [leagueData, clubId],
  );
  const squad = useMemo(
    () => (clubId && leagueData ? leagueData.squads[clubId] ?? [] : []),
    [leagueData, clubId],
  );

  // Muat / buat state latihan saat klub berubah.
  useEffect(() => {
    if (!club || !leagueData) return;
    const existing = loadTrainingState(club.id);
    let state = existing ?? newTrainingState(club, leagueData.league);
    // Batch 7: satukan dua sistem latihan — gain dari halaman Latihan
    // legacy (/training, career.playerDevelopment) ikut terlihat di sini:
    // pemain yang belum punya dev game di-seed dari dev legacy.
    let shouldSave = !existing;
    try {
      const legacy = loadCareer();
      const legacyDev =
        legacy?.contract.clubId === club.id
          ? (legacy.playerDevelopment ?? {})
          : {};
      const missing = Object.entries(legacyDev).filter(
        ([pid]) => !state.dev[pid],
      );
      if (missing.length > 0) {
        state = {
          ...state,
          dev: { ...state.dev, ...Object.fromEntries(missing) },
        };
        shouldSave = true;
      }
    } catch {
      // Abaikan — state game tetap dipakai.
    }
    if (shouldSave) saveTrainingState(state);
    setTstate(state);
    setPlayerId((prev) =>
      squad.some((p) => p.id === prev) ? prev : squad[0]?.id ?? null,
    );
    setLastResult(null);
    setTeamReport(null);
    setTacticalReport(null);
    setFriendlyResult(null);
    setNotice(null);
  }, [club, leagueData]); // eslint-disable-line react-hooks/exhaustive-deps

  const player = useMemo(
    () => squad.find((p) => p.id === playerId) ?? null,
    [squad, playerId],
  );

  const practice = tab in PRACTICE ? PRACTICE[tab] : null;
  const practicePlayers = useMemo(() => {
    if (tab === "goalkeeper") return squad.filter((p) => p.position === "GK");
    return squad;
  }, [squad, tab]);

  // Batch 7: laga persahabatan latihan memakai lineup + taktik TERSIMPAN
  // dari karier aktif (formasi, customSlots, instruksi, kapten) — bukan
  // susunan otomatis. Atribut efektif ikut gain latihan (tstate.dev).
  // status: "saved" (dipakai), "incomplete" (lineup tersimpan belum 11),
  // "none" (tidak ada karier aktif untuk klub ini).
  const savedHomeSetup = useMemo((): {
    status: "saved" | "incomplete" | "none";
    setup: TeamSetup | null;
  } => {
    if (!club || !leagueData || !activeGame || activeGame.clubId !== club.id) {
      return { status: "none", setup: null };
    }
    const lineup = activeGame.lineup ?? {};
    const ids: (string | null)[] = [];
    for (let i = 0; i < 11; i++) ids.push(lineup[i] ?? null);
    if (ids.some((id) => !id)) return { status: "incomplete", setup: null };
    const squadById = new Map(
      (leagueData.squads[club.id] ?? []).map((p) => [p.id, p]),
    );
    const toInput = (p: Player): MatchPlayerInput => {
      const dev = tstate?.dev[p.id];
      return toMatchInput({
        ...p,
        attributes: effectiveAttributes(p, dev),
        fitness: dev?.fitness ?? p.fitness,
        morale: dev?.morale ?? p.morale,
        sharpness: dev?.sharpness ?? p.sharpness,
      });
    };
    const xi: MatchPlayerInput[] = [];
    for (const id of ids) {
      const p = id ? squadById.get(id) : undefined;
      if (!p) return { status: "incomplete", setup: null };
      xi.push(toInput(p));
    }
    const tactic =
      activeGame.tactics?.find((t) => t.id === activeGame.activeTacticId) ??
      activeGame.tactics?.[0];
    const bench: MatchPlayerInput[] = (activeGame.bench ?? [])
      .slice(0, 7)
      .map((id) => squadById.get(id))
      .filter((p): p is Player => !!p)
      .map(toInput);
    const captainId = loadAppointedCaptainId(club.id);
    return {
      status: "saved",
      setup: {
        id: club.id,
        name: club.name,
        xi,
        bench,
        philosophy: activeGame.manager.philosophy,
        formationId: tactic?.formationId,
        customSlots: tactic?.customSlots,
        instructions: tactic?.teamInstructions,
        captainId:
          captainId && xi.some((p) => p.id === captainId)
            ? captainId
            : undefined,
      },
    };
  }, [club, leagueData, activeGame, tstate]);

  // Bila tab kiper aktif dan pemain terpilih bukan GK, pilih GK pertama.
  useEffect(() => {
    if (tab === "goalkeeper" && player && player.position !== "GK") {
      setPlayerId(practicePlayers[0]?.id ?? null);
    }
  }, [tab, player, practicePlayers]);

  const runSession = useCallback(
    (
      kind: GameTrainingSessionRecord["kind"],
      drill: string,
      opts?: { attrKey?: keyof PlayerAttributes },
    ) => {
      if (!player || !tstate || busy) return;
      setBusy(true);
      try {
        const drillMeta = getDrillById(drill);
        const before = effectiveAttributes(player, tstate.dev[player.id]);
        const seed = hashString(
          `${player.id}|${drill}|${tstate.sessionCount}`,
        );
        const result: PlayerWeekResult = runSingleSession(
          player,
          drill,
          intensity,
          durationMin,
          tstate.dev[player.id],
          seed,
        );
        let score: { made: number; attempts: number } | null = null;
        if (opts?.attrKey) {
          const attrValue =
            effectiveAttributes(player, tstate.dev[player.id])[opts.attrKey] ??
            50;
          score = practiceScore(
            attrValue,
            practiceSeed(player.id, drill, tstate.sessionCount),
          );
        }
        const { state: next, record } = applySingleSessionToState(
          tstate,
          player,
          result,
          {
            kind,
            drillId: drill,
            drillName: drillMeta?.name ?? drill,
            intensity,
            durationMin,
            practiceScore: score,
          },
        );
        saveTrainingState(next);
        setTstate(next);
        setLastResult({
          record,
          before,
          after: effectiveAttributes(player, next.dev[player.id]),
        });
        setNotice(
          score
            ? `${player.name}: ${score.made}/${score.attempts} percobaan berhasil. Atribut berubah — lihat kenaikan di bawah.`
            : `${player.name}: sesi ${drillMeta?.name ?? drill} selesai — atribut berubah, lihat kenaikan di bawah.`,
        );
      } finally {
        setBusy(false);
      }
    },
    [player, tstate, busy, intensity, durationMin],
  );

  const runTeamWeek = useCallback(() => {
    if (!tstate || squad.length === 0 || busy) return;
    setBusy(true);
    try {
      const seed = hashString(`${tstate.clubId}|team|${tstate.sessionCount}`);
      const report = applyTrainingWeek(
        defaultSchedule(),
        squad,
        seed,
        tstate.dev,
      );
      const playersById = Object.fromEntries(squad.map((p) => [p.id, p]));
      const next = applyWeekReportToState(tstate, report, playersById, {
        kind: "team",
        drillName: "Jadwal mingguan default (Recovery–Taktik–Teknis)",
        intensity: 2,
        durationMin: 90,
      });
      saveTrainingState(next);
      setTstate(next);
      setTeamReport(report);
      setNotice(report.summary);
    } finally {
      setBusy(false);
    }
  }, [tstate, squad, busy]);

  const runTactical = useCallback(() => {
    if (!tstate || squad.length === 0 || busy) return;
    setBusy(true);
    try {
      const drill = getDrillById(tacticalDrillId);
      const schedule = buildSingleSessionSchedule(tacticalDrillId, 2, 60);
      const seed = hashString(
        `${tstate.clubId}|tactical|${tacticalDrillId}|${tstate.sessionCount}`,
      );
      const report = applyTrainingWeek(schedule, squad, seed, tstate.dev);
      const playersById = Object.fromEntries(squad.map((p) => [p.id, p]));
      const next = applyWeekReportToState(tstate, report, playersById, {
        kind: "tactical",
        drillName: drill?.name ?? tacticalDrillId,
        intensity: 2,
        durationMin: 60,
      });
      saveTrainingState(next);
      setTstate(next);
      setTacticalReport({ report, drillName: drill?.name ?? tacticalDrillId });
      setNotice(
        `Latihan taktik "${drill?.name ?? tacticalDrillId}" selesai untuk ${squad.length} pemain.`,
      );
    } finally {
      setBusy(false);
    }
  }, [tstate, squad, busy, tacticalDrillId]);

  const playFriendly = useCallback(() => {
    if (!club || !leagueData || !opponentId || !tstate || busy) return;
    const opp = leagueData.clubs.find((c) => c.id === opponentId);
    if (!opp) return;
    setBusy(true);
    try {
      // Batch 7: tim sendiri memakai lineup/taktik tersimpan bila ada;
      // bila belum lengkap, jatuh ke susunan otomatis (dijelaskan di UI).
      const home =
        savedHomeSetup.setup ??
        buildSimTeamSetup(club, leagueData.squads[club.id] ?? []);
      const away = buildSimTeamSetup(opp, leagueData.squads[opp.id] ?? []);
      const seed = hashString(
        `${club.id}|friendly|${opp.id}|${tstate.matches.length}`,
      );
      const res = simulateMatch({ home, away }, seed);
      const all = new Map<string, Player>();
      for (const p of leagueData.squads[club.id] ?? []) all.set(p.id, p);
      for (const p of leagueData.squads[opp.id] ?? []) all.set(p.id, p);
      const scorers = res.events
        .filter((e) => e.type === "GOAL" && e.playerId)
        .map((e) => ({
          name: all.get(e.playerId!)?.name ?? "Pemain",
          minute: e.minute,
          teamName: e.teamId === club.id ? club.name : opp.name,
        }));
      const record: GameTrainingMatchRecord = {
        id: `gtm-${Date.now().toString(36)}`,
        homeName: club.name,
        awayName: opp.name,
        homeGoals: res.score[0],
        awayGoals: res.score[1],
        scorers,
        createdAt: new Date().toISOString(),
      };
      const next: GameTrainingState = {
        ...tstate,
        matches: [record, ...tstate.matches].slice(0, 20),
      };
      saveTrainingState(next);
      setTstate(next);
      setFriendlyResult(record);
      setNotice(
        `Laga latihan selesai: ${club.name} ${res.score[0]}–${res.score[1]} ${opp.name}. Laga latihan tidak memengaruhi klasemen liga.`,
      );
    } finally {
      setBusy(false);
    }
  }, [club, leagueData, opponentId, tstate, busy, savedHomeSetup]);

  const dev = player && tstate ? tstate.dev[player.id] : undefined;
  const effAttrs = player ? effectiveAttributes(player, dev) : null;
  const drillMeta = getDrillById(drillId);
  const shownAttrs: (keyof PlayerAttributes)[] = useMemo(() => {
    if (practice) return [practice.attrKey];
    const keys = new Set<keyof PlayerAttributes>();
    for (const k of drillMeta?.primaryAttributes ?? []) keys.add(k);
    for (const k of drillMeta?.secondaryAttributes ?? []) keys.add(k);
    return [...keys];
  }, [drillMeta, practice]);

  const topTeamGains = useMemo(() => {
    if (!teamReport) return [];
    return [...teamReport.results]
      .map((r) => ({ ...r, total: totalGainOf(r.attributeGains) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [teamReport]);

  return (
    <div className="cl-training-root" data-testid="training-screen">
      <div className="cl-training-inner">
        <p className="cl-training-eyebrow">COACHLINE · Training &amp; Practice</p>
        <h1 className="cl-training-title">Training</h1>
        <p className="cl-training-subtitle">
          Latihan mengubah atribut, kebugaran, kelelahan, moral, dan ketajaman
          pemain secara nyata lewat training engine — bukan tombol tanpa efek.
          Semua angka latihan adalah mekanik game; atribut pemain ESTIMASI
          GAME.
        </p>
        {notice && <p className="cl-training-notice">{notice}</p>}
        {dataError && <p className="cl-training-error">{dataError}</p>}

        <div className="cl-training-selectors">
          <label className="cl-training-field">
            <span>Liga</span>
            <select
              data-testid="training-league-select"
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
            >
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.country})
                </option>
              ))}
            </select>
          </label>
          <label className="cl-training-field">
            <span>Klub</span>
            <select
              data-testid="training-club-select"
              value={clubId ?? ""}
              onChange={(e) => setClubId(e.target.value)}
            >
              {(leagueData?.clubs ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {club && (
          <p className="cl-training-fact" data-testid="training-club-label">
            {club.name} · {leagueData?.league.name} · {squad.length} pemain di
            skuad · {tstate?.sessionCount ?? 0} sesi latihan tercatat untuk
            klub ini
          </p>
        )}
        {activeGame && clubId === activeGame.clubId && (
          <p className="cl-training-fact">
            Karier aktif: {activeGame.clubName} — latihan di sini memakai skuad
            kariermu; gain latihan terlihat di Skuad &amp; Profil pemain.
          </p>
        )}

        <GameTabs
          tabs={TABS.map((t) => ({ id: t.id, label: t.label }))}
          active={tab}
          onChange={(id) => {
            setTab(id as TabId);
            setLastResult(null);
          }}
          testId="training-tab"
        />

        <div className="cl-training-landscape">
          <div className="cl-training-main-col">
        {(tab === "individual" || practice) && (
          <section className="cl-training-panel">
            <h2>
              {practice ? practice.title : "Individual Training"}
            </h2>
            <p className="cl-training-desc">
              {practice
                ? practice.desc
                : "Pilih pemain, drill, dan intensitas — satu sesi latihan dijalankan lewat training engine dan kenaikan atributnya langsung tercatat."}
            </p>
            <div className="cl-training-controls">
              {practice && practicePlayers.length === 0 && (
                <p className="cl-training-error">
                  Tidak ada kiper (GK) di skuad {club?.name ?? "klub ini"} —
                  Goalkeeper Practice butuh minimal 1 pemain GK. Pilih klub
                  lain atau tambah kiper ke skuad dulu.
                </p>
              )}
              <label className="cl-training-field">
                <span>Pemain</span>
                <select
                  data-testid="training-player-select"
                  value={playerId ?? ""}
                  onChange={(e) => setPlayerId(e.target.value)}
                >
                  {practicePlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.position} · OVR {p.overall}
                      {p.age !== null ? ` · ${p.age} th` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {!practice && (
                <>
                  <label className="cl-training-field">
                    <span>Drill (fokus)</span>
                    <select
                      data-testid="training-drill-select"
                      value={drillId}
                      onChange={(e) => setDrillId(e.target.value)}
                    >
                      {DRILLS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} — {d.category}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cl-training-field">
                    <span>Intensitas</span>
                    <select
                      data-testid="training-intensity-select"
                      value={intensity}
                      onChange={(e) =>
                        setIntensity(Number(e.target.value) as 1 | 2 | 3)
                      }
                    >
                      <option value={1}>Ringan</option>
                      <option value={2}>Sedang</option>
                      <option value={3}>Berat</option>
                    </select>
                  </label>
                  <label className="cl-training-field">
                    <span>Durasi (menit)</span>
                    <select
                      data-testid="training-duration-select"
                      value={durationMin}
                      onChange={(e) => setDurationMin(Number(e.target.value))}
                    >
                      {DURATION_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          {d} menit
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
            {player && (
              <div className="cl-training-player" data-testid="training-player-panel">
                <p>
                  <strong>{player.name}</strong> · {player.detail} · OVR{" "}
                  {player.overall}
                  {dev ? (
                    <>
                      {" "}· Kebugaran {dev.fitness.toFixed(0)} · Kelelahan{" "}
                      {(dev.fatigue ?? 100 - player.fitness).toFixed(0)} ·
                      Moral {dev.morale.toFixed(0)} · Ketajaman{" "}
                      {dev.sharpness.toFixed(0)}
                    </>
                  ) : (
                    <>
                      {" "}· Kebugaran {player.fitness} · Moral {player.morale}{" "}
                      · Ketajaman {player.sharpness}
                    </>
                  )}
                </p>
                <ul className="cl-training-attrs">
                  {shownAttrs.map((key) => (
                    <li key={key}>
                      <span>{formatAttrKey(key)}</span>
                      <strong data-testid={`player-attr-${key}`}>
                        {fmt(effAttrs?.[key])}
                      </strong>
                      {lastResult &&
                        (lastResult.record.gains[key] ?? 0) > 0 && (
                          <em data-testid={`player-attr-gain-${key}`}>
                            +{(lastResult.record.gains[key] ?? 0).toFixed(2)}
                          </em>
                        )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="cl-training-actions">
              <button
                type="button"
                className="cl-btn-primary"
                data-testid={
                  practice
                    ? `training-run-${tab}`
                    : "training-run-individual"
                }
                disabled={!player || busy}
                onClick={() =>
                  practice
                    ? runSession(tab as GameTrainingSessionRecord["kind"], practice.drillId, {
                        attrKey: practice.attrKey,
                      })
                    : runSession("individual", drillId)
                }
              >
                {busy
                  ? "Menjalankan…"
                  : practice
                    ? `Mulai ${practice.title}`
                    : "Jalankan Sesi Latihan"}
              </button>
            </div>
            {lastResult && (
              <div
                className="cl-training-result"
                data-testid="training-result"
              >
                <h3>Hasil Sesi — {lastResult.record.playerName}</h3>
                <p>
                  {lastResult.record.drillName} · Intensitas{" "}
                  {lastResult.record.intensity === 3
                    ? "Berat"
                    : lastResult.record.intensity === 2
                      ? "Sedang"
                      : "Ringan"}{" "}
                  · {lastResult.record.durationMin} menit
                  {lastResult.record.practiceScore
                    ? ` · Skor latihan: ${lastResult.record.practiceScore.made}/${lastResult.record.practiceScore.attempts} berhasil`
                    : ""}
                </p>
                {lastResult.record.practiceScore && (
                  <p
                    className="cl-training-score"
                    data-testid="training-practice-score"
                  >
                    {lastResult.record.practiceScore.made}/
                    {lastResult.record.practiceScore.attempts}
                  </p>
                )}
                <ul
                  className="cl-training-gains"
                  data-testid="training-result-gains"
                >
                  {Object.entries(lastResult.record.gains)
                    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
                    .slice(0, 6)
                    .map(([key, gain]) => (
                      <li key={key} data-testid={`training-gain-${key}`}>
                        {formatAttrKey(key)}:{" "}
                        {fmt(lastResult.before[key as keyof PlayerAttributes])}{" "}
                        → {fmt(lastResult.after[key as keyof PlayerAttributes])}{" "}
                        (+{(gain ?? 0).toFixed(2)})
                      </li>
                    ))}
                  {Object.keys(lastResult.record.gains).length === 0 && (
                    <li>
                      Tidak ada kenaikan atribut sesi ini — pemain cedera atau
                      sudah di batas atribut.
                    </li>
                  )}
                </ul>
                <p>
                  Kebugaran {lastResult.record.fitness?.toFixed(0)} ·
                  Kelelahan {lastResult.record.fatigue?.toFixed(0)} · Moral{" "}
                  {lastResult.record.morale?.toFixed(0)} · Ketajaman{" "}
                  {lastResult.record.sharpness?.toFixed(0)}
                </p>
                {lastResult.record.injury && (
                  <p className="cl-training-error">{lastResult.record.injury}</p>
                )}
              </div>
            )}
          </section>
        )}

        {tab === "team" && (
          <section className="cl-training-panel">
            <h2>Team Training</h2>
            <p className="cl-training-desc">
              Jalankan satu minggu latihan tim dengan jadwal default
              (Senin Recovery, Selasa–Jumat taktik/teknis, Minggu Recovery)
              untuk seluruh skuad. Kenaikan atribut, kelelahan, dan cedera
              dihitung per pemain oleh training engine.
            </p>
            <div className="cl-training-actions">
              <button
                type="button"
                className="cl-btn-primary"
                data-testid="training-run-team"
                disabled={squad.length === 0 || busy}
                onClick={runTeamWeek}
              >
                {busy ? "Menjalankan…" : "Jalankan Minggu Latihan Tim"}
              </button>
            </div>
            {teamReport && (
              <div data-testid="training-team-result">
                <p className="cl-training-fact">{teamReport.summary}</p>
                <p className="cl-training-fact">
                  Beban mingguan {teamReport.weekLoad} · Risiko{" "}
                  {teamReport.riskLevel} · Recovery{" "}
                  {teamReport.recoveryMinutes} menit
                </p>
                <h3>Perkembangan terbesar</h3>
                <ul className="cl-training-gains">
                  {topTeamGains.map((r) => (
                    <li key={r.playerId}>
                      {r.playerName} (+{r.total.toFixed(2)} total):{" "}
                      {Object.entries(r.attributeGains)
                        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
                        .slice(0, 3)
                        .map(([k, v]) => `${formatAttrKey(k)} +${(v ?? 0).toFixed(2)}`)
                        .join(", ")}
                    </li>
                  ))}
                </ul>
                {teamReport.injuries.length > 0 && (
                  <p className="cl-training-error">
                    Cedera:{" "}
                    {teamReport.injuries
                      .map((i) => `${i.playerName} (${i.injury.type}, ${i.injury.weeks} minggu)`)
                      .join(", ")}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {tab === "tactical" && (
          <section className="cl-training-panel">
            <h2>Tactical Training</h2>
            <p className="cl-training-desc">
              Latihan taktik untuk seluruh skuad — satu drill taktis per sesi,
              diterapkan ke semua pemain lewat training engine. Drill taktik
              juga menaikkan gauge Pemahaman Taktik di editor Taktik (+2 per
              drill, maks. +20).
            </p>
            <label className="cl-training-field">
              <span>Drill taktis</span>
              <select
                data-testid="training-tactical-drill-select"
                value={tacticalDrillId}
                onChange={(e) => setTacticalDrillId(e.target.value)}
              >
                {DRILLS_BY_CATEGORY.tactical.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} — {d.description}
                  </option>
                ))}
              </select>
            </label>
            <div className="cl-training-actions">
              <button
                type="button"
                className="cl-btn-primary"
                data-testid="training-run-tactical"
                disabled={squad.length === 0 || busy}
                onClick={runTactical}
              >
                {busy ? "Menjalankan…" : "Jalankan Latihan Taktik"}
              </button>
            </div>
            {tacticalReport && (
              <div data-testid="training-tactical-result">
                <p className="cl-training-fact">
                  {tacticalReport.drillName}: {tacticalReport.report.summary}
                </p>
                <ul className="cl-training-gains">
                  {[...tacticalReport.report.results]
                    .map((r) => ({ ...r, total: totalGainOf(r.attributeGains) }))
                    .sort((a, b) => b.total - a.total)
                    .slice(0, 5)
                    .map((r) => (
                      <li key={r.playerId}>
                        {r.playerName} (+{r.total.toFixed(2)} total)
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tab === "friendly" && (
          <section className="cl-training-panel">
            <h2>Friendly Training Match</h2>
            <p className="cl-training-desc">
              Laga latihan cepat 11v11 melawan klub satu liga, disimulasikan
              match engine Phase 1. Hasilnya hanya latihan — tidak memengaruhi
              klasemen liga mana pun.
            </p>
            {savedHomeSetup.status === "saved" ? (
              <p className="cl-training-fact">
                Memakai lineup &amp; taktik tersimpan dari karier aktif
                {savedHomeSetup.setup?.formationId
                  ? ` (formasi ${savedHomeSetup.setup.formationId}${savedHomeSetup.setup.customSlots ? ", posisi kustom" : ""})`
                  : ""}
                — bukan susunan otomatis.
              </p>
            ) : savedHomeSetup.status === "incomplete" ? (
              <p className="cl-training-fact">
                Lineup tersimpan belum lengkap (butuh 11 starter) — laga
                latihan memakai susunan otomatis. Lengkapi XI di Skuad/Taktik.
              </p>
            ) : (
              <p className="cl-training-fact">
                Tidak ada karier aktif untuk klub ini — laga latihan memakai
                susunan otomatis.
              </p>
            )}
            <label className="cl-training-field">
              <span>Lawan (satu liga)</span>
              <select
                data-testid="training-opponent-select"
                value={opponentId ?? ""}
                onChange={(e) => setOpponentId(e.target.value)}
              >
                {(leagueData?.clubs ?? [])
                  .filter((c) => c.id !== clubId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="cl-training-actions">
              <button
                type="button"
                className="cl-btn-primary"
                data-testid="training-play-friendly"
                disabled={!opponentId || busy}
                onClick={playFriendly}
              >
                {busy ? "Mensimulasikan…" : "Mainkan Laga Latihan"}
              </button>
            </div>
            {friendlyResult && (
              <div data-testid="training-friendly-result">
                <p className="cl-training-score">
                  {friendlyResult.homeName} {friendlyResult.homeGoals}–
                  {friendlyResult.awayGoals} {friendlyResult.awayName}
                </p>
                <ul className="cl-training-gains">
                  {friendlyResult.scorers.map((s, i) => (
                    <li key={`${s.name}-${i}`}>
                      {s.minute}&apos; {s.name} ({s.teamName})
                    </li>
                  ))}
                  {friendlyResult.scorers.length === 0 && (
                    <li>Tidak ada gol — laga berakhir tanpa gol.</li>
                  )}
                </ul>
              </div>
            )}
          </section>
        )}

        </div>
        <aside className="cl-training-rail">
        <section className="cl-training-panel">
          <h2>Riwayat Latihan — {club?.name ?? "—"}</h2>
          {!tstate || tstate.sessions.length === 0 ? (
            <p className="cl-training-empty">
              Belum ada sesi latihan tercatat untuk klub ini.
            </p>
          ) : (
            <ul
              className="cl-training-history"
              data-testid="training-history"
            >
              {tstate.sessions.slice(0, 10).map((s) => (
                <li key={s.id}>
                  <strong>{s.drillName}</strong> · {s.playerName ?? "Skuad"} ·{" "}
                  {totalGainOf(s.gains) > 0
                    ? `+${totalGainOf(s.gains).toFixed(2)} total atribut`
                    : "tanpa kenaikan atribut"}
                  {s.practiceScore
                    ? ` · Skor ${s.practiceScore.made}/${s.practiceScore.attempts}`
                    : ""}
                  {s.injury ? ` · ${s.injury}` : ""}
                </li>
              ))}
            </ul>
          )}
          {tstate && tstate.matches.length > 0 && (
            <>
              <h3>Laga Latihan Terakhir</h3>
              <ul className="cl-training-history">
                {tstate.matches.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    {m.homeName} {m.homeGoals}–{m.awayGoals} {m.awayName}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="cl-training-fineprint">
            Laga latihan dan sesi di atas tersimpan di perangkat ini dan
            tetap ada setelah halaman dimuat ulang. Atribut pemain di
            database tidak diubah — yang berubah adalah kenaikan latihan
            klub ini.
          </p>
          <p className="cl-training-fineprint">
            Penjelasan data: klub &amp; pemain dari database nyata musim
            2026/27; overall/atribut adalah ESTIMASI GAME. Laga latihan
            memakai match engine; skor practice adalah simulasi latihan
            (mekanik game), bukan hasil pertandingan nyata.
          </p>
        </section>
        </aside>
        </div>
      </div>
    </div>
  );
}
