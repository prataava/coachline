// COACHLINE — Estimator atribut pemain (Impl-1).
//
// SEMUA angka yang dihasilkan file ini adalah ESTIMASI GAME (bukan data
// resmi), sesuai spek §4 dan R2: tidak ada provider (API-Football /
// Sportmonks) yang menyediakan atribut gaya Football Manager, overall /
// potential, market value, atau gaji. UI WAJIB melabelinya "Estimasi game".
// Fakta pemain (nama, posisi, klub, nomor, kewarganegaraan, tanggal lahir)
// berasal dari riset manual dan dicatat di provenance pemain — estimator
// ini TIDAK PERNAH mengubah fakta tersebut.
//
// Prinsip estimator:
// 1. Deterministik — input yang sama (id pemain + posisi + detail + liga +
//    umur) selalu menghasilkan output yang sama. Keacakan memakai hash
//    stabil (FNV-1a) dari ID pemain, bukan Math.random().
// 2. Profil per posisi — GK unggul di reflexes/handling/diving, bek di
//    tackling/marking, gelandang di passing/vision, penyerang di
//    finishing/pace. Detail posisi (CB, FB, CDM, CAM, ST, dst.) memberi
//    penyesuaian tambahan (lihat OFFSET_DETAIL).
// 3. Kekuatan liga — liga top memberi dorongan overall lebih besar daripada
//    liga yang lebih lemah (lihat LEAGUE_STRENGTH). Ini perkiraan kasar
//    berbasis tier liga, BUKAN penilaian pemain per pemain: dua pemain
//    dengan hash sama di liga yang sama mendapat overall yang sama.
// 4. Kurva umur — atribut fisik menurun setelah usia 30, atribut mental
//    naik seiring pengalaman; pemain muda punya potential lebih tinggi
//    daripada overall-nya.
//
// Rumus (didokumentasikan juga di src/lib/data/DATA-COVERAGE.md):
// - overall dasar = 54 + hash01(id, "overall") * 18  (54–72)
//     + LEAGUE_STRENGTH[liga]  + penyesuaian umur (puncak 26–30: +2)
//     lalu dijepit ke 45–90.
// - potential = overall + bonus umur (<19: +8..12; 19–21: +6; 22–24: +3;
//     25–27: +1; 28+: +0), dijepit ke overall–94.
// - tiap atribut = overall + OFFSET_POSISI + OFFSET_DETAIL + jitter
//     hash (-5..+5) + efek umur (fisik -1,2/tahun di atas 30; mental
//     +0,5/tahun pengalaman s.d. +4), dijepit ke 30–99.
// - marketValue (EUR) = (overall - 42)^2,6 * 1400 * pengaliLiga
//     * faktorUmur * (1 + (potential - overall) * 0,03), dibulatkan ke
//     kelipatan €10.000, maks. €150 juta.
// - salary (EUR/tahun) = marketValue * (0,05 + hash01 * 0,04),
//     min. €1.000, maks. €25 juta (selalu di bawah market value).

import type { PlayerAttributes, PositionCode } from "./types";

/** Hash FNV-1a 32-bit — stabil antar proses dan antar load. */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Angka 0..1 yang deterministik dari (id, salt). */
export function hash01(id: string, salt: string): number {
  return hashString(`${salt}:${id}`) / 0xffffffff;
}

/** Jitter deterministik -5..+5 dari (id, salt). */
function jitter(id: string, salt: string): number {
  return Math.round(hash01(id, salt) * 10 - 5);
}

/**
 * Dorongan overall per liga (perkiraan kasar kekuatan liga, BUKAN data
 * resmi). Liga yang belum ada di peta ini mendapat 0.
 */
export const LEAGUE_STRENGTH: Record<string, number> = {
  "premier-league": 7,
  "la-liga": 6,
  bundesliga: 6,
  "serie-a": 5,
  "ligue-1": 5,
  "primeira-liga": 3,
  eredivisie: 2,
  "campeonato-brasileiro-serie-a": 2,
  "j1-league": 1,
  "saudi-pro-league": 1,
  "k-league-1": 0,
  mls: 0,
  "liga-1-indonesia": -6,
};

