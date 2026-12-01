// COACHLINE Phase 3 — Quick Play (QUICKPLAY-WATCH, Gelombang 2).
// Tipe + helper murni untuk layar Quick Play di shell game.
// Memetakan mode Quick Play (spec §E.4) ke MatchConfig engine Phase 2
// — TIDAK mengubah engine, hanya membangun konfigurasi yang sama
// seperti Quick Match 9 langkah (/play/quick).
//
// KEJUJURAN SHOOTOUT (catatan internal, BUKAN teks UI): adu penalti hanya
// dimulai otomatis bila laga knockout seri setelah extra time
// (config.knockout = true) — tidak ada mode adu penalti mandiri tanpa laga.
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
import type { FormationSlot, Player, PlayerAttributes } from "@/lib/data/types";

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
      "Laga singkat mode knockout (2 × 5 menit). Bila seri setelah extra time, pemenang ditentukan lewat adu penalti.",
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

/* ----------------- line-up berbasis kecocokan slot (B2-F) -----------------
 * Masalah audit: autoPickLineup lama memilih murni dari overall per lini
 * (FW tertinggi mengisi slot ST) — winger (Madueke, Saka) jadi ST dan
 * striker murni (Gyökeres) terbuang ke bangku cadangan, karena detail
 * posisi banyak klub di DB generik ("FW") dan overall tidak membedakan
 * peran. Perbaikan di sini (dipakai QuickPlayScreen untuk kandang +
 * tandang, BUKAN di lib/play/lineup.ts yang dipakai layar lain):
 * tiap slot dinilai dari atribut yang relevan dengan detail slotnya
 * (ST: finishing/shooting/heading/strength/composure/anticipation/
 * positioning; sayap: pace/dribbling/crossing/…), bonus bila detail
 * pemain cocok persis dengan slot, plus pengaruh kecil fitness /
 * sharpness / morale. Aturan keras posisi lini tetap berlaku: slot
 * hanya diisi pemain dengan position yang sama; bila kosong, slot
 * dibiarkan null (jujur tidak lengkap), tidak pernah lintas posisi.
 * Catatan jujur: data DB sendiri memberi Saka finishing 90 / composure
 * 89 dan detail generik "FW" untuk semua penyerang Arsenal — jadi di
 * formasi 4-4-2 (dua slot ST, tanpa slot sayap FW) Saka masih bisa jadi
 * ST kedua dari atributnya; yang diperbaiki pasti: Gyökeres kini ST
 * pertama dan Madueke (profil sayap: pace/dribbling tertinggi) tidak
 * lagi mengisi slot ST. Di formasi bersayap (4-3-3) ketiganya kembali
 * ke peran alaminya (Gyökeres ST, Saka/Madueke sayap). */

type AttrKey = keyof PlayerAttributes;

/** Atribut yang menentukan kecocokan tiap detail slot. */
const SLOT_FIT_ATTRS: Record<string, AttrKey[]> = {
  ST: ["finishing", "shooting", "heading", "strength", "composure", "anticipation", "positioning"],
  CF: ["finishing", "shooting", "heading", "strength", "composure", "anticipation", "positioning"],
  LW: ["pace", "dribbling", "crossing", "acceleration", "agility", "ballControl"],
  RW: ["pace", "dribbling", "crossing", "acceleration", "agility", "ballControl"],
  LM: ["pace", "dribbling", "crossing", "acceleration", "stamina", "passing"],
  RM: ["pace", "dribbling", "crossing", "acceleration", "stamina", "passing"],
  W: ["pace", "dribbling", "crossing", "acceleration", "agility", "ballControl"],
  CAM: ["passing", "vision", "ballControl", "dribbling", "finishing", "decisions"],
  AM: ["passing", "vision", "ballControl", "dribbling", "finishing", "decisions"],
  CM: ["passing", "shortPassing", "vision", "ballControl", "stamina", "decisions"],
  CDM: ["tackling", "marking", "positioning", "strength", "workRate", "passing"],
  DM: ["tackling", "marking", "positioning", "strength", "workRate", "passing"],
  CB: ["heading", "tackling", "marking", "strength", "jumping", "positioning"],
  LB: ["pace", "crossing", "stamina", "tackling", "acceleration", "positioning"],
  RB: ["pace", "crossing", "stamina", "tackling", "acceleration", "positioning"],
  FB: ["pace", "crossing", "stamina", "tackling", "acceleration", "positioning"],
  WB: ["pace", "crossing", "stamina", "tackling", "acceleration", "dribbling"],
};

/** Keluarga detail yang dianggap se-peran (bonus parsial bila tidak persis). */
const DETAIL_FAMILIES: Record<string, string[]> = {
  ST: ["ST", "CF"],
  CF: ["ST", "CF"],
  LW: ["LW", "RW", "LM", "RM", "W"],
  RW: ["LW", "RW", "LM", "RM", "W"],
  LM: ["LW", "RW", "LM", "RM", "W"],
  RM: ["LW", "RW", "LM", "RM", "W"],
  W: ["LW", "RW", "LM", "RM", "W"],
  CAM: ["CAM", "AM", "CM"],
  AM: ["CAM", "AM", "CM"],
  CM: ["CAM", "AM", "CM", "CDM", "DM"],
  CDM: ["CDM", "DM", "CM"],
  DM: ["CDM", "DM", "CM"],
  CB: ["CB"],
  LB: ["LB", "RB", "FB", "WB"],
  RB: ["LB", "RB", "FB", "WB"],
  FB: ["LB", "RB", "FB", "WB"],
  WB: ["LB", "RB", "FB", "WB"],
};

