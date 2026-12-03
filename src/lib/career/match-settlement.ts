// COACHLINE — Career match settlement (spec §9, Phase 2).
//
// SATU FIXTURE = SATU matchId = SATU HASIL. Modul ini satu-satunya
// tempat hasil pertandingan masuk ke career: klasemen liga, statistik
// pemain, fitness/moral, reputasi pelatih, dan target board.
//
// ============================================================================
// ATURAN SETTLEMENT (dibaca sebelum mengubah apa pun di file ini)
// ============================================================================
// 1. IDEMPOTENCY — kunci = matchId. `career.settledMatchIds` adalah
//    ledger. `settleMatchResult` yang dipanggil ulang dengan matchId
//    yang sama mengembalikan status "already-settled" dan career TIDAK
//    BERUBAH (referensi objek yang sama dikembalikan). Aman terhadap:
//    replay, double-click, refresh halaman, disconnect/reconnect, dan
//    pemanggilan hook dua kali (mis. Simulate + Coach Match pada
//    fixture yang sama tidak mungkin — fixture terkunci setelah satu
//    hasil tersimpan; lihat findResultByFixture).
// 2. HANYA CAREER — source "quick" tidak pernah menyentuh career
//    (status "not-career"). Career Match dari Simulate, Coach Match,
//    dan Direct Play memakai SATU jalur ini dengan matchId fixture
//    yang sama, jadi main ulang fixture yang sudah settled tidak
//    menimpa/mendobel.
// 3. FIXTURE → KLUB — fixtureId career berbentuk
//    `${managerClubId}-vs-${opponentId}-w${week}` (lihat
//    src/lib/play/fixtures.ts). Klub diambil dari fixtureId dengan
//    contract.clubId sebagai jangkar; kandang/tandang dari paritas
//    pekan (ganjil = klub manajer kandang). Bila fixtureId tidak bisa
//    diparse dan clubId tidak diberikan eksplisit, settlement
//    mengembalikan "invalid" dan TIDAK mencatat matchId — agar retry
//    dengan data lengkap masih mungkin.
// 4. KLASEMEN PARSIAL — klasemen hanya berisi laga yang manajer
//    mainkan/simulasikan. Laga antar klub AI lain TIDAK disimulasikan
//    (Phase 1 & 2), jadi tabel diberi label "parsial" di UI. Poin:
//    menang 3, seri 1, kalah 0.
// 5. GOL/ASSIST — hanya diterapkan bila data pencetak gol tersedia:
//    (a) event log live (goal event membawa playerId pencetak; assist
//    TIDAK dilacak engine live — lihat batasan di bawah), atau
//    (b) MatchResult simulasi Phase 1 (playerId + assistPlayerId).
//    Tanpa data pencetak, klasemen/moral/fitness tetap settle, tapi
//    `goalsApplied: false` dan pencetak bisa dilengkapi belakangan
//    lewat `settleMatchScorers` (ledger terpisah
//    `scorerSettledMatchIds`, juga idempotent).
// 6. FITNESS/MORAL — starter klub manajer (career.lineup) mendapat
//    penampilan + menit penuh. Fitness −6 (diskala durasi, min −2),
//    moral +6 menang / +2 seri / −5 kalah, sharpness +2. Bila belum
//    ada entri playerDevelopment, dibuat dari default game
//    (fitness 85, moral 70, sharpness 70) — BUKAN data dunia nyata,
//    melainkan state game; nilai dasar pemain asli dipakai UI lewat
//    effectiveCondition bila entri belum ada.
// 7. REPUTASI & BOARD — reputasi manajer +2 menang / +1 seri / −2
//    kalah (0–100). boardConfidence +3/+1/−4 (0–100). Target board
//    (contract.leagueTarget) berupa teks bebas sehingga TIDAK diparse;
//    progres dicatat di career.log + boardConfidence.
// 8. FUNGSI INI MURNI — `settleMatchResult` tidak menyentuh
//    localStorage dan tidak mengubah argumen career (mengembalikan
//    salinan baru bila settle, objek yang sama bila sudah settled).
//    Penyimpanan dilakukan pemanggil (hook `trySettleCareerMatch`).
//    Penyimpanan hasil yang aman: simpan hasil match DULU
//    (match-store, idempotent per matchId), BARU settle career —
//    jadi crash di antara keduanya hanya meninggalkan hasil tanpa
//    settlement (bukan sebaliknya); membuka laporan pertandingan akan
//    melengkapi settlement pencetak gol bila tersedia.
// ============================================================================
// BATASAN JUJUR (engine live, 30 Nov 2026)
// - Assist live TIDAK tersedia: goal event engine tidak mencatat
//   pengumpan (lastPass hanya internal). Assist hanya dari simulasi
//   Phase 1. Jangan karang assist dari tebakan.
// - Pergantian pemain: event substitution hanya mencatat pemain MASUK
//   (playerId = pemain pengganti); pemain yang keluar tidak tercatat,
//   jadi menit pemain pengganti tidak bisa dihitung pasti —
//   appearance hanya untuk starter.
// - Cedera: engine live belum meng-emit event injury.
// ============================================================================

