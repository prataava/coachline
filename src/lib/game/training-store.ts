// COACHLINE Phase 3 — Training & Practice store (CHALLENGE-TRAINING).
//
// State latihan game di localStorage dengan key BARU
// "coachline:game:training:states" (map per clubId) — JANGAN menimpa
// key lama (coachline:career, coachline:training lama, dsb.).
//
// Semua perubahan atribut memakai training engine Phase 1 yang sudah
// ada (applyTrainingWeek — 26 drill, efek nyata, deterministik).
// File ini hanya membungkusnya untuk SATU sesi / SATU minggu tim dan
// mem-persist hasilnya (attributeGains kumulatif + fitness/morale/
// sharpness/fatigue + sisa cedera) dalam PlayerDevelopmentState.
// Atribut pemain 1–99 adalah ESTIMASI GAME, bukan data resmi.

import {
  applyTrainingWeek,
  getDrillById,
  seededRng,
  type PlayerWeekResult,
  type TrainingWeekReport,
} from "@/lib/engine/training-engine";
import { hashString } from "./career-store";
import type {
  Club,
  League,
  Player,
  PlayerAttributes,
  PlayerDevelopmentState,
  TrainingSchedule,
  TrainingSession,
} from "@/lib/data/types";

export const TRAINING_STATES_KEY = "coachline:game:training:states";

/** Satu sesi latihan yang sudah dijalankan (riwayat, tampil di UI). */
export interface GameTrainingSessionRecord {
  id: string;
  kind:
    | "individual"
    | "team"
    | "tactical"
    | "shooting"
    | "freekick"
    | "penalty"
    | "goalkeeper";
  playerId: string | null;
  playerName: string | null;
  drillId: string;
  drillName: string;
  intensity: 1 | 2 | 3;
  durationMin: number;
  /** Kenaikan atribut sesi ini (hanya pemain utama; tim = total skuad). */
  gains: Partial<Record<keyof PlayerAttributes, number>>;
  fitness: number | null;
  fatigue: number | null;
  morale: number | null;
  sharpness: number | null;
  injury: string | null;
  /** Hasil simulasi latihan (mekanik game): berhasil dari 10 percobaan. */
  practiceScore: { made: number; attempts: number } | null;
  createdAt: string;
}

export interface GameTrainingMatchRecord {
  id: string;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  scorers: { name: string; minute: number; teamName: string }[];
  createdAt: string;
}

export interface GameTrainingState {
  clubId: string;
  leagueId: string;
  clubName: string;
  leagueName: string;
  dev: Record<string, PlayerDevelopmentState>;
  sessions: GameTrainingSessionRecord[];
  matches: GameTrainingMatchRecord[];
  sessionCount: number;
  updatedAt: string;
}

export function newTrainingState(club: Club, league: League): GameTrainingState {
  return {
    clubId: club.id,
    leagueId: league.id,
    clubName: club.name,
    leagueName: league.name,
    dev: {},
    sessions: [],
    matches: [],
    sessionCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh: abaikan, jangan crash game.
  }
}

