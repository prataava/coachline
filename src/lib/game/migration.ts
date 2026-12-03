// COACHLINE Phase 3 — Migrasi karier legacy → karier game baru (F1).
// Jembatan satu arah: coachline:career (+ coachline:saves) →
// coachline:game:career:*.
//
// ATURAN: baca + copy + validasi. Key lama TIDAK PERNAH dihapus atau
// ditimpa oleh migrasi — pengguna selalu bisa kembali ke karier lamanya
// lewat rute Phase 1–2 (/career, /saves). Migrasi idempotent dalam arti
// aman diulang: tiap migrasi membuat CareerGame baru di slot game yang
// dipilih pemanggil (slot dipilih UI, bukan di sini).
import {
  addDays,
  defaultFinancialRules,
  defaultOptions,
  defaultWorldConfig,
  listGameCareerSlots,
  loadGameCareer,
  type CareerGame,
  type CareerMatchResult,
} from "./career-store";
import { loadCareer, loadSaves } from "@/lib/store/career-store";
import type { CareerState, SaveSlotData } from "@/lib/data/types";

export interface LegacyCareerSummary {
  managerName: string;
  clubId: string;
  /** Nama klub hasil lookup DB (bila pemanggil menyediakannya) — UI
   * menampilkan ini, bukan raw clubId (Batch 1 ROOT). */
  clubName?: string;
  season: string;
  week: number;
  boardConfidence: number | null;
  settledMatches: number;
  logEntries: number;
}

export function summarizeLegacyCareer(
  legacy: CareerState,
  clubName?: string,
): LegacyCareerSummary {
  return {
    managerName: legacy.manager?.name ?? "Manajer",
    clubId: legacy.contract?.clubId ?? "",
    clubName: clubName ?? undefined,
    season: legacy.season ?? "2026/27",
    week: legacy.week ?? 1,
    boardConfidence: legacy.boardConfidence ?? null,
    settledMatches: legacy.settledMatchIds?.length ?? 0,
    logEntries: legacy.log?.length ?? 0,
  };
}

/**
 * Kunci dedup migrasi (Batch 1 ROOT): manajer + klub + musim. Dua
 * migrasi dari karier legacy yang sama TIDAK BOLEH membuat dua CareerGame.
 */
export function migrationDedupKey(
  managerName: string,
  clubId: string,
  season: string,
): string {
  return `${managerName.trim().toLowerCase()}|${clubId}|${season}`;
}

/**
 * Cari CareerGame hasil migrasi dari karier legacy tertentu (bila sudah
 * pernah dimigrasikan). Dipakai sebelum migrasi ulang — kembalikan game
 * yang sudah ada, jangan buat duplikat.
 */
export function findMigratedGame(
  managerName: string,
  clubId: string,
  season: string,
): CareerGame | null {
  const key = migrationDedupKey(managerName, clubId, season);
  for (const s of listGameCareerSlots()) {
    const game = loadGameCareer(s.slot);
    if (!game || !game.migratedFromLegacy) continue;
    if (
      migrationDedupKey(
        game.manager.name,
        game.clubId ?? "",
        game.season,
      ) === key
    ) {
      return game;
    }
  }
  return null;
}

/**
 * Migrasi dengan dedup (Batch 1 ROOT): bila karier legacy ini SUDAH
 * pernah dimigrasikan (kunci manajer+klub+musim cocok), kembalikan game
 * yang sudah ada dengan `alreadyMigrated: true` — TIDAK membuat slot
 * baru. Tawaran migrasi jadi permanen + aman diulang.
 */
export function migrateLegacyCareerOnce(
  legacy: CareerState,
  opts: MigrateOptions,
): MigrationResult & { alreadyMigrated?: boolean } {
  const managerName = legacy.manager?.name?.trim() ?? "";
  const clubId = legacy.contract?.clubId ?? "";
  const season = legacy.season ?? "2026/27";
  if (managerName && clubId) {
    const existing = findMigratedGame(managerName, clubId, season);
    if (existing) {
      return { ok: true, game: existing, alreadyMigrated: true };
    }
  }
  return migrateLegacyCareer(legacy, opts);
}