import { loadCareer, saveCareer } from "@/lib/store/career-store";
import type {
  CareerState,
  LeagueTableRow,
  PlayerDevelopmentState,
  PlayerSeasonStats,
} from "@/lib/data/types";
import type { StoredMatchResult } from "@/app/play/types";
import {
  GAME_CAREER_PREFIX,
  loadUnifiedCareer,
  recordMatchResult,
  saveGameCareer,
  todayIso,
  type CareerGame,
} from "@/lib/game/career-store";

/** Input settlement — superset StoredMatchResult + data pencetak opsional. */
export interface SettlementMatchInput {
  matchId: string;
  source: "quick" | "career";
  fixtureId?: string;
  homeClubId?: string;
  awayClubId?: string;
  /** Tanggal laga (YYYY-MM-DD) — bila kosong dipakai tanggal hari ini. */
  date?: string;
  homeName: string;
  awayName: string;
  score: [number, number];
  mode: "coach" | "direct";
  engine: "live" | "simulated";
  durationMinutes: number;
  /** Pencetak gol (bila tersedia dari event log / simulasi). */
  scorers?: SettlementScorer[];
}

export interface SettlementScorer {
  playerId: string;
  /** 0 = home, 1 = away. */
  team: 0 | 1;
  minute: number;
  assistPlayerId?: string;
}

export type SettlementStatus =
  | "settled"
  | "already-settled"
  | "not-career"
  | "invalid";

export interface SettlementOutcome {
  status: SettlementStatus;
  /** Career hasil settlement (objek yang sama bila sudah settled). */
  career: CareerState;
  /** Alasan bila status bukan "settled"/"already-settled". */
  reason?: string;
  /** Apakah gol/assist ikut diterapkan pada panggilan ini. */
  goalsApplied: boolean;
  /** Ringkasan perubahan (untuk UI/log). */
  summary?: {
    homeClubId: string;
    awayClubId: string;
    resultForManager: "win" | "draw" | "loss";
    tablePoints: [number, number];
    playersUpdated: number;
    playersSeeded: number;
  };
}

/** Default game untuk entri playerDevelopment baru (lihat aturan 6). */
const DEFAULT_DEV: PlayerDevelopmentState = {
  fitness: 85,
  morale: 70,
  sharpness: 70,
};

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function emptyRow(clubId: string, name: string): LeagueTableRow {
  return {
    clubId,
    name,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  };
}

function emptySeasonStats(): PlayerSeasonStats {
  return { appearances: 0, minutes: 0, goals: 0, assists: 0 };
}

/**
 * Parse fixtureId career `${managerClubId}-vs-${opponentId}-w${week}`.
 * Mengembalikan null bila format tidak cocok. Kandang/tandang mengikuti
 * deriveFixtures: pekan ganjil = klub manajer kandang.
 */
export function parseFixtureClubs(
  fixtureId: string,
  managerClubId: string,
): {
  homeClubId: string;
  awayClubId: string;
  opponentClubId: string;
  week: number;
} | null {
  const prefix = `${managerClubId}-vs-`;
  if (!fixtureId.startsWith(prefix)) return null;
  const rest = fixtureId.slice(prefix.length);
  const m = rest.match(/^(.+)-w(\d+)$/);
  if (!m) return null;
  const opponentClubId = m[1];
  const week = Number(m[2]);
  if (!Number.isInteger(week) || week < 1) return null;
  const managerHome = week % 2 === 1;
  return {
    homeClubId: managerHome ? managerClubId : opponentClubId,
    awayClubId: managerHome ? opponentClubId : managerClubId,
    opponentClubId,
    week,
  };
}

