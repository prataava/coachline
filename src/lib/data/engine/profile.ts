// COACHLINE — Model profil pemain lengkap (§4 spec).
//
// PEMISAHAN KERAS FAKTA vs ESTIMASI GAME:
//  - `PlayerFactProfile` — FAKTA dunia nyata saja (identitas, karier,
//    riwayat, statistik yang bersumber). Setiap field fakta membawa
//    provenance sendiri; nilai null = tidak diketahui, BUKAN nol dan
//    BUKAN karangan.
//  - `GameAttributeSet` — ESTIMASI GAME saja (rating 1–99, potential,
//    current ability, market value, gaji). UI WAJIB merender label
//    `GAME_ATTRIBUTE_LABEL` ("GAME ATTRIBUTE / ESTIMATED RATING") di
//    samping nilai-nilai ini. Rating bukan data resmi.
//  - `FullPlayerProfile` menggabungkan keduanya TANPA mencampur tipenya:
//    `facts` dan `game` adalah properti terpisah dengan tipe terpisah.
//  - Foto pemain: hanya URL berlisensi (`photoLicense: "verified"`);
//    tanpa lisensi → `photoUrl: null` + placeholder (lihat identity).
//
// Jangan pernah memindahkan field estimasi ke `facts`, dan jangan
// pernah mengisi field fakta dengan nilai tebakan.

import type {
  LicenseStatus,
  RecordProvenance,
  VerificationStatus,
} from "./types";

/** Label yang WAJIB dirender UI di samping setiap atribut game. */
export const GAME_ATTRIBUTE_LABEL = "GAME ATTRIBUTE / ESTIMATED RATING";

/** Label untuk nilai fakta yang belum diketahui / belum terverifikasi. */
export const UNKNOWN_FACT_LABEL = "Tidak diketahui";

/** Kaki dominan — fakta bila bersumber, null bila tidak diketahui. */
export type DominantFoot = "Kiri" | "Kanan" | "Kedua kaki";

export type PlayerStatus = "Aktif" | "Pensiun";

/** Satu nilai fakta dengan provenance-nya sendiri. */
export interface SourcedFact<T> {
  value: T | null;
  provenance: RecordProvenance | null;
  /** null provenance + null value = Missing data. */
  status: VerificationStatus;
}

export function missingFact<T>(): SourcedFact<T> {
  return { value: null, provenance: null, status: "Missing data" };
}

// ---------------------------------------------------------------------------
// FAKTA — identitas, karier, historis (dunia nyata, bersumber).
// ---------------------------------------------------------------------------

export interface PlayerIdentityFacts {
  fullName: SourcedFact<string>;
  nickname: SourcedFact<string>;
  dateOfBirth: SourcedFact<string>;
  age: SourcedFact<number>;
  nationality: SourcedFact<string>;
  citizenship: SourcedFact<string>;
  heightCm: SourcedFact<number>;
  weightKg: SourcedFact<number>;
  dominantFoot: SourcedFact<DominantFoot>;
  primaryPosition: SourcedFact<string>;
  alternativePositions: SourcedFact<string[]>;
  currentClubId: SourcedFact<string>;
  shirtNumber: SourcedFact<number>;
  status: SourcedFact<PlayerStatus>;
}

export interface ClubStintFact {
  clubId: string | null;
  clubName: string | null;
  season: string;
  appearances: number | null;
  goals: number | null;
  assists: number | null;
  cleanSheets: number | null;
  status: VerificationStatus;
}

export interface TransferFact {
  season: string;
  fromClubId: string | null;
  toClubId: string | null;
  feeEur: number | null;
  /** null fee + status Estimated = nilai transfer tidak dipublikasikan. */
  status: VerificationStatus;
}

export interface NationalTeamFact {
  nationId: string | null;
  nationName: string | null;
  appearances: number | null;
  goals: number | null;
  status: VerificationStatus;
}

export interface TrophyFact {
  competition: string;
  season: string;
  clubOrNation: string | null;
  status: VerificationStatus;
}

export interface AwardFact {
  award: string;
  year: number;
  status: VerificationStatus;
}

export interface PlayerCareerFacts {
  clubHistory: ClubStintFact[];
  transfers: TransferFact[];
  nationalTeam: NationalTeamFact[];
  trophies: TrophyFact[];
  awards: AwardFact[];
  totalAppearances: number | null;
  totalGoals: number | null;
  totalAssists: number | null;
  totalCleanSheets: number | null;
}

export interface PlayerHistoricalFacts {
  peakSeason: SourcedFact<string>;
  era: SourcedFact<string>;
  bestClubId: SourcedFact<string>;
  greatestAchievement: SourcedFact<string>;
}