export interface LegacyMigrationCandidate {
  /** "active" = key coachline:career; "slot" = satu entri coachline:saves. */
  source: "active" | "slot";
  slot?: number;
  career: CareerState;
  summary: LegacyCareerSummary;
  /** true bila karier ini sudah punya CareerGame hasil migrasi. */
  alreadyMigrated: boolean;
}

/**
 * Semua karier legacy yang bisa dimigrasikan — aktif + tiap slot
 * `coachline:saves` — beserta status dedup-nya. Tawaran migrasi
 * permanen: pemanggil menampilkan kandidat yang belum dimigrasikan
 * selama masih ada; yang sudah dimigrasikan tidak ditawarkan lagi.
 */
export function listLegacyMigrationCandidates(): LegacyMigrationCandidate[] {
  const out: LegacyMigrationCandidate[] = [];
  const push = (source: "active" | "slot", career: CareerState, slot?: number) => {
    const managerName = career.manager?.name?.trim() ?? "";
    const clubId = career.contract?.clubId ?? "";
    const season = career.season ?? "2026/27";
    out.push({
      source,
      slot,
      career,
      summary: summarizeLegacyCareer(career),
      alreadyMigrated:
        managerName !== "" &&
        clubId !== "" &&
        findMigratedGame(managerName, clubId, season) !== null,
    });
  };
  const detected = detectLegacyCareer();
  if (detected.career) push("active", detected.career);
  for (const s of detected.saves) {
    if (s.career) push("slot", s.career, s.slot);
  }
  return out;
}

export interface MigrateOptions {
  /** Slot game tujuan (1–5). */
  slot: number;
  /** Nama klub hasil lookup DB nyata (bila ada). Fallback: clubId. */
  clubName?: string;
  /** ID liga klub (bila ada). */
  leagueId?: string;
  /** Nama liga (bila ada). */
  leagueName?: string;
  /** Reputasi klub 0–100 (bila ada) — dipakai rumus anggaran. */
  clubReputation?: number;
}

export type MigrationResult =
  | { ok: true; game: CareerGame }
  | { ok: false; error: string };

function seasonStartDate(season: string): string {
  const year = Number.parseInt(season.slice(0, 4), 10);
  return Number.isFinite(year) ? `${year}-07-01` : "2026-07-01";
}

/**
 * Konversi murni legacy CareerState → CareerGame. Tanggal game =
 * awal musim + (minggu-1) × 7 hari (minggu legacy 1–52). Klasemen
 * parsial + ledger settlement legacy dibawa apa adanya (label jelas di
 * UI hub). `results` mulai kosong — hasil laga baru dicatat lewat
 * `recordMatchResult`, bukan dari klasemen lama (klasemen lama tidak
 * menyimpan skor per laga, jadi tidak bisa direkonstruksi jujur).
 */