/**
 * Parse fixtureId game `${season}|r${round}|${homeClubId}-vs-${awayClubId}`
 * (lihat src/lib/game/fixtures.ts). Mengembalikan null bila format
 * tidak cocok.
 */
export function parseGameFixtureId(fixtureId: string): {
  season: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
} | null {
  const parts = fixtureId.split("|");
  if (parts.length !== 3) return null;
  const [season, roundPart, clubsPart] = parts;
  const rm = /^r(\d+)$/.exec(roundPart);
  if (!rm || !season) return null;
  const idx = clubsPart.lastIndexOf("-vs-");
  if (idx <= 0) return null;
  const homeClubId = clubsPart.slice(0, idx);
  const awayClubId = clubsPart.slice(idx + 4);
  if (!homeClubId || !awayClubId) return null;
  return { season, round: Number(rm[1]), homeClubId, awayClubId };
}

/**
 * Mapping fixtureId game ↔ legacy (Batch 1 ROOT): kedua format
 * di-parse ke pasangan (homeClubId, awayClubId) yang sama. Format
 * fixtureId TIDAK disamakan (keduanya stabil di jalurnya masing-masing)
 * — settlement mengunci pada `matchId`, bukan pada format fixtureId.
 * Coba format game dulu, lalu format legacy
 * `${managerClubId}-vs-${opponentId}-w${week}`.
 */
export function parseFixtureClubsForGame(
  fixtureId: string,
  managerClubId: string | null,
): {
  homeClubId: string;
  awayClubId: string;
  opponentClubId: string;
  week?: number;
} | null {
  const gameParsed = parseGameFixtureId(fixtureId);
  if (gameParsed) {
    const opponentClubId =
      managerClubId === gameParsed.homeClubId
        ? gameParsed.awayClubId
        : gameParsed.homeClubId;
    return {
      homeClubId: gameParsed.homeClubId,
      awayClubId: gameParsed.awayClubId,
      opponentClubId,
    };
  }
  if (managerClubId) {
    const legacy = parseFixtureClubs(fixtureId, managerClubId);
    if (legacy) return legacy;
  }
  return null;
}

/** Hasil W/D/L dari sudut pandang klub manajer. */
export function resultForManager(
  score: [number, number],
  managerIsHome: boolean,
): "win" | "draw" | "loss" {
  const [h, a] = score;
  if (h === a) return "draw";
  const managerWon = managerIsHome ? h > a : a > h;
  return managerWon ? "win" : "loss";
}

function cloneCareer(career: CareerState): CareerState {
  return {
    ...career,
    manager: { ...career.manager },
    contract: { ...career.contract },
    lineup: { ...career.lineup },
    bench: [...career.bench],
    tactics: career.tactics.map((t) => ({ ...t })),
    trainingSchedule: { ...career.trainingSchedule },
    playerDevelopment: Object.fromEntries(
      Object.entries(career.playerDevelopment ?? {}).map(([k, v]) => [
        k,
        { ...v, attributeGains: { ...(v.attributeGains ?? {}) } },
      ]),
    ),
    log: [...career.log],
    settledMatchIds: [...(career.settledMatchIds ?? [])],
    scorerSettledMatchIds: [...(career.scorerSettledMatchIds ?? [])],
    leagueTable: Object.fromEntries(
      Object.entries(career.leagueTable ?? {}).map(([k, v]) => [k, { ...v }]),
    ),
    playerSeasonStats: Object.fromEntries(
      Object.entries(career.playerSeasonStats ?? {}).map(([k, v]) => [
        k,
        { ...v },
      ]),
    ),
  };
}

function applyTableRow(
  table: Record<string, LeagueTableRow>,
  clubId: string,
  name: string,
  goalsFor: number,
  goalsAgainst: number,
  outcome: "win" | "draw" | "loss",
): void {
  const row = table[clubId] ?? (table[clubId] = emptyRow(clubId, name));
  row.played += 1;
  row.goalsFor += goalsFor;
  row.goalsAgainst += goalsAgainst;
  if (outcome === "win") {
    row.won += 1;
    row.points += 3;
  } else if (outcome === "draw") {
    row.drawn += 1;
    row.points += 1;
  } else {
    row.lost += 1;
  }
}

