// COACHLINE — Career Match (spec §9/§10): daftar fixture karier aktif.
//
// Sumber kebenaran = karier GAME via `loadUnifiedCareer()` (Wave 2
// Batch 1): karier wizard (game-only) terbaca di sini lewat konversi
// `gameCareerToLegacyCareer`; bila hanya karier legacy ada, halaman
// tetap memainkan karier legacy + menawarkan migrasi satu klik.
// Fixture game memakai jadwal `buildSeasonFixtures` (ID game
// `{season}|r{round}|{home}-vs-{away}`); fixture legacy memakai
// `deriveFixtures` (ID `{club}-vs-{lawan}-w{pekan}`) — kedua format
// dipertahankan (lihat catatan penyatuan ID di src/lib/game/fixtures.ts).
//
// Tiap fixture: Simulasi hasil (engine Phase 1 — deterministik, hasil
// tersimpan sekali per fixtureId dan di-settlement ke karier game lewat
// hook `saveMatchResult`), Coach Match (masuk match shell), atau Direct
// Play (ke /match/direct/[id] — SUDAH tersedia, bukan "Segera Hadir").
// Skuad laga = skuad EFEKTIF: skuad klub + rekrutan musim ini
// (`game.recruitment.completed`, cermin `effectiveSquad` di
// RecruitmentHub) — rekrutan bisa masuk XI/cadangan.
//
// Kontrak hub (agen B3): hub mengarahkan ke
// `/play/career?fixture=<id>&shell=1&return=hub` — param `fixture`
// di-highlight + di-scroll saat halaman dibuka, dan `return=hub`
// diteruskan ke layar laga (`?return=hub`) agar tombol kembali ke hub
// bisa muncul (diimplementasikan agen B4 di match/[id]).
// `shell=1` berarti dibuka dari dalam shell game — halaman ini memang
// sudah tanpa chrome tambahan, jadi tidak ada perubahan layout.
// Bila belum ada karier: state kosong + arahkan ke menu utama / /creator.
"use client";

import { Suspense, useEffect, useState } from "react";
import "@/components/coach/legacy-glass.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  loadUnifiedCareer,
  careerIdForGame,
  type CareerGame,
} from "@/lib/game/career-store";
import { gameCareerToLegacyCareer } from "@/lib/game/game-career-legacy";
import {
  buildSeasonFixtures,
  countUnmappedLegacyMatches,
  fixturesForClub,
  mapLegacyResultsToGameFixtures,
  nextFixture,
  playedGameFixtureIdsFromLegacy,
} from "@/lib/game/fixtures";
import {
  getClub,
  getClubs,
  getPlayerById,
  getPlayersByClub,
} from "@/lib/data/loader";
import {
  DEFAULT_ROLE_BY_DETAIL,
  FORMATIONS,
  defaultRoleForSlot,
  getFormation,
  getRole,
} from "@/lib/engine/tactical-engine";
import { defaultTactics, type Mentality, type Tactics } from "@/lib/engine/live/types";
import { simulateMatch } from "@/lib/engine/match-engine";
import type { MatchPlayerInput, MatchResult } from "@/lib/engine/match-engine";
import type {
  CareerState,
  Club,
  Formation,
  FormationSlot,
  Player,
  Tactic,
} from "@/lib/data/types";
import { deriveFixtures } from "@/lib/play/fixtures";
import {
  autoPickBench,
  autoPickLineup,
  autoPickLineupForFormations,
} from "@/lib/play/lineup";
import {
  findResultByFixture,
  loadLegacyCareerResults,
  playedFixtureIdsForGameCareer,
  playedFixtureIdsForLegacyCareer,
  newMatchId,
  saveMatchConfig,
  saveMatchResult,
} from "@/lib/play/match-store";
import { CAREER_KEY } from "@/lib/store/career-store";
import type { MatchConfig } from "@/app/play/types";
import LegacyMigrationPanel from "@/components/game/career/LegacyMigrationPanel";

/** Fixture tampilan — gabungan fixture game + legacy dalam satu bentuk. */
interface DisplayFixture {
  id: string;
  week: number;
  /** Tanggal laga (YYYY-MM-DD) — hanya fixture game yang punya. */
  date?: string;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  stadium: string;
  /** true bila ini laga berikut yang belum dimainkan. */
  isCurrentWeek: boolean;
}