/** Pengali market value per liga (perkiraan kasar daya ekonomi liga). */
export const LEAGUE_VALUE_MULTIPLIER: Record<string, number> = {
  "premier-league": 1.8,
  "la-liga": 1.6,
  bundesliga: 1.5,
  "serie-a": 1.4,
  "ligue-1": 1.4,
  "primeira-liga": 0.9,
  "saudi-pro-league": 1.2,
  mls: 1.0,
  eredivisie: 0.8,
  "campeonato-brasileiro-serie-a": 0.7,
  "j1-league": 0.6,
  "k-league-1": 0.55,
  "liga-1-indonesia": 0.25,
};

export const MIN_OVERALL = 45;
export const MAX_OVERALL = 90;
export const MAX_POTENTIAL = 94;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Penyesuaian overall dari umur (puncak performa 26–30 tahun). */
function ageOverallAdjustment(age: number | null): number {
  if (age === null) return 0;
  if (age <= 20) return -2;
  if (age <= 25) return 1;
  if (age <= 30) return 2;
  if (age <= 33) return 0;
  return -3;
}

/** Bonus potential dari umur — pemain muda masih bisa berkembang jauh. */
function potentialBonus(age: number | null, id: string): number {
  if (age === null) return 2;
  if (age < 19) return 8 + Math.round(hash01(id, "pot-young") * 4);
  if (age <= 21) return 6;
  if (age <= 24) return 3;
  if (age <= 27) return 1;
  return 0;
}

/**
 * Offset atribut per kelompok posisi. Atribut yang tidak tercantum = 0.
 * Nilai positif = kekuatan khas posisi itu; negatif = kelemahan khas.
 */
const POSITION_OFFSETS: Record<
  PositionCode,
  Partial<Record<keyof PlayerAttributes, number>>
> = {
  GK: {
    passing: 2,
    longPassing: 2,
    vision: -4,
    ballControl: -2,
    dribbling: -10,
    finishing: -18,
    firstTouch: -4,
    crossing: -12,
    heading: -6,
    tackling: -8,
    marking: -6,
    positioning: 6,
    shooting: -16,
    setPieces: -8,
    pace: -8,
    acceleration: -6,
    sprintSpeed: -8,
    stamina: -4,
    strength: 4,
    agility: 6,
    balance: 2,
    jumping: 6,
    decisions: 2,
    concentration: 6,
    composure: 4,
    anticipation: 6,
    reflexes: 9,
    handling: 9,
    diving: 8,
    oneOnOne: 7,
    aerialAbility: 7,
    distribution: 4,
    communication: 6,
  },
  DF: {
    passing: 2,
    longPassing: 3,
    vision: -2,
    ballControl: 0,
    dribbling: -4,
    finishing: -6,
    firstTouch: 0,
    crossing: 2,
    heading: 5,
    tackling: 8,
    marking: 8,
    positioning: 6,
    shooting: -4,
    setPieces: -2,
    pace: 2,
    acceleration: 1,
    sprintSpeed: 2,
    stamina: 3,
    strength: 5,
    agility: 0,
    balance: 1,
    jumping: 5,
    decisions: 2,
    concentration: 4,
    composure: 2,
    anticipation: 4,
    workRate: 3,
    teamwork: 3,
    determination: 2,
    aggression: 4,
  },
  MF: {
    passing: 8,
    shortPassing: 8,
    longPassing: 6,
    vision: 7,
    ballControl: 6,
    dribbling: 3,
    finishing: -2,
    firstTouch: 5,
    crossing: 2,
    heading: -4,
    tackling: 3,
    marking: 1,
    positioning: 4,
    shooting: 1,
    setPieces: 3,
    pace: 1,
    acceleration: 1,
    sprintSpeed: 0,
    stamina: 4,
    strength: 0,
    agility: 2,
    balance: 2,
    jumping: -3,
    decisions: 5,
    concentration: 2,
    composure: 4,
    anticipation: 4,
    workRate: 4,
    teamwork: 5,
    determination: 2,
  },
  FW: {
    passing: 0,
    shortPassing: 0,
    longPassing: -3,
    vision: 2,
    ballControl: 5,
    dribbling: 6,
    finishing: 9,
    firstTouch: 6,
    crossing: 1,
    heading: 3,
    tackling: -8,
    marking: -8,
    positioning: 6,
    shooting: 8,
    setPieces: 2,
    pace: 6,
    acceleration: 6,
    sprintSpeed: 6,
    stamina: 0,
    strength: 2,
    agility: 4,
    balance: 3,
    jumping: 3,
    decisions: 3,
    concentration: 0,
    composure: 5,
    anticipation: 5,
    workRate: 1,
    teamwork: 0,
    determination: 3,
    aggression: 1,
  },
};

