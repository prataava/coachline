// COACHLINE Phase 3 — Quick Play (QUICKPLAY-WATCH, Gelombang 2).
// Tipe + helper murni untuk layar Quick Play di shell game.
// Memetakan mode Quick Play (spec §E.4) ke MatchConfig engine Phase 2
// — TIDAK mengubah engine, hanya membangun konfigurasi yang sama
// seperti Quick Match 9 langkah (/play/quick).
//
// KEJUJURAN SHOOTOUT: engine live PUNYA ShootoutState (tipe +
// startShootout internal di simulation.ts) TAPI tidak ada API publik
// untuk memulai adu penalti mandiri — shootout hanya dimulai otomatis
// bila laga knockout seri setelah extra time (config.knockout = true).
// Maka mode "shootout" di sini = laga singkat mode knockout; bila
// seri setelah ET, adu penalti engine berjalan di match shell. Tidak
// ada simulasi penalti karangan di helper ini.

import { defaultTactics } from "@/lib/engine/live/types";
import type {
  Difficulty,
  ShootoutState,
  TeamIndex,
  Weather,
} from "@/lib/engine/live/types";
import type { MatchConfig, MatchMode } from "@/app/play/types";

export type { ShootoutState } from "@/lib/engine/live/types";

/* ------------------------- mode ------------------------- */

export type QuickPlayModeId =
  | "friendly"
  | "versus-ai"
  | "direct"
  | "coach"
  | "shootout"
  | "custom";

export interface QuickPlayModeMeta {
  id: QuickPlayModeId;
  label: string;
  description: string;
  /** Mode engine yang dipakai saat START MATCH. */
  engineMode: MatchMode;
  /** Kesulitan default yang disarankan untuk mode ini. */
  defaultDifficulty: Difficulty;
  /** Durasi default (menit total). */
  defaultDurationMinutes: number;
  /** Apakah mode ini memaksa knockout (shootout bila seri). */
  knockout: boolean;
}

export const QUICKPLAY_MODES: QuickPlayModeMeta[] = [
  {
    id: "friendly",
    label: "Friendly Match",
    description:
      "Laga persahabatan santai vs AI — Coach Mode, kesulitan seimbang.",
    engineMode: "coach",
    defaultDifficulty: "semipro",
    defaultDurationMinutes: 20,
    knockout: false,
  },
  {
    id: "versus-ai",
    label: "Local Versus AI",
    description:
      "Uji kemampuan melawan AI lawan yang lebih agresif — Coach Mode, kesulitan Professional.",
    engineMode: "coach",
    defaultDifficulty: "professional",
    defaultDurationMinutes: 20,
    knockout: false,
  },
  {
    id: "direct",
    label: "Direct Play",
    description:
      "Kendalikan langsung pemain yang membawa bola: oper, tembak, dribel, tekel.",
    engineMode: "direct",
    defaultDifficulty: "semipro",
    defaultDurationMinutes: 20,
    knockout: false,
  },
  {
    id: "coach",
    label: "Coach Match",
    description:
      "Pimpin dari pinggir lapangan: taktik, instruksi, pergantian pemain.",
    engineMode: "coach",
    defaultDifficulty: "semipro",
    defaultDurationMinutes: 20,
    knockout: false,
  },
  {
    id: "shootout",
    label: "Penalty Shootout",
    description:
      "Laga singkat mode knockout (2 × 5 menit). Bila seri setelah extra time, adu penalti engine berjalan di match shell. Adu penalti mandiri tanpa laga belum tersedia di engine — tidak ada API publik untuk memulainya.",
    engineMode: "coach",
    defaultDifficulty: "semipro",
    defaultDurationMinutes: 10,
    knockout: true,
  },
  {
    id: "custom",
    label: "Custom Match",
    description:
      "Atur sendiri semuanya: durasi penuh, cuaca, kesulitan, dan mode knockout bila mau.",
    engineMode: "coach",
    defaultDifficulty: "semipro",
    defaultDurationMinutes: 90,
    knockout: false,
  },
];

export function quickPlayMode(id: QuickPlayModeId): QuickPlayModeMeta {
  return (
    QUICKPLAY_MODES.find((m) => m.id === id) ?? QUICKPLAY_MODES[0]
  );
}

/* ------------------------- draf setup ------------------------- */