function toMatchInput(p: Player, role: string): MatchPlayerInput {
  return {
    id: p.id,
    name: p.name,
    overall: p.overall,
    position: p.position,
    detail: p.detail,
    role,
    attributes: p.attributes,
    fitness: p.fitness,
    morale: p.morale,
    sharpness: p.sharpness,
  };
}

/** Role fallback per lini — kunci HARUS ada di ROLE_SPECS. */
const FALLBACK_ROLE_BY_POSITION: Record<string, string> = {
  GK: "Sweeper Keeper",
  DF: "Central Defender",
  MF: "Box to Box Midfielder",
  FW: "Advanced Forward",
};

/**
 * Nama role (kunci ROLE_SPECS) untuk satu slot formasi: role tersimpan
 * di taktik dulu (`roles[i]`, RoleId kebab-case) lalu role bawaan slot.
 * DULU: `formation.slots[i]?.detail` ("ST"/"CDM") dipakai langsung
 * sebagai role — ROLE_SPECS tidak mengenalnya, jadi `computeRoleFit`
 * selalu fallback 0,7 dan `positionFamiliarity` 0,92.
 */
function roleNameForSlot(
  tactic: Tactic | null,
  slots: FormationSlot[],
  i: number,
): string {
  const slot = slots[i];
  if (!slot) return "Central Defender";
  const roleId = tactic?.roles?.[i] ?? defaultRoleForSlot(slot);
  return (
    getRole(roleId)?.name ??
    FALLBACK_ROLE_BY_POSITION[slot.position] ??
    "Central Defender"
  );
}

/** Nama role (kunci ROLE_SPECS) dari detail posisi pemain sendiri. */
function roleNameForPlayer(p: Player): string {
  const roleId = DEFAULT_ROLE_BY_DETAIL[p.detail];
  if (roleId) {
    const role = getRole(roleId);
    if (role) return role.name;
  }
  return FALLBACK_ROLE_BY_POSITION[p.position] ?? "Central Defender";
}

/** Mentalitas live dari karier: game pakai coachingStyle, legacy pakai filosofi. */
function mentalityForCareer(
  game: CareerGame | null,
  career: CareerState,
): Mentality {
  if (game) {
    if (game.coachingStyle.mentality === "Menyerang") return "attacking";
    if (game.coachingStyle.mentality === "Bertahan") return "defensive";
    return "balanced";
  }
  const p = career.manager.philosophy;
  if (p === "low-block" || p === "mid-block") return "defensive";
  if (p === "gegenpressing" || p === "high-press") return "attacking";
  return "balanced";
}

const numLabel = (
  table: Record<string, number>,
  value: string,
  fallback: number,
): number => table[value] ?? fallback;

/**
 * Konversi taktik tersimpan (label "Rendah/Sedang/Tinggi") ke Tactics
 * live (angka 0–1). Instruksi tim dipetakan penuh; instruksi individu
 * TIDAK punya kanal per-pemain di engine live — hanya tiga instruksi
 * yang punya padanan tingkat tim yang diterapkan sebagai best-effort
 * ("Press more" → pressing, "Tackle harder" → tackling agresif,
 * "Stay wider" → lebar), sisanya hanya hidup lewat role pemain.
 */
function tacticToLiveTactics(
  tactic: Tactic | null,
  formationId: string,
  mentality: Mentality,
): Tactics {
  const base = defaultTactics(formationId);
  if (!tactic) return { ...base, mentality };
  const ti = tactic.teamInstructions;
  const t: Tactics = {
    ...base,
    mentality,
    tempo: numLabel(
      { Lambat: 0.25, Sedang: 0.5, Cepat: 0.75, "Sangat Cepat": 0.9 },
      ti.inPossession.tempo,
      base.tempo,
    ),
    width: numLabel(
      { Sempit: 0.25, Sedang: 0.5, Lebar: 0.8 },
      ti.inPossession.width,
      base.width,
    ),
    passingDirectness: numLabel(
      { Pendek: 0.2, Campuran: 0.5, Langsung: 0.85 },
      ti.inPossession.passingDirectness,
      base.passingDirectness,
    ),
    pressing: numLabel(
      { Rendah: 0.25, Sedang: 0.5, Tinggi: 0.75, Ekstrem: 0.95 },
      ti.outOfPossession.pressingIntensity,
      base.pressing,
    ),
    defensiveLine: numLabel(
      { Rendah: 0.2, Sedang: 0.45, Tinggi: 0.7, "Sangat Tinggi": 0.9 },
      ti.outOfPossession.defensiveLine,
      base.defensiveLine,
    ),
    lineOfEngagement: numLabel(
      { Rendah: 0.25, Sedang: 0.5, Tinggi: 0.8 },
      ti.outOfPossession.lineOfEngagement,
      base.lineOfEngagement,
    ),
    tackling:
      ti.outOfPossession.tackling === "Hati-hati"
        ? "careful"
        : ti.outOfPossession.tackling === "Agresif"
          ? "aggressive"
          : "normal",
    offsideTrap: ti.outOfPossession.offsideTrap,
    counterPress: ti.inTransition.counterPress,
    counterAttack: ti.inTransition.counterAttack,
  };
  const indiv = Object.values(tactic.individualInstructions ?? {}).flat();
  if (indiv.includes("Press more")) t.pressing = Math.max(t.pressing, 0.75);
  if (indiv.includes("Tackle harder")) t.tackling = "aggressive";
  if (indiv.includes("Stay wider")) t.width = Math.max(t.width, 0.7);
  return t;
}