/**
 * Penyesuaian tambahan dari detail posisi (CB, LB/RB, CDM, CM, CAM,
 * LW/RW, ST/CF, dst.). Detail yang tidak dikenal = tanpa penyesuaian.
 * Detail gabungan seperti "LB/RB" dinormalisasi ke komponen pertamanya.
 */
const DETAIL_OFFSETS: Record<
  string,
  Partial<Record<keyof PlayerAttributes, number>>
> = {
  CB: { heading: 4, strength: 3, jumping: 3, pace: -3, tackling: 2 },
  LB: { pace: 3, crossing: 4, stamina: 2, tackling: 1 },
  RB: { pace: 3, crossing: 4, stamina: 2, tackling: 1 },
  FB: { pace: 3, crossing: 3, stamina: 2 },
  CDM: { tackling: 3, positioning: 3, passing: 2, marking: 2 },
  DM: { tackling: 3, positioning: 3, passing: 2, marking: 2 },
  CM: { passing: 2, stamina: 2, vision: 2, teamwork: 2 },
  CAM: { vision: 3, passing: 2, finishing: 2, dribbling: 2 },
  AM: { vision: 3, passing: 2, finishing: 2, dribbling: 2 },
  LM: { crossing: 3, pace: 2, stamina: 2 },
  RM: { crossing: 3, pace: 2, stamina: 2 },
  LW: { dribbling: 3, pace: 2, finishing: 2, crossing: 2 },
  RW: { dribbling: 3, pace: 2, finishing: 2, crossing: 2 },
  ST: { finishing: 3, heading: 2, composure: 2, positioning: 2 },
  CF: { finishing: 3, heading: 2, composure: 2, positioning: 2 },
  FW: { finishing: 2, pace: 1 },
};

function detailKey(detail: string): string {
  return detail.split("/")[0].trim().toUpperCase();
}

/** Atribut fisik yang menurun seiring umur di atas 30 tahun. */
const PHYSICAL_ATTRS: (keyof PlayerAttributes)[] = [
  "pace",
  "acceleration",
  "sprintSpeed",
  "stamina",
  "agility",
];

/** Atribut mental yang naik seiring pengalaman (maks. +4). */
const MENTAL_ATTRS: (keyof PlayerAttributes)[] = [
  "leadership",
  "decisions",
  "composure",
  "concentration",
  "anticipation",
];

/** Atribut kiper — hanya diisi untuk posisi GK. */
const GK_ATTRS: (keyof PlayerAttributes)[] = [
  "reflexes",
  "handling",
  "diving",
  "oneOnOne",
  "aerialAbility",
  "distribution",
  "communication",
];

/** Semua atribut non-kiper (29 atribut). */
export const CORE_ATTRIBUTE_KEYS: (keyof PlayerAttributes)[] = [
  "passing",
  "shortPassing",
  "longPassing",
  "vision",
  "ballControl",
  "dribbling",
  "finishing",
  "firstTouch",
  "crossing",
  "heading",
  "tackling",
  "marking",
  "positioning",
  "shooting",
  "setPieces",
  "pace",
  "acceleration",
  "sprintSpeed",
  "stamina",
  "strength",
  "agility",
  "balance",
  "jumping",
  "naturalFitness",
  "leadership",
  "decisions",
  "concentration",
  "composure",
  "anticipation",
  "workRate",
  "teamwork",
  "determination",
  "aggression",
  "professionalism",
];