export interface QuickPlayDraft {
  mode: QuickPlayModeId;
  homeId: string | null;
  awayId: string | null;
  stadium: string;
  weather: Weather;
  durationMinutes: number;
  difficulty: Difficulty;
  formationId: string;
  /** Hanya dipakai mode custom (dan shootout memaksa true). */
  knockout: boolean;
}

export function defaultQuickPlayDraft(): QuickPlayDraft {
  return {
    mode: "friendly",
    homeId: null,
    awayId: null,
    stadium: "",
    weather: "clear",
    durationMinutes: 20,
    difficulty: "semipro",
    formationId: "4-4-2",
    knockout: false,
  };
}

/** Terapkan default mode saat pengguna memilih mode (durasi/kesulitan/knockout). */
export function applyModeDefaults(
  draft: QuickPlayDraft,
  mode: QuickPlayModeId,
): QuickPlayDraft {
  const meta = quickPlayMode(mode);
  return {
    ...draft,
    mode,
    durationMinutes: meta.defaultDurationMinutes,
    difficulty: meta.defaultDifficulty,
    knockout: meta.knockout,
  };
}

export function quickPlayCanStart(draft: QuickPlayDraft): boolean {
  return (
    draft.homeId !== null &&
    draft.awayId !== null &&
    draft.homeId !== draft.awayId &&
    draft.stadium !== ""
  );
}

/* ------------------------- mapping ke MatchConfig ------------------------- */

export interface QuickPlayLineups {
  homeLineup: string[];
  homeBench: string[];
  homeFormation: string;
  awayLineup: string[];
  awayBench: string[];
  awayFormation: string;
}

export interface QuickPlayClubNames {
  homeName: string;
  awayName: string;
}

/**
 * Bangun MatchConfig engine dari draf + line-up yang sudah dipilih.
 * Validasi: 11 pemain per tim, tanpa ID kosong. Seed acak bila tidak
 * diberikan (opsional `seed` untuk determinisme di test).
 */
export function buildQuickPlayConfig(
  draft: QuickPlayDraft,
  clubs: QuickPlayClubNames,
  lineups: QuickPlayLineups,
  seed?: number,
): MatchConfig {
  if (!draft.homeId || !draft.awayId) {
    throw new Error("Kedua klub harus dipilih sebelum membangun konfigurasi.");
  }
  if (draft.homeId === draft.awayId) {
    throw new Error("Klub kandang dan tandang harus berbeda.");
  }
  if (lineups.homeLineup.length !== 11 || lineups.awayLineup.length !== 11) {
    throw new Error("Line-up harus berisi tepat 11 pemain per tim.");
  }
  if (
    [...lineups.homeLineup, ...lineups.awayLineup].some((id) => !id)
  ) {
    throw new Error("Line-up tidak boleh berisi slot kosong.");
  }
  const meta = quickPlayMode(draft.mode);
  return {
    home: {
      clubId: draft.homeId,
      name: clubs.homeName,
      lineup: lineups.homeLineup,
      bench: lineups.homeBench,
      formation: lineups.homeFormation,
    },
    away: {
      clubId: draft.awayId,
      name: clubs.awayName,
      lineup: lineups.awayLineup,
      bench: lineups.awayBench,
      formation: lineups.awayFormation,
    },
    tactics: defaultTactics(lineups.homeFormation),
    awayTactics: defaultTactics(lineups.awayFormation),
    difficulty: draft.difficulty,
    durationMinutes: draft.durationMinutes,
    stadium: draft.stadium,
    weather: draft.weather,
    seed:
      seed ?? Math.floor(Math.random() * 1_000_000_000),
    mode: meta.engineMode,
    knockout: draft.knockout || meta.knockout || undefined,
    source: "quick",
  };
}

/* ------------------------- helper ShootoutState (baca saja) ------------------------- */

/** Pemenang adu penalti dari state engine, atau null bila belum diputuskan. */
export function shootoutWinner(
  state: ShootoutState,
): TeamIndex | null {
  if (state.stage !== "done") return null;
  if (state.score[0] === state.score[1]) return null;
  return state.score[0] > state.score[1] ? 0 : 1;
}

/** Apakah adu penalti sudah selesai (stage done). */
export function isShootoutDone(state: ShootoutState): boolean {
  return state.stage === "done";
}

/** Jumlah tendangan yang sudah diambil tiap tim. */
export function shootoutKicksTaken(state: ShootoutState): [number, number] {
  return [
    state.kicks.filter((k) => k.team === 0).length,
    state.kicks.filter((k) => k.team === 1).length,
  ];
}