export function migrateLegacyCareer(
  legacy: CareerState,
  opts: MigrateOptions,
): MigrationResult {
  if (!legacy || typeof legacy !== "object") {
    return { ok: false, error: "Save karier lama tidak valid." };
  }
  const managerName = legacy.manager?.name?.trim();
  if (!managerName) {
    return { ok: false, error: "Karier lama tidak punya nama manajer." };
  }
  const clubId = legacy.contract?.clubId;
  if (!clubId) {
    return { ok: false, error: "Karier lama tidak punya klub (kontrak kosong)." };
  }
  if (!Number.isInteger(opts.slot) || opts.slot < 1 || opts.slot > 5) {
    return { ok: false, error: "Slot tujuan harus 1–5." };
  }
  const season = legacy.season ?? "2026/27";
  const week = Math.max(1, Math.min(52, legacy.week ?? 1));
  const currentDate = addDays(seasonStartDate(season), (week - 1) * 7);
  const reputation = opts.clubReputation ?? legacy.manager?.reputation ?? 50;
  const clubName = opts.clubName ?? clubId;
  const boardTarget = legacy.contract?.leagueTarget ?? "Finis sesuai ekspektasi dewan";
  const now = new Date().toISOString();
  const legacyLog = (legacy.log ?? []).slice(-20).map((l) => ({
    date: currentDate,
    text: `[Karier lama, minggu ${l.week}] ${l.text}`,
  }));

  const game: CareerGame = {
    id: `game-migrated-${opts.slot}-${Date.now().toString(36)}`,
    slot: opts.slot,
    createdAt: now,
    updatedAt: now,
    careerType: "club",
    teamType: "mens",
    managerGender: legacy.manager?.gender ?? "Pria",
    nations: [],
    leagueIds: opts.leagueId ? [opts.leagueId] : [],
    clubId,
    clubName,
    leagueName: opts.leagueName ?? null,
    clubReputation: reputation,
    manager: legacy.manager,
    coachingStyle: {
      leadership: legacy.manager?.leadership ?? "Motivator",
      philosophy: legacy.manager?.philosophy ?? "possession",
      mentality: "Seimbang",
      pressing: "Sedang",
    },
    difficulty: "normal",
    financialRules: defaultFinancialRules(),
    worldConfig: defaultWorldConfig(),
    options: defaultOptions(),
    season,
    currentDate,
    boardConfidence: legacy.boardConfidence ?? 65,
    supporterConfidence: 60,
    squadMorale: 65,
    transferBudget: Math.round(2000000 + reputation * 120000),
    wageBudget: Math.round((2000000 + reputation * 120000) * 0.12),
    objectives: [
      { id: "obj-league", text: `Target liga: ${boardTarget}`, done: false },
      {
        id: "obj-youth",
        text: "Beri menit bermain kepada pemain muda akademi",
        done: false,
      },
      {
        id: "obj-morale",
        text: "Jaga moral skuad di atas 60 sepanjang musim",
        done: false,
      },
    ],
    inbox: [
      {
        id: `inbox-migrated-${opts.slot}`,
        category: "Direksi",
        title: "Karier lamamu sudah dimigrasikan",
        body: `Karier ${managerName} di ${clubName} (musim ${season}, minggu ${week}) disalin ke format game baru. Karier lamamu di coachline:career TIDAK dihapus — kamu tetap bisa membukanya lewat rute Phase 1–2. Klasemen parsial dan ${legacy.settledMatchIds?.length ?? 0} laga yang sudah di-settlement ikut dibawa.`,
        date: currentDate,
        read: false,
        source: "real",
      },
    ],
    log: [
      {
        date: currentDate,
        text: `${managerName} melanjutkan karier di ${clubName} setelah migrasi dari save lama (musim ${season}, minggu ${week}).`,
      },
      ...legacyLog,
    ],
    matchesPlayed: legacy.settledMatchIds?.length ?? 0,
    results: [] as CareerMatchResult[],
    migratedFromLegacy: true,
    legacyLeagueTable: legacy.leagueTable
      ? Object.fromEntries(
          Object.entries(legacy.leagueTable).map(([clubIdKey, row]) => [
            clubIdKey,
            {
              played: row.played,
              won: row.won,
              drawn: row.drawn,
              lost: row.lost,
              goalsFor: row.goalsFor,
              goalsAgainst: row.goalsAgainst,
              points: row.points,
            },
          ]),
        )
      : undefined,
    legacySettledMatchIds: legacy.settledMatchIds ? [...legacy.settledMatchIds] : [],
  };
  return { ok: true, game };
}

/** Baca karier legacy aktif + slot save legacy (storage, aman di server). */
export function detectLegacyCareer(): {
  career: CareerState | null;
  saves: SaveSlotData[];
} {
  try {
    return { career: loadCareer(), saves: loadSaves() };
  } catch {
    return { career: null, saves: [] };
  }
}