/**
 * Skuad efektif laga — cermin `effectiveSquad` di RecruitmentHub:
 * skuad klub (statis) + pemain yang sudah direkrut musim ini
 * (`game.recruitment.completed`), dimuat LENGKAP via getPlayerById
 * (engine butuh atribut penuh, bukan ringkasan index). Dedup per ID —
 * rekrutan yang sudah ada di skuad klub tidak digandakan. Tanpa
 * penggabungan ini rekrutan transfer tidak pernah masuk XI/cadangan
 * laga (Batch 4).
 */
async function withRecruitedPlayers(
  baseSquad: Player[],
  game: CareerGame | null,
): Promise<Player[]> {
  const completed = game?.recruitment?.completed ?? [];
  if (completed.length === 0) return baseSquad;
  const inSquad = new Set(baseSquad.map((p) => p.id));
  const recruited = (
    await Promise.all(completed.map((t) => getPlayerById(t.playerId)))
  ).filter(
    (p): p is Player => p !== undefined && !inSquad.has(p.id),
  );
  return [...baseSquad, ...recruited];
}

interface MatchSetupBuilt {
  homeXi: MatchPlayerInput[];
  awayXi: MatchPlayerInput[];
  homeBench: MatchPlayerInput[];
  awayBench: MatchPlayerInput[];
  homeFormationId: string;
  awayFormationId: string;
  homeTactics: Tactics;
  awayTactics: Tactics;
}

/**
 * Susun kedua tim untuk satu fixture.
 *
 * Tim manajer: formasi tersimpan (slot custom dihormati) + XI/cadangan
 * tersimpan bila ada, dilengkapi otomatis bila slot kosong — karier
 * game tanpa lineup/taktik tersimpan mendapat XI + cadangan otomatis
 * penuh. Lawan: formasinya SENDIRI (formasi pertama yang XI-nya
 * lengkap dari skuad lawan) — DULU lawan memakai slot formasi user.
 */