export interface PlayerFactProfile {
  identity: PlayerIdentityFacts;
  career: PlayerCareerFacts;
  historical: PlayerHistoricalFacts;
  /** URL foto resmi berlisensi; null = tanpa lisensi → placeholder. */
  photoUrl: string | null;
  photoLicense: LicenseStatus;
  photoSource: string | null;
}

// ---------------------------------------------------------------------------
// ESTIMASI GAME — atribut simulasi (bukan fakta, bukan data resmi).
// ---------------------------------------------------------------------------

export type AttributeGroup = "technical" | "physical" | "mental" | "goalkeeping";

export interface GameAttributeSet {
  /** Penanda keras: objek ini SELALU estimasi game. */
  readonly estimated: true;
  /** Label yang wajib dirender UI. */
  readonly label: typeof GAME_ATTRIBUTE_LABEL;
  technical: Record<string, number>;
  physical: Record<string, number>;
  mental: Record<string, number>;
  goalkeeping: Record<string, number>;
  /** 0–100 seberapa cocok pemain di tiap posisi (estimasi). */
  positionFamiliarity: Record<string, number>;
  /** 0–100 kecocokan tiap role taktik (estimasi). */
  roleSuitability: Record<string, string>;
  /** Rating kemampuan saat ini 1–99 (estimasi). */
  currentAbility: number;
  /** Rating potensi 1–99 (estimasi). */
  potentialAbility: number;
  /** Nilai pasar EUR (estimasi game). */
  marketValueEur: number;
  /** Gaji EUR/tahun (estimasi game). */
  salaryEurPerYear: number;
}

export function createGameAttributeSet(
  input: Omit<GameAttributeSet, "estimated" | "label">,
): GameAttributeSet {
  return { ...input, estimated: true, label: GAME_ATTRIBUTE_LABEL };
}

/** Guard runtime: pastikan sebuah objek adalah estimasi game, bukan fakta. */
export function isGameAttributeSet(value: unknown): value is GameAttributeSet {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { estimated?: unknown }).estimated === true &&
    (value as { label?: unknown }).label === GAME_ATTRIBUTE_LABEL
  );
}

// ---------------------------------------------------------------------------
// Profil lengkap: fakta + estimasi, tetap terpisah.
// ---------------------------------------------------------------------------

export interface FullPlayerProfile {
  /** Stable ID pemain (primary key — bukan nama). */
  stableId: string;
  /** FAKTA dunia nyata (bersumber / Missing data). */
  facts: PlayerFactProfile;
  /** ESTIMASI GAME (rating dkk. — wajib dilabeli di UI). */
  game: GameAttributeSet;
}

/** Profil fakta kosong (semua Missing data) untuk pemain baru. */
export function emptyFactProfile(): PlayerFactProfile {
  return {
    identity: {
      fullName: missingFact(),
      nickname: missingFact(),
      dateOfBirth: missingFact(),
      age: missingFact(),
      nationality: missingFact(),
      citizenship: missingFact(),
      heightCm: missingFact(),
      weightKg: missingFact(),
      dominantFoot: missingFact(),
      primaryPosition: missingFact(),
      alternativePositions: missingFact(),
      currentClubId: missingFact(),
      shirtNumber: missingFact(),
      status: missingFact(),
    },
    career: {
      clubHistory: [],
      transfers: [],
      nationalTeam: [],
      trophies: [],
      awards: [],
      totalAppearances: null,
      totalGoals: null,
      totalAssists: null,
      totalCleanSheets: null,
    },
    historical: {
      peakSeason: missingFact(),
      era: missingFact(),
      bestClubId: missingFact(),
      greatestAchievement: missingFact(),
    },
    photoUrl: null,
    photoLicense: "unknown",
    photoSource: null,
  };
}

/**
 * Hitung field fakta yang masih Missing data dalam satu profil —
 * dipakai admin dashboard + indikator kelengkapan profil.
 */
export function countMissingFacts(profile: FullPlayerProfile): number {
  let missing = 0;
  const identity = profile.facts.identity;
  for (const key of Object.keys(identity) as (keyof PlayerIdentityFacts)[]) {
    if (identity[key].status === "Missing data") missing += 1;
  }
  const historical = profile.facts.historical;
  for (const key of Object.keys(historical) as (keyof PlayerHistoricalFacts)[]) {
    if (historical[key].status === "Missing data") missing += 1;
  }
  if (profile.facts.photoUrl === null) missing += 1;
  return missing;
}