/**
 * Masukkan SATU hasil pertandingan ke career. Murni + idempotent.
 * Lihat aturan settlement di header file ini.
 */
export function settleMatchResult(
  career: CareerState,
  input: SettlementMatchInput,
): SettlementOutcome {
  // Aturan 2: hanya career.
  if (input.source !== "career") {
    return {
      status: "not-career",
      career,
      reason: "Quick Match tidak masuk career.",
      goalsApplied: false,
    };
  }
  // Aturan 1: idempotency key = matchId.
  const settled = career.settledMatchIds ?? [];
  if (settled.includes(input.matchId)) {
    return { status: "already-settled", career, goalsApplied: false };
  }

  // Aturan 3: tentukan kedua klub.
  const managerClubId = career.contract.clubId;
  let homeClubId = input.homeClubId;
  let awayClubId = input.awayClubId;
  let week = career.week;
  if (input.fixtureId) {
    const parsed = parseFixtureClubs(input.fixtureId, managerClubId);
    if (parsed) {
      homeClubId = parsed.homeClubId;
      awayClubId = parsed.awayClubId;
      week = parsed.week;
    }
  }
  if (!homeClubId || !awayClubId) {
    return {
      status: "invalid",
      career,
      reason:
        "Klub kandang/tandang tidak bisa ditentukan dari fixtureId maupun input.",
      goalsApplied: false,
    };
  }
  const managerIsHome = homeClubId === managerClubId;
  const outcome = resultForManager(input.score, managerIsHome);

  const next = cloneCareer(career);
  const table: Record<string, LeagueTableRow> = next.leagueTable ?? {};
  const [hg, ag] = input.score;
  const homeOutcome: "win" | "draw" | "loss" =
    outcome === "draw"
      ? "draw"
      : managerIsHome
        ? outcome
        : outcome === "win"
          ? "loss"
          : "win";
  const awayOutcome: "win" | "draw" | "loss" =
    homeOutcome === "draw"
      ? "draw"
      : homeOutcome === "win"
        ? "loss"
        : "win";
  applyTableRow(table, homeClubId, input.homeName, hg, ag, homeOutcome);
  applyTableRow(table, awayClubId, input.awayName, ag, hg, awayOutcome);
  next.leagueTable = table;

  // Aturan 6: starter klub manajer — penampilan + fitness/moral/sharpness.
  const starterIds = Object.values(next.lineup).filter(
    (id): id is string => typeof id === "string" && id.length > 0,
  );
  const fitnessDrop = Math.max(
    2,
    Math.round(6 * (input.durationMinutes / 90)),
  );
  const moraleDelta =
    outcome === "win" ? 6 : outcome === "draw" ? 2 : -5;
  let playersUpdated = 0;
  let playersSeeded = 0;
  const dev: Record<string, PlayerDevelopmentState> = {
    ...(next.playerDevelopment ?? {}),
  };
  for (const pid of starterIds) {
    const prev = dev[pid];
    if (!prev) playersSeeded += 1;
    const base: PlayerDevelopmentState = prev ?? { ...DEFAULT_DEV };
    dev[pid] = {
      ...base,
      fitness: clamp100(base.fitness - fitnessDrop),
      morale: clamp100(base.morale + moraleDelta),
      sharpness: clamp100(base.sharpness + 2),
    };
    playersUpdated += 1;
  }
  next.playerDevelopment = dev;

  // Statistik musim: penampilan + menit starter.
  const seasonStats: Record<string, PlayerSeasonStats> = {
    ...(next.playerSeasonStats ?? {}),
  };
  for (const pid of starterIds) {
    const prev = seasonStats[pid] ?? emptySeasonStats();
    seasonStats[pid] = {
      ...prev,
      appearances: prev.appearances + 1,
      minutes: prev.minutes + input.durationMinutes,
    };
  }

  // Aturan 5: gol/assist bila data pencetak tersedia.
  let goalsApplied = false;
  if (input.scorers) {
    const scorerLedger = next.scorerSettledMatchIds ?? [];
    if (!scorerLedger.includes(input.matchId)) {
      for (const s of input.scorers) {
        const prev = seasonStats[s.playerId] ?? emptySeasonStats();
        seasonStats[s.playerId] = {
          ...prev,
          goals: prev.goals + 1,
        };
        if (s.assistPlayerId) {
          const aPrev =
            seasonStats[s.assistPlayerId] ?? emptySeasonStats();
          seasonStats[s.assistPlayerId] = {
            ...aPrev,
            assists: aPrev.assists + 1,
          };
        }
      }
      scorerLedger.push(input.matchId);
      next.scorerSettledMatchIds = scorerLedger;
      goalsApplied = true;
    }
  }
  next.playerSeasonStats = seasonStats;

  // Aturan 7: reputasi + board.
  const repDelta = outcome === "win" ? 2 : outcome === "draw" ? 1 : -2;
  next.manager = {
    ...next.manager,
    reputation: clamp100(next.manager.reputation + repDelta),
  };
  next.boardConfidence = clamp100(
    (next.boardConfidence ?? 70) +
      (outcome === "win" ? 3 : outcome === "draw" ? 1 : -4),
  );
  next.log = [
    ...next.log,
    {
      week,
      text:
        `Pekan ${week}: ${input.homeName} ${hg}–${ag} ${input.awayName} ` +
        `(${input.mode === "direct" ? "Direct Play" : input.engine === "simulated" ? "Simulasi" : "Coach Match"}) — ` +
        (outcome === "win"
          ? "menang"
          : outcome === "draw"
            ? "seri"
            : "kalah") +
        `.`,
    },
  ];

  // Aturan 1: catat ledger SETELAH semua perubahan berhasil dihitung.
  next.settledMatchIds = [...settled, input.matchId];

  return {
    status: "settled",
    career: next,
    goalsApplied,
    summary: {
      homeClubId,
      awayClubId,
      resultForManager: outcome,
      tablePoints: [
        table[homeClubId]?.points ?? 0,
        table[awayClubId]?.points ?? 0,
      ],
      playersUpdated,
      playersSeeded,
    },
  };
}