function attrValue(p: Player, key: AttrKey): number {
  const v = p.attributes?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : 50;
}

/** Rata-rata atribut yang relevan untuk detail slot (skala 0–100). */
export function slotFitMean(player: Player, slotDetail: string): number {
  const keys = SLOT_FIT_ATTRS[slotDetail];
  if (!keys) return player.overall;
  const vals = keys.map((k) => attrValue(player, k));
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/**
 * Skor kecocokan pemain untuk satu slot: kecocokan atribut + bonus
 * detail posisi + pengaruh kecil kebugaran/ketajaman/moral.
 * Skala kira-kira 0–110; hanya dipakai membandingkan kandidat slot yang sama.
 */
export function lineupSlotScore(player: Player, slot: FormationSlot): number {
  const fit = slotFitMean(player, slot.detail);
  let bonus = 0;
  if (player.detail === slot.detail) bonus = 6;
  else if ((DETAIL_FAMILIES[slot.detail] ?? []).includes(player.detail)) bonus = 3;
  const fitness =
    (player.fitness - 80) * 0.08 +
    (player.sharpness - 60) * 0.04 +
    (player.morale - 70) * 0.04;
  return fit + bonus + fitness;
}

/**
 * Isi Starting XI dengan skor kecocokan slot (bukan overall murni).
 * Aturan keras: slot hanya diisi pemain dengan position yang sama;
 * slot tanpa kandidat dibiarkan null.
 */
export function pickLineupBySlotFit(
  squad: Player[],
  slots: FormationSlot[],
): Record<number, string | null> {
  const used = new Set<string>();
  const lineup: Record<number, string | null> = {};
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of squad) {
      if (used.has(p.id) || p.position !== slot.position) continue;
      const score = lineupSlotScore(p, slot);
      if (score > bestScore || (score === bestScore && best && p.overall > best.overall)) {
        best = p;
        bestScore = score;
      }
    }
    if (best) {
      used.add(best.id);
      lineup[i] = best.id;
    } else {
      lineup[i] = null;
    }
  }
  return lineup;
}

/** Seperti pickLineupBySlotFit, mencoba beberapa formasi berurutan. */
export function pickLineupForFormationsBySlotFit(
  squad: Player[],
  formationsSlots: FormationSlot[][],
): { formationIndex: number; lineup: Record<number, string | null> } {
  for (let i = 0; i < formationsSlots.length; i++) {
    const slots = formationsSlots[i];
    const lineup = pickLineupBySlotFit(squad, slots);
    if (slots.every((_, j) => lineup[j] != null)) {
      return { formationIndex: i, lineup };
    }
  }
  const first = formationsSlots[0] ?? [];
  return { formationIndex: 0, lineup: pickLineupBySlotFit(squad, first) };
}

/* ----------------- adu penalti mandiri (B2-F) -----------------
 * Engine TIDAK punya entry point adu penalti mandiri: startShootout
 * bersifat privat dan hanya dipanggil saat laga knockout seri setelah
 * extra time. ShootoutArena (QuickPlayScreen) memakai jalan yang ada:
 * laga knockout 2 menit dilewati cepat (stepSubsteps, API publik) sampai
 * fase "penalties", lalu tiap tendangan dijalankan engine (fisika bola +
 * finishing/composure penendang + tebakan kiper). Urutan penendang
 * engine = urutan slotIndex pemain lapangan — jadi susunan XI laga
 * singkat ini diurutkan ulang agar 5 penendang pilihan menempati slot
 * 1–5 (slot 0 tetap kiper). Laga singkatnya tidak ditonton dan tidak
 * dihitung sebagai hasil — hanya jembatan menuju adu penalti; bila
 * laga singkat tidak seri, arena jujur menampilkan skornya dan
 * menawarkan ulangi dengan seed baru. */

/** Skor penendang penalti: finishing + composure + shooting. */
export function shootoutTakerScore(player: Player): number {
  return (
    attrValue(player, "finishing") +
    attrValue(player, "composure") +
    attrValue(player, "shooting")
  );
}

/** 5 penendang terbaik dari pemain lapangan (bukan kiper), sesuai urutan. */
export function pickShootoutTakers(fieldPlayers: Player[]): Player[] {
  return [...fieldPlayers]
    .filter((p) => p.position !== "GK")
    .sort(
      (a, b) =>
        shootoutTakerScore(b) - shootoutTakerScore(a) ||
        b.overall - a.overall,
    )
    .slice(0, 5);
}

/**
 * Susun ulang XI (urut slot) untuk laga jembatan adu penalti: slot 0
 * tetap kiper, slot 1–5 = 5 penendang pilihan sesuai urutan, sisanya =
 * pemain lapangan lain diurutkan skor penendang (untuk sudden death).
 */
export function orderLineupForShootout(
  slotOrderedXI: Player[],
  takerIds: string[],
): string[] {
  if (slotOrderedXI.length === 0) return [];
  const gk = slotOrderedXI[0];
  const rest = slotOrderedXI.slice(1);
  const byId = new Map(rest.map((p) => [p.id, p]));
  const takers = takerIds
    .map((id) => byId.get(id))
    .filter((p): p is Player => p !== undefined);
  const takerSet = new Set(takers.map((p) => p.id));
  const others = rest
    .filter((p) => !takerSet.has(p.id))
    .sort(
      (a, b) =>
        shootoutTakerScore(b) - shootoutTakerScore(a) ||
        b.overall - a.overall,
    );
  return [gk.id, ...takers.map((p) => p.id), ...others.map((p) => p.id)];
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