async function buildMatchSetup(
  fixture: DisplayFixture,
  career: CareerState,
  game: CareerGame | null,
  club: Club,
): Promise<MatchSetupBuilt | null> {
  const [homeBase, awayBase] = await Promise.all([
    getPlayersByClub(fixture.homeClubId),
    getPlayersByClub(fixture.awayClubId),
  ]);
  // Rekrutan hanya milik klub manajer: gabung ke skuad klub manajer
  // (XI/cadangan + lineup tersimpan yang menunjuk rekrutan), dan
  // keluarkan dari skuad lawan — satu pemain tidak bisa tampil di dua
  // tim dalam satu laga (mis. rekrutan dari klub lawan masih tercatat
  // di skuad statis klub lamanya).
  const recruitedIds = new Set(
    (game?.recruitment?.completed ?? []).map((t) => t.playerId),
  );
  const withoutRecruits = (squad: Player[]) =>
    recruitedIds.size === 0
      ? squad
      : squad.filter((p) => !recruitedIds.has(p.id));
  const homeSquad =
    fixture.homeClubId === club.id
      ? await withRecruitedPlayers(homeBase, game)
      : withoutRecruits(homeBase);
  const awaySquad =
    fixture.awayClubId === club.id
      ? await withRecruitedPlayers(awayBase, game)
      : withoutRecruits(awayBase);
  const isHome = fixture.homeClubId === club.id;
  const mySquad = isHome ? homeSquad : awaySquad;
  const oppSquad = isHome ? awaySquad : homeSquad;

  const tactic =
    career.tactics.find((t) => t.id === career.activeTacticId) ??
    career.tactics[0] ??
    null;
  let myFormation: Formation;
  let mySlots: FormationSlot[];
  let myLineup: Record<number, string | null>;
  if (tactic) {
    myFormation = getFormation(tactic.formationId) ?? FORMATIONS[0];
    mySlots = tactic.customSlots ?? myFormation.slots;
    const auto = autoPickLineup(mySquad, mySlots);
    myLineup = { ...auto };
    for (let i = 0; i < mySlots.length; i++) {
      const saved = career.lineup[i];
      if (!saved) continue;
      const p = mySquad.find((x) => x.id === saved);
      // Hanya pakai pemain tersimpan bila posisinya cocok dengan slot.
      if (p && p.position === mySlots[i].position) myLineup[i] = saved;
    }
  } else {
    const picked = autoPickLineupForFormations(
      mySquad,
      FORMATIONS.map((f) => f.slots),
    );
    myFormation = FORMATIONS[picked.formationIndex] ?? FORMATIONS[0];
    mySlots = myFormation.slots;
    myLineup = picked.lineup;
  }
  const savedBench = (career.bench ?? []).filter((id) => {
    const p = mySquad.find((x) => x.id === id);
    return p && !Object.values(myLineup).includes(id);
  });
  const myBenchIds =
    savedBench.length > 0
      ? savedBench
      : autoPickBench(mySquad, myLineup);

  const oppPicked = autoPickLineupForFormations(
    oppSquad,
    FORMATIONS.map((f) => f.slots),
  );
  const oppFormation = FORMATIONS[oppPicked.formationIndex] ?? FORMATIONS[0];
  const oppSlots = oppFormation.slots;
  const oppLineup = oppPicked.lineup;
  const oppBenchIds = autoPickBench(oppSquad, oppLineup);

  const toInputs = (
    squad: Player[],
    ids: (string | null)[],
    roleFor: (p: Player, i: number) => string,
  ): MatchPlayerInput[] =>
    ids
      .map((id, i) => {
        const p = squad.find((x) => x.id === id);
        if (!p) return null;
        return toMatchInput(p, roleFor(p, i));
      })
      .filter((x): x is MatchPlayerInput => x !== null);

  const myRole = (_p: Player, i: number) =>
    roleNameForSlot(tactic, mySlots, i);
  const oppRole = (_p: Player, i: number) =>
    roleNameForSlot(null, oppSlots, i);
  const benchRole = (p: Player) => roleNameForPlayer(p);

  const myXi = toInputs(
    mySquad,
    mySlots.map((_, i) => myLineup[i] ?? null),
    myRole,
  );
  const oppXi = toInputs(
    oppSquad,
    oppSlots.map((_, i) => oppLineup[i] ?? null),
    oppRole,
  );
  const myBench = toInputs(mySquad, myBenchIds, benchRole);
  const oppBench = toInputs(oppSquad, oppBenchIds, benchRole);

  const mentality = mentalityForCareer(game, career);
  const myTactics = tacticToLiveTactics(tactic, myFormation.id, mentality);
  return {
    homeXi: isHome ? myXi : oppXi,
    awayXi: isHome ? oppXi : myXi,
    homeBench: isHome ? myBench : oppBench,
    awayBench: isHome ? oppBench : myBench,
    homeFormationId: isHome ? myFormation.id : oppFormation.id,
    awayFormationId: isHome ? oppFormation.id : myFormation.id,
    homeTactics: isHome ? myTactics : defaultTactics(oppFormation.id),
    awayTactics: isHome ? defaultTactics(oppFormation.id) : myTactics,
  };
}

function CareerMatchPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Kontrak hub (B3): fixture yang dipilih dari hub + kembali ke hub.
  const highlightId = searchParams.get("fixture");
  const returnToHub = searchParams.get("return") === "hub";

  const [game, setGame] = useState<CareerGame | null>(null);
  const [source, setSource] = useState<
    "active" | "slot" | "legacy" | "none"
  >("none");
  const [legacyCareer, setLegacyCareer] = useState<CareerState | null>(null);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [club, setClub] = useState<Club | null>(null);
  const [fixtures, setFixtures] = useState<DisplayFixture[]>([]);
  const [playedIds, setPlayedIds] = useState<Set<string>>(new Set());
  // B5: fixture game yang ditandai sudah dimainkan HANYA via jalur
  // legacy (konvensi A1 — lawan sama + orientasi kandang/tandang sama)
  // + jumlah laga lama yang tidak bisa dipetakan. Dipakai untuk label
  // "sudah dimainkan di karier lama" yang BERBEDA dari "Sudah
  // dimainkan" biasa (skor lama tidak tersimpan — jangan difabrikasi).
  const [legacyPlayedIds, setLegacyPlayedIds] = useState<Set<string>>(
    new Set(),
  );
  const [legacyUnmappedCount, setLegacyUnmappedCount] = useState(0);
  const [gameScores, setGameScores] = useState<Map<string, [number, number]>>(
    new Map(),
  );
  const [simResults, setSimResults] = useState<Record<string, MatchResult>>({});
  const [simulating, setSimulating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let finished = false;
    const timer = setTimeout(() => {
      if (!finished && !cancelled) setLoadTimedOut(true);
    }, 8000);
    const unified = loadUnifiedCareer();
    setGame(unified.game);
    setSource(unified.source);
    setLegacyCareer(unified.legacy);
    const converted = unified.game
      ? gameCareerToLegacyCareer(unified.game)
      : unified.legacy;
    setCareer(converted);
    if (!converted) {
      finished = true;
      setLoaded(true);
      clearTimeout(timer);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    (async () => {
      try {
        const [myClub, leagueClubs] = await Promise.all([
          getClub(converted.contract.clubId),
          getClubs(),
        ]);
        if (cancelled) return;
        if (!myClub) {
          setError("Klub karier tidak ditemukan di database.");
          return;
        }
        setClub(myClub);
        const sameLeague = leagueClubs.filter(
          (x) => x.leagueId === myClub.leagueId,
        );
        // SCOPE KARIR (perbaikan soft-lock lintas slot, Des 2026):
        // store global TIDAK BOLEH dipakai mentah — fixtureId game
        // deterministik per klub + musim, jadi hasil karier lain (atau
        // hasil lama tanpa careerId) akan mengunci fixture karier ini.
        // Sumber kebenaran = game.results karier aktif, ditambah hasil
        // global HANYA bila careerId-nya cocok dengan karier aktif.
        if (unified.game) {
          // Jadwal game: pakai yang tersimpan di karier; bila belum ada
          // (karier lama), bangun deterministik di memori — hasilnya
          // sama dengan yang hub simpan (klub + musim yang sama).
          const seasonFixtures =
            unified.game.fixtures && unified.game.fixtures.length > 0
              ? unified.game.fixtures
              : buildSeasonFixtures(sameLeague, unified.game.season);
          const legacyResults = loadLegacyCareerResults(
            unified.game.legacySettledMatchIds,
          );
          const legacyMapping = mapLegacyResultsToGameFixtures(
            seasonFixtures,
            legacyResults,
            myClub.id,
          );
          const played = new Set([
            ...playedFixtureIdsForGameCareer(
              unified.game.results,
              careerIdForGame(unified.game),
            ),
            // B5 (read-time, A1): leg game yang lawannya sudah dihadapi
            // di karier lama DENGAN orientasi yang sama ikut ditandai
            // sudah dimainkan. `game.results` tetap satu-satunya tempat
            // hasil game ditulis — ini hanya pembacaan hasil legacy.
            ...playedGameFixtureIdsFromLegacy(
              seasonFixtures,
              legacyResults,
              myClub.id,
            ),
          ]);
          setLegacyPlayedIds(legacyMapping.playedFixtureIds);
          setLegacyUnmappedCount(
            countUnmappedLegacyMatches(
              unified.game.legacySettledMatchIds,
              legacyResults,
              legacyMapping,
            ),
          );
          const next = nextFixture(
            seasonFixtures,
            myClub.id,
            unified.game.currentDate,
            played,
          );
          const stadiumByClub = new Map(
            leagueClubs.map((c) => [c.id, c.stadium]),
          );
          const mine = fixturesForClub(seasonFixtures, myClub.id).sort(
            (a, b) => a.round - b.round || a.date.localeCompare(b.date),
          );
          setFixtures(
            mine.map((f) => ({
              id: f.id,
              week: f.round,
              date: f.date,
              homeClubId: f.homeClubId,
              awayClubId: f.awayClubId,
              homeName: f.homeName,
              awayName: f.awayName,
              stadium: stadiumByClub.get(f.homeClubId) ?? "Stadion Utama",
              isCurrentWeek: next?.id === f.id,
            })),
          );
          setPlayedIds(played);
          setGameScores(
            new Map<string, [number, number]>(
              (unified.game.results ?? []).map((r) => [
                r.fixtureId,
                [r.homeGoals, r.awayGoals],
              ]),
            ),
          );
        } else {
          setFixtures(deriveFixtures(myClub, sameLeague, converted.week));
          // Karier legacy: bukti "sudah dimainkan" = ledger settlement
          // karier ini sendiri (settledMatchIds) + hasil global yang
          // distempel key legacy. Hasil karier game lain / hasil lama
          // tanpa careerId TIDAK BOLEH mengunci fixture legacy.
          const legacyResults = loadLegacyCareerResults(
            converted.settledMatchIds,
          );
          setPlayedIds(
            playedFixtureIdsForLegacyCareer(converted.settledMatchIds),
          );
          // Cabang legacy murni: tidak ada fixture game, jadi tidak ada
          // pemetaan legacy→game (B5 hanya untuk cabang game di atas).
          setLegacyPlayedIds(new Set());
          setLegacyUnmappedCount(0);
          setGameScores(
            new Map<string, [number, number]>(
              legacyResults
                .filter((r) => r.fixtureId)
                .map((r) => [r.fixtureId as string, r.score]),
            ),
          );
        }
      } catch {
        if (!cancelled) setError("Gagal memuat data liga. Muat ulang halaman.");
      } finally {
        if (!cancelled) {
          finished = true;
          setLoaded(true);
          clearTimeout(timer);
        }
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  // Fixture pilihan hub: scroll ke tengah layar saat daftar sudah dimuat.
  useEffect(() => {
    if (!loaded || !highlightId) return;
    const el = document.getElementById(`fixture-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [loaded, fixtures, highlightId]);

  const playedSet = playedIds;

  // Scope hasil untuk daftar fixture: skor hanya dari hasil milik
  // karier aktif (game.results sudah per-karier; hasil global hanya
  // bila careerId-nya cocok). Tanpa ini, skor karier lain tampil di
  // karier ini dan fixture terkunci (soft-lock lintas slot).
  const activeCareerId = game
    ? careerIdForGame(game)
    : legacyCareer
      ? CAREER_KEY
      : null;

  async function handleSimulate(fixture: DisplayFixture) {
    if (!career || !club) return;
    if (playedSet.has(fixture.id) || simulating) return;
    setSimulating(fixture.id);
    try {
      const setup = await buildMatchSetup(fixture, career, game, club);
      if (!setup || setup.homeXi.length !== 11 || setup.awayXi.length !== 11) {
        setError("Skuad tidak lengkap untuk simulasi fixture ini.");
        return;
      }
      const philosophy = career.manager.philosophy ?? "possession";
      const seed = Math.floor(Math.random() * 1_000_000_000);
      const result = simulateMatch(
        {
          home: {
            id: fixture.homeClubId,
            name: fixture.homeName,
            xi: setup.homeXi,
            bench: setup.homeBench,
            philosophy,
            formationId: setup.homeFormationId,
          },
          away: {
            id: fixture.awayClubId,
            name: fixture.awayName,
            xi: setup.awayXi,
            bench: setup.awayBench,
            philosophy: "possession",
            formationId: setup.awayFormationId,
          },
        },
        seed,
      );
      const matchId = newMatchId();
      // Hook saveMatchResult men-settlement hasil ke karier game
      // (game.results + ledger) bila ada karier game aktif.
      saveMatchResult({
        matchId,
        source: "career",
        fixtureId: fixture.id,
        homeClubId: fixture.homeClubId,
        awayClubId: fixture.awayClubId,
        date: fixture.date,
        homeName: fixture.homeName,
        awayName: fixture.awayName,
        score: result.score,
        difficulty: "professional",
        durationMinutes: 90,
        stadium: fixture.stadium,
        weather: "clear",
        mode: "coach",
        engine: "simulated",
        playedAt: new Date().toISOString(),
      });
      setSimResults((prev) => ({ ...prev, [fixture.id]: result }));
      // Muat ulang karier agar hasil kini terbaca dari game.results.
      setRefreshTick((t) => t + 1);
    } finally {
      setSimulating(null);
    }
  }

  async function handlePlay(fixture: DisplayFixture, mode: "coach" | "direct") {
    if (!career || !club) return;
    const setup = await buildMatchSetup(fixture, career, game, club);
    if (!setup || setup.homeXi.length !== 11 || setup.awayXi.length !== 11) {
      setError("Skuad tidak lengkap untuk pertandingan ini.");
      return;
    }
    const config: MatchConfig = {
      home: {
        clubId: fixture.homeClubId,
        name: fixture.homeName,
        lineup: setup.homeXi.map((p) => p.id),
        bench: setup.homeBench.map((p) => p.id),
        formation: setup.homeFormationId,
      },
      away: {
        clubId: fixture.awayClubId,
        name: fixture.awayName,
        lineup: setup.awayXi.map((p) => p.id),
        bench: setup.awayBench.map((p) => p.id),
        formation: setup.awayFormationId,
      },
      tactics: setup.homeTactics,
      awayTactics: setup.awayTactics,
      difficulty: "professional",
      durationMinutes: 90,
      stadium: fixture.stadium,
      weather: "clear",
      seed: Math.floor(Math.random() * 1_000_000_000),
      mode,
      source: "career",
      fixtureId: fixture.id,
    };
    const matchId = newMatchId();
    saveMatchConfig(matchId, config);
    // Teruskan return=hub ke layar laga (tombol kembali ke hub, B4).
    const suffix = returnToHub ? "?return=hub" : "";
    router.push(
      mode === "direct"
        ? `/match/direct/${matchId}${suffix}`
        : `/match/${matchId}${suffix}`,
    );
  }

  if (!loaded) {
    return (
      <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
        <p className="text-zinc-400">Memuat karier…</p>
        {loadTimedOut && (
          <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-6">
            <p className="text-sm text-zinc-300">
              Memuat karier memakan waktu lebih dari 8 detik. Periksa
              koneksi, lalu coba lagi.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Muat ulang
            </button>
          </div>
        )}
      </main>
    );
  }

  if (!career) {
    return (
      <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">Career Match</h1>
        <div className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6 text-center">
          <p className="text-lg font-bold">Belum ada karier aktif</p>
          <p className="mt-2 text-sm text-zinc-400">
            Karier dari New Game (menu utama) belum terbaca di halaman ini —
            mulai karier lewat menu utama, atau buat pelatih lama:
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Menu Utama →
            </Link>
            <Link
              href="/creator"
              className="inline-block rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold"
            >
              Buat Pelatih →
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
      {returnToHub && (
        <Link
          href="/game/career/hub"
          className="text-sm font-semibold text-pitch-400"
        >
          ← Kembali ke Hub
        </Link>
      )}
      {source === "legacy" && legacyCareer && (
        <div className="mb-6">
          <LegacyMigrationPanel
            legacy={legacyCareer}
            onMigrated={() => setRefreshTick((t) => t + 1)}
          />
        </div>
      )}
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">Play Center / Career Match</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Career Match</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Mainkan fixture kariermu yang sedang berjalan lewat Coach Mode.
            Hasil tercatat di karier yang sama.
          </p>
        </div>
      </header>
      <p className="mt-1 text-sm text-zinc-400">
        {club?.name} — {career.season}
        {game ? ` · Tanggal game: ${game.currentDate}` : ` · Pekan berjalan: ${career.week}`} ·
        Manajer: {career.manager.name}. Hasil yang sudah dimainkan tidak
        bisa dimainkan ulang.
      </p>
      {legacyUnmappedCount > 0 && (
        <p
          className="mt-2 text-sm text-zinc-400"
          data-testid="career-legacy-unmapped"
        >
          {legacyUnmappedCount} laga lama tidak bisa dipetakan ke jadwal
          musim ini — skor lamanya tidak tersimpan, jadi laga itu tidak
          ditandai sudah dimainkan.
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-900/40 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      <ul className="mt-6 space-y-3">
        {fixtures.map((f) => {
          const saved = findResultByFixture(f.id, activeCareerId);
          const sim = simResults[f.id];
          const score = gameScores.get(f.id) ?? saved?.score ?? sim?.score;
          const played = playedSet.has(f.id) || !!score;
          // B5: hanya via jalur legacy (A1) — TIDAK ada skor game untuk
          // fixture ini (skor lama tidak tersimpan, jangan difabrikasi),
          // jadi labelnya dibedakan dari "Sudah dimainkan" biasa.
          const playedViaLegacyOnly =
            legacyPlayedIds.has(f.id) &&
            !gameScores.has(f.id) &&
            !saved &&
            !sim;
          const highlighted = highlightId === f.id;
          return (
            <li
              key={f.id}
              id={`fixture-${f.id}`}
              className={`rounded-2xl border p-4 ${
                highlighted
                  ? "border-amber-400 bg-night-800 ring-2 ring-amber-400/60"
                  : f.isCurrentWeek
                    ? "border-pitch-500 bg-night-800"
                    : "border-night-600 bg-night-800/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-400">
                    Pekan {f.week}
                    {f.date ? ` · ${f.date}` : ""}
                    {f.isCurrentWeek ? " · Laga berikut" : ""}
                    {highlighted ? " · Dipilih dari Hub" : ""}
                    {playedViaLegacyOnly
                      ? " · sudah dimainkan di karier lama"
                      : played
                        ? " · Sudah dimainkan"
                        : ""}
                  </p>
                  <p className="mt-1 text-base font-bold">
                    {f.homeName} vs {f.awayName}
                    {score ? (
                      <span className="ml-2 text-pitch-400">
                        {score[0]} – {score[1]}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-zinc-400">{f.stadium}</p>
                  {playedViaLegacyOnly && (
                    <p className="mt-1 text-xs text-zinc-400">
                      Laga ini sudah dimainkan di karier lama (leg
                      kandang/tandang yang sama) — tidak bisa dimainkan
                      ulang. Skor lamanya tidak tersimpan, jadi tidak
                      ditampilkan.
                    </p>
                  )}
                  {sim && score && (
                    <p className="mt-1 text-xs text-zinc-400">
                      Hasil simulasi: {f.homeName} {score[0]}–{score[1]}{" "}
                      {f.awayName} (simulasi engine, bukan laga yang kamu
                      mainkan).
                    </p>
                  )}
                  {sim && (
                    <p className="mt-1 text-xs text-zinc-400">
                      Gol {f.homeName}:{" "}
                      {sim.events
                        .filter(
                          (e) =>
                            e.type === "GOAL" &&
                            e.teamId === f.homeClubId,
                        )
                        .map((e) => `${e.minute}'`)
                        .join(", ") || "—"}
                      {" · Gol "}
                      {f.awayName}:{" "}
                      {sim.events
                        .filter(
                          (e) =>
                            e.type === "GOAL" &&
                            e.teamId === f.awayClubId,
                        )
                        .map((e) => `${e.minute}'`)
                        .join(", ") || "—"}{" "}
                      (simulasi engine Phase 1)
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSimulate(f)}
                    disabled={played || simulating === f.id}
                    className="rounded-xl bg-night-700 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    {simulating === f.id
                      ? "Mensimulasikan…"
                      : playedViaLegacyOnly
                        ? "Sudah dimainkan di karier lama"
                        : played
                          ? "Sudah dimainkan"
                          : "Simulasi hasil (otomatis)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlay(f, "coach")}
                    disabled={played}
                    title={
                      playedViaLegacyOnly
                        ? "Laga ini sudah dimainkan di karier lama (leg kandang/tandang yang sama) — tidak bisa dimainkan ulang."
                        : played
                          ? "Fixture ini sudah dimainkan — satu fixture satu hasil."
                          : "Mainkan lewat Coach Mode"
                    }
                    className="rounded-xl bg-pitch-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Mainkan sebagai pelatih (Coach Mode)
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlay(f, "direct")}
                    disabled={played}
                    title={
                      playedViaLegacyOnly
                        ? "Laga ini sudah dimainkan di karier lama (leg kandang/tandang yang sama) — tidak bisa dimainkan ulang."
                        : played
                          ? "Fixture ini sudah dimainkan — satu fixture satu hasil."
                          : "Mainkan langsung sebagai satu pemain (score-only, bukan 3D real-time)"
                    }
                    className="rounded-xl bg-night-700 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Direct Play
                  </button>
                </div>
              </div>
            </li>
          );
        })}
        {fixtures.length === 0 && (
          <li className="rounded-2xl border border-night-600 bg-night-800 p-6 text-center">
            <p className="text-sm text-zinc-300">
              Tidak ada fixture untuk liga ini. Jadwal musim ini belum
              tersedia — periksa lagi setelah musim baru dimulai, atau
              mulai karier baru dari menu utama.
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Menu Utama →
            </Link>
          </li>
        )}
      </ul>
    </main>
  );
}

export default function CareerMatchPage() {
  return (
    <Suspense
      fallback={
        <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
          <p className="text-zinc-400">Memuat karier…</p>
        </main>
      }
    >
      <CareerMatchPageInner />
    </Suspense>
  );
}