export interface GameSettlementOutcome {
  status: SettlementStatus;
  /** CareerGame hasil settlement (objek yang sama bila sudah settled). */
  game: CareerGame;
  /** Alasan bila status bukan "settled"/"already-settled". */
  reason?: string;
  /** Karier game tidak menyimpan statistik pemain — selalu false. */
  goalsApplied: boolean;
  summary?: {
    homeClubId: string;
    awayClubId: string;
    resultForManager: "win" | "draw" | "loss";
  };
}

/**
 * Settlement untuk CareerGame (Batch 1 ROOT) — cermin
 * `settleMatchResult` untuk karier legacy, tapi menulis ke
 * `game.results` + ledger `game.settledMatchIds`. Murni + idempotent:
 * kunci = matchId (ledger) DAN fixtureId (results) — pemanggilan ulang
 * dengan matchId yang sama ATAU fixtureId yang sama mengembalikan
 * "already-settled" dan game TIDAK BERUBAH. Reputasi/board/moral
 * mengikuti delta yang sama dengan legacy (aturan 7 + moral aturan 6).
 * Gol/assist tidak diterapkan (karier game tidak punya
 * playerSeasonStats) — `goalsApplied` selalu false.
 */
export function settleGameMatchResult(
  game: CareerGame,
  input: SettlementMatchInput,
): GameSettlementOutcome {
  if (input.source !== "career") {
    return {
      status: "not-career",
      game,
      reason: "Quick Match tidak masuk career.",
      goalsApplied: false,
    };
  }
  const settled = game.settledMatchIds ?? [];
  if (settled.includes(input.matchId)) {
    return { status: "already-settled", game, goalsApplied: false };
  }
  if (
    input.fixtureId &&
    (game.results ?? []).some((r) => r.fixtureId === input.fixtureId)
  ) {
    return { status: "already-settled", game, goalsApplied: false };
  }

  let homeClubId = input.homeClubId;
  let awayClubId = input.awayClubId;
  if ((!homeClubId || !awayClubId) && input.fixtureId) {
    const parsed = parseFixtureClubsForGame(input.fixtureId, game.clubId);
    if (parsed) {
      homeClubId = parsed.homeClubId;
      awayClubId = parsed.awayClubId;
    }
  }
  if (!homeClubId || !awayClubId) {
    return {
      status: "invalid",
      game,
      reason:
        "Klub kandang/tandang tidak bisa ditentukan dari fixtureId maupun input.",
      goalsApplied: false,
    };
  }
  const managerClubId = game.clubId;
  const managerIsHome =
    managerClubId !== null && homeClubId === managerClubId;
  const outcome = resultForManager(input.score, managerIsHome);
  // Fallback tanggal = hari ini (lokal perangkat, bukan UTC — di WIB
  // toISOString() bisa mengembalikan tanggal kemarin).
  const date = input.date ?? todayIso();
  const fixtureId = input.fixtureId ?? `manual|${input.matchId}`;
  const [hg, ag] = input.score;

  const withResult = recordMatchResult(game, {
    fixtureId,
    date,
    homeClubId,
    awayClubId,
    homeGoals: hg,
    awayGoals: ag,
  });
  const repDelta = outcome === "win" ? 2 : outcome === "draw" ? 1 : -2;
  const boardDelta = outcome === "win" ? 3 : outcome === "draw" ? 1 : -4;
  const moraleDelta = outcome === "win" ? 6 : outcome === "draw" ? 2 : -5;
  const next: CareerGame = {
    ...withResult,
    settledMatchIds: [...settled, input.matchId],
    manager: {
      ...withResult.manager,
      reputation: clamp100(withResult.manager.reputation + repDelta),
    },
    boardConfidence: clamp100(withResult.boardConfidence + boardDelta),
    squadMorale: clamp100(withResult.squadMorale + moraleDelta),
    log: [
      ...withResult.log,
      {
        date,
        text:
          `Laga dimainkan: ${input.homeName} ${hg}–${ag} ${input.awayName} ` +
          `(${input.mode === "direct" ? "Direct Play" : input.engine === "simulated" ? "Simulasi" : "Coach Match"}) — ` +
          (outcome === "win"
            ? "menang"
            : outcome === "draw"
              ? "seri"
              : "kalah") +
          `.`,
      },
    ],
  };
  return {
    status: "settled",
    game: next,
    goalsApplied: false,
    summary: {
      homeClubId,
      awayClubId,
      resultForManager: outcome,
    },
  };
}