export interface EstimateInput {
  id: string;
  position: PositionCode;
  detail: string;
  leagueId: string | null;
  age: number | null;
}

export interface EstimatedPlayer {
  overall: number;
  potential: number;
  attributes: PlayerAttributes;
  /** Estimasi game (EUR). */
  marketValue: number;
  /** Estimasi game (EUR/tahun). */
  salary: number;
}

/**
 * Hitung overall, potential, seluruh atribut, market value, dan gaji
 * sebagai ESTIMASI GAME. Deterministik: memanggil dua kali dengan input
 * yang sama menghasilkan hasil yang identik.
 */
export function estimateAttributes(input: EstimateInput): EstimatedPlayer {
  const { id, position, detail, leagueId, age } = input;
  const leagueStrength = leagueId ? LEAGUE_STRENGTH[leagueId] ?? 0 : 0;
  const valueMultiplier =
    leagueId ? LEAGUE_VALUE_MULTIPLIER[leagueId] ?? 0.7 : 0.7;

  const overall = clamp(
    54 + hash01(id, "overall") * 18 + leagueStrength + ageOverallAdjustment(age),
    MIN_OVERALL,
    MAX_OVERALL,
  );
  const potential = clamp(
    overall + potentialBonus(age, id),
    overall,
    MAX_POTENTIAL,
  );

  const posOffsets = POSITION_OFFSETS[position];
  const detOffsets = DETAIL_OFFSETS[detailKey(detail)] ?? {};

  const physicalDecline =
    age !== null ? Math.max(0, age - 30) * 1.2 : 0;
  const physicalYouthBoost = age !== null && age <= 22 ? 2 : 0;
  const mentalExperience =
    age !== null ? Math.min(Math.max(age - 22, 0), 8) * 0.5 : 0;

  const attributes = {} as PlayerAttributes;
  for (const key of CORE_ATTRIBUTE_KEYS) {
    let value =
      overall +
      (posOffsets[key] ?? 0) +
      (detOffsets[key] ?? 0) +
      jitter(id, `attr:${key}`);
    if (PHYSICAL_ATTRS.includes(key)) {
      value += physicalYouthBoost - physicalDecline;
    }
    if (MENTAL_ATTRS.includes(key)) {
      value += mentalExperience;
    }
    attributes[key] = clamp(value, 30, 99);
  }

  if (position === "GK") {
    for (const key of GK_ATTRS) {
      attributes[key] = clamp(
        overall +
          (posOffsets[key] ?? 0) +
          (detOffsets[key] ?? 0) +
          jitter(id, `attr:${key}`),
        30,
        99,
      );
    }
  }

  // Market value (EUR) — estimasi game, lihat rumus di header file.
  const ageFactor =
    age === null
      ? 0.85
      : age < 21
        ? 1.15
        : age <= 27
          ? 1.0
          : age <= 30
            ? 0.9
            : age <= 33
              ? 0.7
              : 0.5;
  const rawValue =
    Math.pow(Math.max(overall - 42, 1), 2.6) *
    1400 *
    valueMultiplier *
    ageFactor *
    (1 + Math.max(0, potential - overall) * 0.03);
  const marketValue = Math.min(
    150_000_000,
    Math.round(rawValue / 10_000) * 10_000,
  );

  // Gaji tahunan (EUR) — estimasi game, 5–9% dari market value.
  // Selalu di bawah market value (pemain bernilai sangat kecil mendapat
  // gaji minimal €1.000, bukan lantai €20.000 yang bisa melampaui nilainya).
  const salary = Math.min(
    25_000_000,
    Math.max(
      1_000,
      Math.round((marketValue * (0.05 + hash01(id, "salary") * 0.04)) / 1000) *
        1000,
    ),
  );

  return { overall, potential, attributes, marketValue, salary };
}