export function loadAllTrainingStates(): Record<string, GameTrainingState> {
  const raw = read(TRAINING_STATES_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, GameTrainingState>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadTrainingState(clubId: string): GameTrainingState | null {
  return loadAllTrainingStates()[clubId] ?? null;
}

export function saveTrainingState(state: GameTrainingState): void {
  const all = loadAllTrainingStates();
  all[state.clubId] = { ...state, updatedAt: new Date().toISOString() };
  write(TRAINING_STATES_KEY, JSON.stringify(all));
}

/** Atribut efektif pemain = atribut dasar + kenaikan kumulatif latihan. */
export function effectiveAttributes(
  player: Player,
  dev?: PlayerDevelopmentState,
): PlayerAttributes {
  const out: PlayerAttributes = { ...player.attributes };
  const gains = dev?.attributeGains;
  if (!gains) return out;
  for (const [key, gain] of Object.entries(gains)) {
    const attr = key as keyof PlayerAttributes;
    const base = out[attr];
    if (typeof base === "number" && typeof gain === "number") {
      out[attr] = Math.round(Math.min(99, base + gain) * 100) / 100;
    }
  }
  return out;
}

export function effectiveAttribute(
  player: Player,
  key: keyof PlayerAttributes,
  dev?: PlayerDevelopmentState,
): number | undefined {
  return effectiveAttributes(player, dev)[key];
}

// ---------------------------------------------------------------------------
// Satu sesi individu (dipakai Individual + semua Practice)
// ---------------------------------------------------------------------------

let sessionCounter = 0;
export function nextSessionId(): string {
  sessionCounter += 1;
  return `gts-${Date.now().toString(36)}-${sessionCounter}`;
}

/**
 * Jadwal satu sesi: sesi pilihan di Rabu + Recovery ringan di Sabtu.
 * Recovery Sabtu sengaja ada supaya engine TIDAK menghitung hari itu
 * sebagai matchday (Sabtu kosong = matchday di engine).
 */
export function buildSingleSessionSchedule(
  drillId: string,
  intensity: 1 | 2 | 3,
  durationMin: number,
): TrainingSchedule {
  const drill = getDrillById(drillId);
  const session: TrainingSession = {
    id: `game-${drillId}`,
    category: drill?.category ?? "technical",
    focus: drill?.name ?? drillId,
    intensity,
    durationMin,
  };
  const recovery: TrainingSession = {
    id: "game-recovery",
    category: "recovery",
    focus: "Recovery",
    intensity: 1,
    durationMin: 30,
  };
  return {
    Senin: [],
    Selasa: [],
    Rabu: [session],
    Kamis: [],
    Jumat: [],
    Sabtu: [recovery],
    Minggu: [],
  };
}

/** Jalankan SATU sesi untuk SATU pemain via engine. Murni (tanpa I/O). */
export function runSingleSession(
  player: Player,
  drillId: string,
  intensity: 1 | 2 | 3,
  durationMin: number,
  prevDev: PlayerDevelopmentState | undefined,
  seed: number,
): PlayerWeekResult {
  const schedule = buildSingleSessionSchedule(drillId, intensity, durationMin);
  const prevStates = prevDev ? { [player.id]: prevDev } : {};
  const report = applyTrainingWeek(schedule, [player], seed, prevStates);
  const result = report.results[0];
  if (!result) throw new Error("Training engine tidak mengembalikan hasil pemain.");
  return result;
}

/**
 * Hasil simulasi latihan (mekanik game, deterministik dari seed):
 * jumlah percobaan berhasil dari 10, peluang dari atribut relevan.
 * BUKAN hasil pertandingan nyata — label jelas di UI.
 */
export function practiceScore(
  attributeValue: number,
  seed: number,
  attempts = 10,
): { made: number; attempts: number } {
  const p = Math.min(0.95, Math.max(0.05, 0.15 + (attributeValue / 100) * 0.75));
  const rng = seededRng(seed);
  let made = 0;
  for (let i = 0; i < attempts; i++) {
    if (rng() < p) made += 1;
  }
  return { made, attempts };
}

export function practiceSeed(
  playerId: string,
  drillId: string,
  sessionCount: number,
): number {
  return hashString(`${playerId}|practice|${drillId}|${sessionCount}`);
}

// ---------------------------------------------------------------------------
// Penggabungan hasil engine ke state (kumulatif)
// ---------------------------------------------------------------------------

function mergeDev(
  prev: PlayerDevelopmentState | undefined,
  result: PlayerWeekResult,
): PlayerDevelopmentState {
  const gains: Partial<Record<keyof PlayerAttributes, number>> = {
    ...(prev?.attributeGains ?? {}),
  };
  for (const [key, gain] of Object.entries(result.attributeGains)) {
    const attr = key as keyof PlayerAttributes;
    gains[attr] =
      Math.round(((gains[attr] ?? 0) + (gain ?? 0)) * 100) / 100;
  }
  return {
    fitness: result.fitness,
    morale: result.morale,
    sharpness: result.sharpness,
    fatigue: result.fatigue,
    injuryWeeksLeft: result.injuredWeeksRemaining,
    attributeGains: gains,
  };
}

/** Terapkan hasil SATU sesi ke state + kembalikan record riwayatnya. */
export function applySingleSessionToState(
  state: GameTrainingState,
  player: Player,
  result: PlayerWeekResult,
  meta: {
    kind: GameTrainingSessionRecord["kind"];
    drillId: string;
    drillName: string;
    intensity: 1 | 2 | 3;
    durationMin: number;
    practiceScore?: { made: number; attempts: number } | null;
  },
): { state: GameTrainingState; record: GameTrainingSessionRecord } {
  const record: GameTrainingSessionRecord = {
    id: nextSessionId(),
    kind: meta.kind,
    playerId: player.id,
    playerName: player.name,
    drillId: meta.drillId,
    drillName: meta.drillName,
    intensity: meta.intensity,
    durationMin: meta.durationMin,
    gains: result.attributeGains,
    fitness: result.fitness,
    fatigue: result.fatigue,
    morale: result.morale,
    sharpness: result.sharpness,
    injury: result.injury ? result.injury.description : null,
    practiceScore: meta.practiceScore ?? null,
    createdAt: new Date().toISOString(),
  };
  const next: GameTrainingState = {
    ...state,
    dev: {
      ...state.dev,
      [player.id]: mergeDev(state.dev[player.id], result),
    },
    sessions: [record, ...state.sessions].slice(0, 50),
    sessionCount: state.sessionCount + 1,
  };
  return { state: next, record };
}

/** Terapkan laporan SATU MINGGU tim ke state (semua pemain). */
export function applyWeekReportToState(
  state: GameTrainingState,
  report: TrainingWeekReport,
  playersById: Record<string, Player>,
  meta: {
    kind: "team" | "tactical";
    drillName: string;
    intensity: 1 | 2 | 3;
    durationMin: number;
  },
): GameTrainingState {
  const dev = { ...state.dev };
  let totalGain = 0;
  for (const result of report.results) {
    dev[result.playerId] = mergeDev(dev[result.playerId], result);
    totalGain += Object.values(result.attributeGains).reduce(
      (a, b) => a + (b ?? 0),
      0,
    );
  }
  const record: GameTrainingSessionRecord = {
    id: nextSessionId(),
    kind: meta.kind,
    playerId: null,
    playerName: `${Object.keys(playersById).length} pemain skuad`,
    drillId: meta.kind,
    drillName: meta.drillName,
    intensity: meta.intensity,
    durationMin: meta.durationMin,
    gains: {},
    fitness: null,
    fatigue: null,
    morale: null,
    sharpness: null,
    injury:
      report.injuries.length > 0
        ? `${report.injuries.length} cedera: ${report.injuries.map((i) => i.playerName).join(", ")}`
        : null,
    practiceScore: null,
    createdAt: new Date().toISOString(),
  };
  void totalGain;
  return {
    ...state,
    dev,
    sessions: [record, ...state.sessions].slice(0, 50),
    sessionCount: state.sessionCount + 1,
  };
}

export function totalGainOf(
  gains: Partial<Record<keyof PlayerAttributes, number>>,
): number {
  return Math.round(
    Object.values(gains).reduce((a, b) => a + (b ?? 0), 0) * 100,
  ) / 100;
}