/**
 * Lengkapi gol/assist untuk pertandingan yang SUDAH settled di level
 * skor (mis. setelah laporan analisis merekonstruksi event log live).
 * Idempotent via `scorerSettledMatchIds`; bila match belum settled,
 * kembalikan "not-settled" tanpa perubahan.
 */
export function settleMatchScorers(
  career: CareerState,
  matchId: string,
  scorers: SettlementScorer[],
): SettlementOutcome {
  if (!(career.settledMatchIds ?? []).includes(matchId)) {
    return {
      status: "not-career",
      career,
      reason: "Pertandingan belum di-settlement level skor.",
      goalsApplied: false,
    };
  }
  if ((career.scorerSettledMatchIds ?? []).includes(matchId)) {
    return { status: "already-settled", career, goalsApplied: false };
  }
  const next = cloneCareer(career);
  const seasonStats: Record<string, PlayerSeasonStats> = {
    ...(next.playerSeasonStats ?? {}),
  };
  for (const s of scorers) {
    const prev = seasonStats[s.playerId] ?? emptySeasonStats();
    seasonStats[s.playerId] = { ...prev, goals: prev.goals + 1 };
    if (s.assistPlayerId) {
      const aPrev = seasonStats[s.assistPlayerId] ?? emptySeasonStats();
      seasonStats[s.assistPlayerId] = {
        ...aPrev,
        assists: aPrev.assists + 1,
      };
    }
  }
  next.playerSeasonStats = seasonStats;
  next.scorerSettledMatchIds = [
    ...(next.scorerSettledMatchIds ?? []),
    matchId,
  ];
  return { status: "settled", career: next, goalsApplied: true };
}

/**
 * Hook sinkron untuk match-store: dipanggil SETELAH hasil tersimpan
 * (saveMatchResult). Men-settlement ke karier GAME dulu (sumber
 * kebenaran — `game.results` + `settledMatchIds`), lalu write-back ke
 * karier LEGACY HANYA bila hasil ini milik karier legacy. Hasil milik
 * karier game (`careerId` berawalan `coachline:game:career:` — stempel
 * yang ditulis saveMatchResult untuk setiap laga career) TIDAK BOLEH
 * menyentuh legacy: tanpa guard ini tiap laga game diam-diam menambah
 * poin/gol ke `legacy.leagueTable`, entri `legacy.log`, fitness/moral
 * starter legacy, dan `legacy.settledMatchIds` — bocor ke tampilan
 * legacy begitu karier game dihapus / legacy aktif lagi (Analisis,
 * /play/career cabang legacy). Hasil TANPA careerId (save lama)
 * tetap memakai perilaku lama (write-back bila legacy ada) demi
 * kompatibilitas — jalur produksi selalu menstempel, jadi ini hanya
 * fallback. Mengembalikan outcome game + legacy (salah satunya boleh
 * null bila kariernya tidak ada), atau null bila bukan career match /
 * tidak ada karier sama sekali. TIDAK PERNAH melempar — kegagalan
 * settlement tidak boleh menggagalkan penyimpanan hasil pertandingan.
 */
export interface CareerSettlementResult {
  game: GameSettlementOutcome | null;
  legacy: SettlementOutcome | null;
}

export function trySettleCareerMatch(
  result: StoredMatchResult,
): CareerSettlementResult | null {
  try {
    if (result.source !== "career") return null;
    const input: SettlementMatchInput = {
      matchId: result.matchId,
      source: result.source,
      fixtureId: result.fixtureId,
      homeClubId: result.homeClubId,
      awayClubId: result.awayClubId,
      date: result.date ?? result.playedAt.slice(0, 10),
      homeName: result.homeName,
      awayName: result.awayName,
      score: result.score,
      mode: result.mode,
      engine: result.engine,
      durationMinutes: result.durationMinutes,
      scorers: result.detail
        ? extractScorersFromDetail(result.detail)
        : undefined,
    };
    // Lengkapi home/away dari fixtureId (format game ATAU legacy)
    // sebelum settlement legacy — parse legacy saja tidak bisa membaca
    // fixtureId game.
    const unified = loadUnifiedCareer();
    if ((!input.homeClubId || !input.awayClubId) && input.fixtureId) {
      const anchorGame = unified.game;
      const anchorLegacy = anchorGame ? null : loadCareer();
      const anchorClubId =
        anchorGame?.clubId ?? anchorLegacy?.contract.clubId ?? null;
      const parsed =
        parseGameFixtureId(input.fixtureId) ??
        (anchorClubId
          ? parseFixtureClubs(input.fixtureId, anchorClubId)
          : null);
      if (parsed) {
        input.homeClubId = parsed.homeClubId;
        input.awayClubId = parsed.awayClubId;
      }
    }

    let gameOutcome: GameSettlementOutcome | null = null;
    let legacyOutcome: SettlementOutcome | null = null;

    if (unified.game) {
      gameOutcome = settleGameMatchResult(unified.game, input);
      if (gameOutcome.status === "settled") {
        saveGameCareer(gameOutcome.game);
      }
    }
    // Guard kebocoran write-back legacy (Des 2026): hasil milik karier
    // game tidak boleh menyentuh state legacy (lihat docstring hook).
    // `careerId` eksplisit pemanggil dihormati; tanpa stempel, fallback
    // ke perilaku lama agar save lama tetap ter-settlement.
    const belongsToGameCareer =
      result.careerId?.startsWith(GAME_CAREER_PREFIX) ?? false;
    const legacy = belongsToGameCareer ? null : loadCareer();
    if (legacy) {
      legacyOutcome = settleMatchResult(legacy, input);
      if (legacyOutcome.status === "settled") {
        saveCareer(legacyOutcome.career);
      }
    }
    if (!gameOutcome && !legacyOutcome) return null;
    return { game: gameOutcome, legacy: legacyOutcome };
  } catch {
    return null;
  }
}

/** Ambil pencetak gol dari MatchDetail tersimpan (goal event live). */
export function extractScorersFromDetail(detail: {
  state: { events: { type: string; playerId?: string; team?: 0 | 1; minute: number }[] };
}): SettlementScorer[] {
  return detail.state.events
    .filter((e) => e.type === "goal" && e.playerId && e.team !== undefined)
    .map((e) => ({
      playerId: e.playerId as string,
      team: e.team as 0 | 1,
      minute: e.minute,
    }));
}
