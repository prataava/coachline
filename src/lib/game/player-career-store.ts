// COACHLINE Phase 3 — Player Career game store (Gelombang 2, PLAYER-CAREER).
// Key BARU "coachline:game:player-career:*" — JANGAN menimpa key lama
// ("coachline:career", "coachline:game:career:*", "coachline:match:*").
// Semua fungsi aksi murni (mengembalikan state baru; pemanggil menyimpan),
// aman dipanggil di server (guard typeof window pada storage).
//
// Aturan jujur:
// - Data klub/liga berasal dari database riset 2026/27 (250 klub / 13 liga).
// - Atribut pemain ini adalah ESTIMASI GAME (bukan data resmi) — UI wajib
//   melabelinya demikian. Nama/posisi/klub adalah fakta input pengguna
//   atau data nyata dari database; bukan karangan tentang pemain dunia nyata.
// - Perkembangan atribut SELALU punya sebab: latihan (fokus + intensitas +
//   umur), pertandingan (menit + rating), dan keputusan karier. Tidak ada
//   angka acak tanpa sebab — semua simulasi deterministik dari seed
//   (id karier + minggu + fokus) sehingga minggu yang sama selalu
//   menghasilkan hasil yang sama.
// - Timnas: TIDAK ada data timnas lengkap di database, jadi tidak ada
//   pemanggilan timnas yang disimulasikan sebagai fakta. Yang ada hanya
//   indikator "Dipantau timnas" (SIMULASI, dari overall + rating) dan
//   layar timnas menampilkan "Segera Hadir" secara jujur.

import type { PositionCode } from "@/lib/data/types";

export const PLAYER_CAREER_PREFIX = "coachline:game:player-career:";
export const PLAYER_CAREER_SLOTS_KEY =
  "coachline:game:player-career:slots";
export const PLAYER_CAREER_ACTIVE_KEY =
  "coachline:game:player-career:active";
export const MAX_PLAYER_CAREER_SLOTS = 3;

// ---------------------------------------------------------------------------
// Atribut (estimasi game, 1–99).
// ---------------------------------------------------------------------------

export const OUTFIELD_ATTRS = [
  "passing",
  "dribbling",
  "finishing",
  "tackling",
  "positioning",
  "pace",
  "stamina",
  "strength",
  "vision",
  "ballControl",
  "heading",
  "decisions",
  "composure",
  "workRate",
  "determination",
] as const;

export const GK_ATTRS = [
  "reflexes",
  "handling",
  "diving",
  "distribution",
  "positioning",
  "pace",
  "stamina",
  "composure",
  "decisions",
  "workRate",
  "determination",
  "ballControl",
] as const;

export type PlayerCareerAttrKey =
  | (typeof OUTFIELD_ATTRS)[number]
  | (typeof GK_ATTRS)[number];

export type PlayerCareerAttributes = Partial<
  Record<PlayerCareerAttrKey, number>
>;

export const ATTRIBUTE_LABELS: Record<PlayerCareerAttrKey, string> = {
  passing: "Passing",
  dribbling: "Dribbling",
  finishing: "Finishing",
  tackling: "Tackling",
  positioning: "Positioning",
  pace: "Kecepatan",
  stamina: "Stamina",
  strength: "Kekuatan",
  vision: "Visi",
  ballControl: "Kontrol Bola",
  heading: "Sundulan",
  decisions: "Keputusan",
  composure: "Ketenangan",
  workRate: "Etos Kerja",
  determination: "Determinasi",
  reflexes: "Refleks",
  handling: "Menangkap Bola",
  diving: "Menyelam",
  distribution: "Distribusi",
};

export function relevantAttrs(position: PositionCode): PlayerCareerAttrKey[] {
  return position === "GK" ? [...GK_ATTRS] : [...OUTFIELD_ATTRS];
}

export function computeOverall(
  position: PositionCode,
  attrs: PlayerCareerAttributes,
): number {
  const keys = relevantAttrs(position);
  const values = keys.map((k) => attrs[k] ?? 0);
  if (values.length === 0) return 0;
  return Math.round(
    values.reduce((a, b) => a + b, 0) / values.length,
  );
}

// ---------------------------------------------------------------------------
// RNG deterministik (mulberry32 + FNV-1a) — minggu yang sama = hasil sama.
// ---------------------------------------------------------------------------

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampNum(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatGameDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

// ---------------------------------------------------------------------------
// Pilihan creator.
// ---------------------------------------------------------------------------

export const POSITION_DETAILS: Record<PositionCode, string[]> = {
  GK: ["GK"],
  DF: ["CB", "LB", "RB", "WB"],
  MF: ["CDM", "CM", "CAM", "LM", "RM"],
  FW: ["LW", "RW", "ST", "CF"],
};

export const POSITION_LABELS: Record<PositionCode, string> = {
  GK: "Kiper",
  DF: "Bek",
  MF: "Gelandang",
  FW: "Penyerang",
};

export type AcademyId = "club" | "independent" | "amateur";

export const ACADEMY_META: Record<
  AcademyId,
  { label: string; desc: string; quality: number; potentialBonus: number }
> = {
  club: {
    label: "Akademi Klub Pilihan",
    desc: "Dibina akademi klub yang kamu pilih — fasilitas latihan klub memengaruhi perkembanganmu.",
    quality: 3,
    potentialBonus: 2,
  },
  independent: {
    label: "Akademi Independen",
    desc: "Akademi swasta dengan pelatih bersertifikat — perkembangan standar.",
    quality: 2,
    potentialBonus: 1,
  },
  amateur: {
    label: "Sepak Bola Amatir",
    desc: "Bermain di lapangan kampung dan kompetisi amatir — jalan lebih sulit, determinasi lebih tinggi.",
    quality: 1,
    potentialBonus: 0,
  },
};

export const COUNTRIES = [
  "Indonesia",
  "Inggris",
  "Spanyol",
  "Jerman",
  "Italia",
  "Prancis",
  "Belanda",
  "Portugal",
  "Brasil",
  "Argentina",
  "Jepang",
  "Korea Selatan",
  "Arab Saudi",
  "Amerika Serikat",
  "Turki",
  "Kroasia",
] as const;

export type PreferredFoot = "Kanan" | "Kiri" | "Dua Kaki";

export type SquadStatus = "Starter" | "Rotasi" | "Cadangan" | "Akademi";

export interface TrainingFocus {
  id: string;
  label: string;
  desc: string;
  attrs: PlayerCareerAttrKey[];
  positions: PositionCode[];
}

/** Fokus latihan → atribut yang dilatih. Satu fokus melatih 3–4 atribut. */
export const TRAINING_FOCUSES: TrainingFocus[] = [
  {
    id: "finishing",
    label: "Finishing",
    desc: "Penyelesaian akhir, ketenangan di depan gawang, dan penempatan posisi.",
    attrs: ["finishing", "composure", "positioning"],
    positions: ["MF", "FW"],
  },
  {
    id: "passing",
    label: "Passing & Visi",
    desc: "Akurasi umpan, visi permainan, dan kontrol bola pertama.",
    attrs: ["passing", "vision", "ballControl"],
    positions: ["DF", "MF", "FW"],
  },
  {
    id: "dribbling",
    label: "Dribbling",
    desc: "Membawa bola melewati lawan, kontrol ketat, dan kecepatan dengan bola.",
    attrs: ["dribbling", "ballControl", "pace"],
    positions: ["MF", "FW"],
  },
  {
    id: "defending",
    label: "Bertahan",
    desc: "Tackling, duel udara, dan penempatan posisi bertahan.",
    attrs: ["tackling", "positioning", "heading", "strength"],
    positions: ["DF", "MF"],
  },
  {
    id: "physical",
    label: "Fisik",
    desc: "Kecepatan, stamina, dan kekuatan — fondasi semua posisi.",
    attrs: ["pace", "stamina", "strength"],
    positions: ["GK", "DF", "MF", "FW"],
  },
  {
    id: "mental",
    label: "Mental",
    desc: "Pengambilan keputusan, ketenangan, etos kerja, dan determinasi.",
    attrs: ["decisions", "composure", "workRate", "determination"],
    positions: ["GK", "DF", "MF", "FW"],
  },
  {
    id: "goalkeeping",
    label: "Kiper",
    desc: "Refleks, menangkap bola, penyelamatan, dan distribusi.",
    attrs: ["reflexes", "handling", "diving", "distribution"],
    positions: ["GK"],
  },
];

export function focusesFor(position: PositionCode): TrainingFocus[] {
  return TRAINING_FOCUSES.filter((f) => f.positions.includes(position));
}

// ---------------------------------------------------------------------------
// Tipe karier.
// ---------------------------------------------------------------------------

export interface PlayerContract {
  /** EUR/tahun (estimasi game). */
  salaryPerYear: number;
  durationYears: number;
  yearsLeft: number;
  /** EUR (estimasi game). */
  releaseClause: number;
  expired: boolean;
}

export interface CareerHistoryEntry {
  season: string;
  clubName: string;
  appearances: number;
  goals: number;
  assists: number;
  avgRating: number | null;
  note?: string;
}

export interface CareerAward {
  season: string;
  title: string;
  date: string;
}

export interface SeasonStats {
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  /** Semua rating pertandingan musim ini. */
  ratings: number[];
}

export interface PlayerCareer {
  id: string;
  slot: number;
  createdAt: string;
  updatedAt: string;
  // Identitas
  name: string;
  age: number;
  heightCm: number;
  weightKg: number;
  nationality: string;
  preferredFoot: PreferredFoot;
  position: PositionCode;
  detail: string;
  academy: AcademyId;
  // Penampilan 3D (dipakai ulang CoachAvatar — prosedural realistis)
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  build: "Kurus" | "Rata-rata" | "Atletis" | "Besar";
  // Klub & kontrak
  clubId: string | null;
  clubName: string | null;
  leagueId: string | null;
  leagueName: string | null;
  clubReputation: number;
  shirtNumber: number | null;
  agentName: string;
  contract: PlayerContract;
  // Atribut (estimasi game)
  attributes: PlayerCareerAttributes;
  overall: number;
  potential: number;
  // Progres
  week: number; // 1–52 dalam satu musim
  season: string; // "2026/27"
  currentDate: string; // ISO YYYY-MM-DD
  fitness: number; // 0–100
  morale: number; // 0–100
  sharpness: number; // 0–100
  fatigue: number; // 0–100
  coachRelationship: number; // 0–100
  squadStatus: SquadStatus;
  injuryWeeksLeft: number;
  injuryDescription: string | null;
  seasonStats: SeasonStats;
  careerStats: { appearances: number; minutes: number; goals: number; assists: number };
  /** 5 rating terakhir (form). */
  form: number[];
  /** Dipantau timnas (SIMULASI dari overall + rating) — bukan pemanggilan resmi. */
  nationalWatch: boolean;
  transferRequested: boolean;
  awards: CareerAward[];
  history: CareerHistoryEntry[];
  log: { date: string; text: string }[];
}

export interface PlayerCareerDraft {
  name?: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  nationality?: string;
  preferredFoot?: PreferredFoot;
  position?: PositionCode;
  detail?: string;
  academy?: AcademyId;
  skinTone?: string;
  hairStyle?: string;
  hairColor?: string;
  build?: "Kurus" | "Rata-rata" | "Atletis" | "Besar";
  leagueId?: string;
  clubId?: string;
  clubName?: string;
  leagueName?: string;
  agentName?: string;
  contractYears?: number;
  shirtNumber?: number | null;
}

export interface ValidationError {
  step: number;
  message: string;
}

export function defaultDraft(): PlayerCareerDraft {
  return {
    name: "",
    age: 17,
    heightCm: 180,
    weightKg: 72,
    nationality: "Indonesia",
    preferredFoot: "Kanan",
    position: "FW",
    detail: "ST",
    academy: "club",
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    build: "Atletis",
    leagueId: undefined,
    clubId: undefined,
    clubName: undefined,
    leagueName: undefined,
    agentName: "",
    contractYears: 3,
    shirtNumber: null,
  };
}

export function validateDraft(draft: PlayerCareerDraft): ValidationError[] {
  const errors: ValidationError[] = [];
  const name = draft.name?.trim() ?? "";
  if (name.length < 3) {
    errors.push({ step: 0, message: "Nama pemain minimal 3 huruf." });
  }
  const age = draft.age ?? 0;
  if (!Number.isInteger(age) || age < 16 || age > 35) {
    errors.push({ step: 0, message: "Umur pemain harus 16–35 tahun." });
  }
  const height = draft.heightCm ?? 0;
  if (height < 150 || height > 210) {
    errors.push({ step: 0, message: "Tinggi badan harus 150–210 cm." });
  }
  const weight = draft.weightKg ?? 0;
  if (weight < 45 || weight > 110) {
    errors.push({ step: 0, message: "Berat badan harus 45–110 kg." });
  }
  if (!draft.position) {
    errors.push({ step: 1, message: "Pilih posisi bermain." });
  } else if (
    draft.detail &&
    !POSITION_DETAILS[draft.position].includes(draft.detail)
  ) {
    errors.push({ step: 1, message: "Detail posisi tidak cocok dengan posisi." });
  }
  if (!draft.academy) {
    errors.push({ step: 1, message: "Pilih akademi awal." });
  }
  if (!draft.clubId) {
    errors.push({ step: 3, message: "Pilih klub dari database (250 klub, 13 liga)." });
  }
  const years = draft.contractYears ?? 0;
  if (!Number.isInteger(years) || years < 1 || years > 5) {
    errors.push({ step: 3, message: "Durasi kontrak awal harus 1–5 tahun." });
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Pembuatan karier: atribut awal deterministik dari nama + posisi + umur.
// ---------------------------------------------------------------------------

/** Offset profil per posisi: atribut kunci +6, sekunder +2, lemah −4. */
const PROFILE_OFFSETS: Record<PositionCode, Record<string, number>> = {
  GK: { reflexes: 6, handling: 6, diving: 6, positioning: 4, distribution: 4, decisions: 2, composure: 2, ballControl: -2, pace: -4 },
  DF: { tackling: 6, positioning: 6, heading: 4, strength: 4, passing: 2, stamina: 2, finishing: -4, dribbling: -2 },
  MF: { passing: 6, vision: 6, ballControl: 4, stamina: 4, decisions: 2, tackling: 2, finishing: 0, heading: -2 },
  FW: { finishing: 6, pace: 6, dribbling: 4, positioning: 4, ballControl: 2, composure: 2, tackling: -4, heading: 0 },
};

function ageBaseOverall(age: number): number {
  if (age <= 17) return 52;
  if (age <= 19) return 55;
  if (age <= 21) return 58;
  if (age <= 24) return 61;
  if (age <= 27) return 63;
  if (age <= 30) return 64;
  return 62;
}

function agePotentialBonus(age: number): number {
  if (age <= 18) return 14;
  if (age <= 21) return 10;
  if (age <= 24) return 6;
  if (age <= 27) return 3;
  return 0;
}

/** Faktor perkembangan dari latihan menurut umur (muda berkembang cepat). */
export function ageGainFactor(age: number): number {
  if (age <= 21) return 1;
  if (age <= 25) return 0.7;
  if (age <= 29) return 0.45;
  return 0.25;
}

/** Gaji awal (EUR/tahun, estimasi game) dari overall + reputasi klub. */
export function startingSalary(overall: number, clubReputation: number): number {
  return Math.round((overall - 48) * 4000 + clubReputation * 1500);
}

export function marketValue(overall: number, age: number): number {
  const base = Math.pow(Math.max(1, overall - 42), 2.6) * 1400;
  const ageFactor = age <= 21 ? 1.2 : age <= 25 ? 1 : age <= 29 ? 0.8 : 0.55;
  return Math.round((base * ageFactor) / 10000) * 10000;
}

export function initialSquadStatus(
  overall: number,
  age: number,
): SquadStatus {
  if (age <= 18 && overall < 60) return "Akademi";
  if (overall >= 70) return "Starter";
  if (overall >= 62) return "Rotasi";
  return "Cadangan";
}

export interface CreatePlayerCareerOptions {
  slot: number;
  clubReputation: number;
  clubFacilities?: number;
  startDate?: string;
}

export function createPlayerCareer(
  draft: PlayerCareerDraft,
  opts: CreatePlayerCareerOptions,
): PlayerCareer {
  const errors = validateDraft(draft);
  if (errors.length) {
    throw new Error(
      `Player Career tidak valid: ${errors.map((e) => e.message).join(" ")}`,
    );
  }
  if (opts.slot < 1 || opts.slot > MAX_PLAYER_CAREER_SLOTS) {
    throw new Error(`Slot harus 1–${MAX_PLAYER_CAREER_SLOTS}.`);
  }
  const position = draft.position as PositionCode;
  const age = draft.age as number;
  const academy = draft.academy as AcademyId;
  const rnd = seededRandom(hashString(`create|${draft.name}|${position}`));

  const base = ageBaseOverall(age);
  const offsets = PROFILE_OFFSETS[position];
  const attrs: PlayerCareerAttributes = {};
  for (const key of relevantAttrs(position)) {
    const jitter = Math.round(rnd() * 8 - 4); // −4..+4, deterministik
    const offset = offsets[key] ?? 0;
    const academyBonus = key === "determination" && academy === "amateur" ? 4 : 0;
    attrs[key] = clampNum(base + offset + jitter + academyBonus, 30, 92);
  }
  const overall = computeOverall(position, attrs);
  const potential = Math.min(
    94,
    overall +
      agePotentialBonus(age) +
      ACADEMY_META[academy].potentialBonus,
  );
  const salary = startingSalary(overall, opts.clubReputation);
  const years = draft.contractYears as number;
  const startDate = opts.startDate ?? "2026-07-01";

  const career: PlayerCareer = {
    id: `pc-${Date.now().toString(36)}-${opts.slot}`,
    slot: opts.slot,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    name: (draft.name as string).trim(),
    age,
    heightCm: draft.heightCm as number,
    weightKg: draft.weightKg as number,
    nationality: draft.nationality ?? "Indonesia",
    preferredFoot: draft.preferredFoot ?? "Kanan",
    position,
    detail: draft.detail ?? POSITION_DETAILS[position][0],
    academy,
    skinTone: draft.skinTone ?? "#c98f5f",
    hairStyle: draft.hairStyle ?? "Pendek",
    hairColor: draft.hairColor ?? "#171412",
    build: draft.build ?? "Atletis",
    clubId: draft.clubId ?? null,
    clubName: draft.clubName ?? null,
    leagueId: draft.leagueId ?? null,
    leagueName: draft.leagueName ?? null,
    clubReputation: opts.clubReputation,
    shirtNumber: draft.shirtNumber ?? null,
    agentName: (draft.agentName ?? "").trim() || "Tanpa Agen",
    contract: {
      salaryPerYear: salary,
      durationYears: years,
      yearsLeft: years,
      releaseClause: Math.round(marketValue(overall, age) * 1.5),
      expired: false,
    },
    attributes: attrs,
    overall,
    potential,
    week: 1,
    season: "2026/27",
    currentDate: startDate,
    fitness: 92,
    morale: 70,
    sharpness: 60,
    fatigue: 10,
    coachRelationship: 60,
    squadStatus: initialSquadStatus(overall, age),
    injuryWeeksLeft: 0,
    injuryDescription: null,
    seasonStats: { appearances: 0, minutes: 0, goals: 0, assists: 0, ratings: [] },
    careerStats: { appearances: 0, minutes: 0, goals: 0, assists: 0 },
    form: [],
    nationalWatch: false,
    transferRequested: false,
    awards: [],
    history: [],
    log: [
      {
        date: startDate,
        text: `${(draft.name as string).trim()} menandatangani kontrak ${years} tahun dengan ${draft.clubName ?? "klub"} (gaji €${salary.toLocaleString("id-ID")}/tahun, estimasi game).`,
      },
    ],
  };
  return career;
}

// ---------------------------------------------------------------------------
// localStorage (key BARU).
// ---------------------------------------------------------------------------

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

function remove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // abaikan
  }
}

export interface PlayerCareerSlotSummary {
  slot: number;
  label: string;
  updatedAt: string;
  playerName: string;
  clubName: string | null;
  overall: number;
}

export function savePlayerCareer(career: PlayerCareer): void {
  const saved: PlayerCareer = {
    ...career,
    updatedAt: new Date().toISOString(),
  };
  write(`${PLAYER_CAREER_PREFIX}${career.slot}`, JSON.stringify(saved));
  const summaries = listPlayerCareerSlots().filter(
    (s) => s.slot !== career.slot,
  );
  summaries.push({
    slot: career.slot,
    label: `${career.name} — ${career.clubName ?? "Tanpa Klub"} (OVR ${career.overall}, ${career.season})`,
    updatedAt: saved.updatedAt,
    playerName: career.name,
    clubName: career.clubName,
    overall: career.overall,
  });
  summaries.sort((a, b) => a.slot - b.slot);
  write(PLAYER_CAREER_SLOTS_KEY, JSON.stringify(summaries));
  write(PLAYER_CAREER_ACTIVE_KEY, String(career.slot));
}

export function loadPlayerCareer(slot: number): PlayerCareer | null {
  const raw = read(`${PLAYER_CAREER_PREFIX}${slot}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlayerCareer;
  } catch {
    return null;
  }
}

export function loadActivePlayerCareer(): PlayerCareer | null {
  const raw = read(PLAYER_CAREER_ACTIVE_KEY);
  const slot = raw ? Number(raw) : NaN;
  if (!Number.isInteger(slot)) return null;
  return loadPlayerCareer(slot);
}

export function setActivePlayerCareer(slot: number): void {
  write(PLAYER_CAREER_ACTIVE_KEY, String(slot));
}

export function listPlayerCareerSlots(): PlayerCareerSlotSummary[] {
  const raw = read(PLAYER_CAREER_SLOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as PlayerCareerSlotSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deletePlayerCareer(slot: number): void {
  remove(`${PLAYER_CAREER_PREFIX}${slot}`);
  write(
    PLAYER_CAREER_SLOTS_KEY,
    JSON.stringify(listPlayerCareerSlots().filter((s) => s.slot !== slot)),
  );
  const active = read(PLAYER_CAREER_ACTIVE_KEY);
  if (active === String(slot)) remove(PLAYER_CAREER_ACTIVE_KEY);
}

// ---------------------------------------------------------------------------
// Laga yang dimainkan (Direct Play): klaim tertunda.
// ---------------------------------------------------------------------------

export const PLAYER_CAREER_PENDING_MATCH_KEY =
  "coachline:game:player-career:pending-match";

/** Laga Direct Play yang dibuat dari Player Career, menunggu hasil. */
export interface PendingPlayedMatch {
  matchId: string;
  careerId: string;
  week: number;
  season: string;
  opponentName: string;
  opponentStrength: number;
  opponentClubId: string;
  isHome: boolean;
  durationMinutes: number;
  focusId: string;
  intensity: 1 | 2 | 3;
  createdAt: string;
}

export function savePendingPlayedMatch(
  pending: PendingPlayedMatch,
): void {
  write(PLAYER_CAREER_PENDING_MATCH_KEY, JSON.stringify(pending));
}

export function loadPendingPlayedMatch(): PendingPlayedMatch | null {
  const raw = read(PLAYER_CAREER_PENDING_MATCH_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingPlayedMatch;
    return parsed && typeof parsed.matchId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPendingPlayedMatch(): void {
  remove(PLAYER_CAREER_PENDING_MATCH_KEY);
}

// ---------------------------------------------------------------------------
// Latihan: fokus + intensitas → kenaikan atribut terukur.
// ---------------------------------------------------------------------------

export interface TrainingResult {
  career: PlayerCareer;
  /** Kenaikan per atribut (angka sebelum → sesudah tersedia lewat gains). */
  gains: Partial<Record<PlayerCareerAttrKey, number>>;
  focusLabel: string;
  intensity: number;
}

/**
 * Terapkan satu sesi latihan. Kenaikan = intensitas × faktor umur ×
 * fokus; dibatasi potential (bila overall sudah mencapai potential,
 * kenaikan hanya 20%). Kelelahan naik bersama intensitas — latihan
 * berat tanpa istirahat menaikkan risiko cedera di advanceWeek.
 */
export function applyTraining(
  career: PlayerCareer,
  focusId: string,
  intensity: 1 | 2 | 3,
): TrainingResult {
  const focus = TRAINING_FOCUSES.find((f) => f.id === focusId);
  if (!focus) return { career, gains: {}, focusLabel: "-", intensity };
  const rnd = seededRandom(
    hashString(`${career.id}|train|${career.week}|${focusId}|${intensity}`),
  );
  const nearPotential = career.overall >= career.potential;
  const capFactor = nearPotential ? 0.2 : 1;
  const gains: Partial<Record<PlayerCareerAttrKey, number>> = {};
  const attrs: PlayerCareerAttributes = { ...career.attributes };
  for (const key of focus.attrs) {
    const before = attrs[key] ?? 50;
    const gain = round1(
      intensity * 0.55 * ageGainFactor(career.age) * capFactor +
        (rnd() * 0.4 - 0.1),
    );
    const after = clampNum(round1(before + Math.max(0.1, gain)), 30, 99);
    attrs[key] = after;
    gains[key] = round1(after - before);
  }
  const next: PlayerCareer = {
    ...career,
    attributes: attrs,
    overall: computeOverall(career.position, attrs),
    fatigue: clampNum(career.fatigue + intensity * 7, 0, 100),
    fitness: clampNum(career.fitness - intensity * 2 + 4, 20, 100),
    sharpness: clampNum(career.sharpness + intensity * 2, 0, 100),
    coachRelationship: clampNum(
      career.coachRelationship + (intensity >= 2 ? 1 : 0),
      0,
      100,
    ),
    log: [
      ...career.log,
      {
        date: career.currentDate,
        text: `Latihan ${focus.label} (intensitas ${intensity}/3): ${focus.attrs.map((k) => `${ATTRIBUTE_LABELS[k]} +${gains[k] ?? 0}`).join(", ")}.`,
      },
    ],
  };
  return { career: next, gains, focusLabel: focus.label, intensity };
}

// ---------------------------------------------------------------------------
// Kemajuan satu minggu: latihan + pertandingan simulasi deterministik.
// ---------------------------------------------------------------------------

export interface WeekReport {
  week: number;
  season: string;
  date: string;
  minutes: number;
  rating: number | null;
  goals: number;
  assists: number;
  trainingGains: Partial<Record<PlayerCareerAttrKey, number>>;
  attributeGains: Partial<Record<PlayerCareerAttrKey, number>>;
  injured: boolean;
  injuryWeeks: number;
  coachRelationshipDelta: number;
  moraleDelta: number;
  events: string[];
  seasonEnded: boolean;
  /** true bila laga minggu ini benar-benar DIMAINKAN (Direct Play engine live), bukan simulasi. */
  playedMatch: boolean;
  /** Skor laga yang dimainkan (tim pemain dulu bila isHome). */
  playedScore?: [number, number];
}

export interface AdvanceWeekInput {
  focusId: string;
  intensity: 1 | 2 | 3;
  opponentName?: string;
  /** Kekuatan lawan 0–100 (estimasi game); default 60. */
  opponentStrength?: number;
  /**
   * Hasil laga yang BENAR-BENAR DIMAINKAN via Direct Play (engine live).
   * Bila ada, rating/menit minggu ini dihitung dari skor NYATA ini,
   * bukan dari simulasi deterministik. Gol/assist individu TETAP 0 —
   * engine Phase 2 memainkan skuad database klub, pemain karier bukan
   * entitas engine, jadi tidak ada gol individu yang bisa dicatat jujur.
   */
  playedMatch?: {
    homeScore: number;
    awayScore: number;
    isHome: boolean;
    durationMinutes: number;
  };
}

function updateSquadStatus(career: PlayerCareer): SquadStatus {
  if (career.injuryWeeksLeft > 0) return career.squadStatus;
  const recent = career.form.slice(-3);
  const avg =
    recent.length > 0
      ? recent.reduce((a, b) => a + b, 0) / recent.length
      : 6.5;
  if (career.coachRelationship >= 70 && avg >= 7.0) return "Starter";
  if (career.coachRelationship >= 50 && avg >= 6.3) return "Rotasi";
  if (career.age <= 18 && career.overall < 60 && career.coachRelationship < 50)
    return "Akademi";
  return "Cadangan";
}

function seasonAwards(career: PlayerCareer): CareerAward[] {
  const awards: CareerAward[] = [];
  const s = career.seasonStats;
  const avg =
    s.ratings.length > 0
      ? s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length
      : 0;
  if (career.position === "FW" && s.goals >= 15) {
    awards.push({
      season: career.season,
      title: "Top Skor Klub",
      date: career.currentDate,
    });
  }
  if (avg >= 7.5 && s.appearances >= 20) {
    awards.push({
      season: career.season,
      title: "Pemain Terbaik Klub",
      date: career.currentDate,
    });
  }
  if (s.appearances >= 30 && avg >= 6.8) {
    awards.push({
      season: career.season,
      title: "Pemain Paling Konsisten",
      date: career.currentDate,
    });
  }
  return awards;
}

function nextSeason(season: string): string {
  const m = season.match(/(\d{4})\/(\d{2})/);
  if (!m) return season;
  const y = Number(m[1]) + 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}

export function advanceWeek(
  career: PlayerCareer,
  input: AdvanceWeekInput,
): { career: PlayerCareer; report: WeekReport } {
  const events: string[] = [];
  const date = addDays(career.currentDate, 7);
  let next: PlayerCareer = { ...career, currentDate: date };
  const coachBefore = career.coachRelationship;
  const moraleBefore = career.morale;

  // --- Cedera: minggu pemulihan, tanpa latihan berat & tanpa laga. ---
  if (career.injuryWeeksLeft > 0) {
    const weeksLeft = career.injuryWeeksLeft - 1;
    next = {
      ...next,
      injuryWeeksLeft: weeksLeft,
      injuryDescription:
        weeksLeft > 0 ? career.injuryDescription : null,
      fitness: clampNum(next.fitness + 8, 0, 100),
      fatigue: clampNum(next.fatigue - 15, 0, 100),
      morale: clampNum(next.morale - 1, 0, 100),
      week: next.week + 1,
      log: [
        ...next.log,
        {
          date,
          text:
            weeksLeft > 0
              ? `Pemulihan cedera — ${weeksLeft} minggu lagi.`
              : "Pulih dari cedera — kembali tersedia untuk seleksi.",
        },
      ],
    };
    if (weeksLeft === 0) events.push("Pulih dari cedera.");
    return {
      career: finishWeek(next),
      report: {
        week: career.week,
        season: career.season,
        date,
        minutes: 0,
        rating: null,
        goals: 0,
        assists: 0,
        trainingGains: {},
        attributeGains: {},
        injured: true,
        injuryWeeks: weeksLeft,
        coachRelationshipDelta: 0,
        moraleDelta: next.morale - moraleBefore,
        events,
        seasonEnded: false,
        playedMatch: false,
      },
    };
  }

  // --- 1. Latihan minggu ini (fokus + intensitas yang dipilih). ---
  const trained = applyTraining(next, input.focusId, input.intensity);
  next = trained.career;
  const trainingGains = trained.gains;

  // --- 2. Pertandingan: dimainkan (Direct Play, skor nyata) atau simulasi. ---
  const rnd = seededRandom(
    hashString(`${career.id}|match|${career.season}|${career.week}`),
  );
  const played = input.playedMatch;
  const statusMinutes: Record<SquadStatus, [number, number]> = {
    Starter: [70, 90],
    Rotasi: [25, 65],
    Cadangan: [0, 25],
    Akademi: [0, 10],
  };
  const [minMin, maxMin] = statusMinutes[next.squadStatus];
  let minutes = Math.round(minMin + rnd() * (maxMin - minMin));
  if (next.fitness < 60) minutes = Math.round(minutes * 0.6);
  if (next.contract.expired) minutes = 0; // kontrak habis → tidak dimainkan sampai jelas
  if (played && !next.contract.expired) {
    // Laga benar-benar dimainkan user: menit = durasi laga yang dimainkan.
    minutes = played.durationMinutes;
  }
  const wasPlayed = minutes > 0;

  let rating: number | null = null;
  let goals = 0;
  let assists = 0;
  const matchGains: Partial<Record<PlayerCareerAttrKey, number>> = {};
  let injured = false;
  let injuryWeeks = 0;

  if (wasPlayed) {
    const opponent = input.opponentStrength ?? 60;
    const formBoost =
      next.form.length > 0
        ? (next.form[next.form.length - 1] - 6.5) * 0.3
        : 0;
    if (played && !next.contract.expired) {
      // Laga DIMAINKAN (Direct Play): rating dari SKOR NYATA tim.
      // SENGAJA deterministik (tanpa jitter acak): skor yang sama +
      // pemain yang sama HARUS memberi rating yang sama — kalau tidak,
      // test "menang 3-0 → rating >= 6.5" flaky (terbukti: rating
      // 6.4–6.8 untuk overall 55, ~8,5% run di bawah 6.5 karena id
      // karier memakai Date.now() sebagai seed RNG). Laga simulasi di
      // bawah tetap memakai jitter.
      const goalDiff = played.isHome
        ? played.homeScore - played.awayScore
        : played.awayScore - played.homeScore;
      rating = round1(
        clampNum(
          6.2 +
            (next.overall - 65) / 18 +
            (next.coachRelationship - 60) / 120 +
            goalDiff * 0.3 +
            formBoost,
          4.5,
          9.8,
        ),
      );
      // Gol/assist individu SENGAJA 0: engine memainkan skuad database
      // klub — pemain karier bukan entitas engine, jadi tidak ada gol
      // individu yang bisa dicatat jujur. Yang tercatat: menit, rating
      // dari hasil tim, dan skor laga.
    } else {
      rating = round1(
        clampNum(
          6.2 +
            (next.overall - 65) / 18 +
            (next.coachRelationship - 60) / 120 +
            (60 - opponent) / 120 +
            formBoost +
            (rnd() - 0.5) * 1.0,
          4.5,
          9.8,
        ),
      );
      // Gol/assist dari rating + posisi (bukan acak tanpa sebab).
      const attackBias =
        next.position === "FW" ? 1 : next.position === "MF" ? 0.55 : 0.2;
      if (rating >= 7.0) {
        goals = Math.min(3, Math.floor(rnd() * 2.4 * attackBias) + (rnd() < 0.35 * attackBias ? 1 : 0));
        assists = Math.min(2, Math.floor(rnd() * 1.6 * attackBias));
      } else if (rating >= 6.5) {
        goals = rnd() < 0.25 * attackBias ? 1 : 0;
        assists = rnd() < 0.3 * attackBias ? 1 : 0;
      }
    }
    // Pengalaman bertanding: kenaikan kecil atribut bila tampil baik.
    if (rating >= 6.5) {
      const keys = relevantAttrs(next.position);
      const picked = [keys[Math.floor(rnd() * keys.length)], keys[Math.floor(rnd() * keys.length)]];
      const attrs = { ...next.attributes };
      for (const key of new Set(picked)) {
        const before = attrs[key] ?? 50;
        const gain = round1(0.2 * ageGainFactor(next.age) + rnd() * 0.1);
        attrs[key] = clampNum(round1(before + gain), 30, 99);
        matchGains[key] = round1((matchGains[key] ?? 0) + gain);
      }
      next = {
        ...next,
        attributes: attrs,
        overall: computeOverall(next.position, attrs),
      };
    }
    next = {
      ...next,
      seasonStats: {
        appearances: next.seasonStats.appearances + 1,
        minutes: next.seasonStats.minutes + minutes,
        goals: next.seasonStats.goals + goals,
        assists: next.seasonStats.assists + assists,
        ratings: [...next.seasonStats.ratings, rating],
      },
      careerStats: {
        appearances: next.careerStats.appearances + 1,
        minutes: next.careerStats.minutes + minutes,
        goals: next.careerStats.goals + goals,
        assists: next.careerStats.assists + assists,
      },
      form: [...next.form, rating].slice(-5),
      sharpness: clampNum(next.sharpness + 3, 0, 100),
      morale: clampNum(
        next.morale + (rating >= 7.5 ? 3 : rating >= 6.5 ? 1 : rating < 6 ? -3 : 0),
        0,
        100,
      ),
      coachRelationship: clampNum(
        next.coachRelationship + (rating >= 7 ? 2 : rating < 6 ? -3 : 0),
        0,
        100,
      ),
      fatigue: clampNum(next.fatigue + minutes / 4, 0, 100),
      fitness: clampNum(next.fitness - minutes * 0.08, 20, 100),
    };
    events.push(
      played && !next.contract.expired
        ? `Main ${minutes} menit (DIMAINKAN via Direct Play) vs ${input.opponentName ?? "lawan berikutnya"} — ${played.homeScore}-${played.awayScore} — rating ${rating} (dari hasil tim; gol/assist individu tidak tercatat — engine memainkan skuad database klub).`
        : `Main ${minutes} menit vs ${input.opponentName ?? "lawan berikutnya"} — rating ${rating}${goals ? `, ${goals} gol` : ""}${assists ? `, ${assists} assist` : ""}.`,
    );
  } else {
    next = {
      ...next,
      morale: clampNum(next.morale - 2, 0, 100),
      coachRelationship: clampNum(next.coachRelationship - 1, 0, 100),
      fatigue: clampNum(next.fatigue - 10, 0, 100),
      fitness: clampNum(next.fitness + 4, 0, 100),
    };
    events.push(
      next.contract.expired
        ? "Tidak dimainkan — kontrak sudah habis, selesaikan negosiasi dulu."
        : "Tidak masuk skuad pertandingan minggu ini.",
    );
  }

  // --- 3. Risiko cedera dari beban (kelelahan + intensitas). ---
  const injuryProb =
    0.03 + (next.fatigue / 100) * 0.15 + (input.intensity - 1) * 0.04;
  if (wasPlayed && rnd() < injuryProb) {
    injuryWeeks = 1 + Math.floor(rnd() * 3);
    injured = true;
    next = {
      ...next,
      injuryWeeksLeft: injuryWeeks,
      injuryDescription: "Cedera otot — dari beban latihan & pertandingan.",
      morale: clampNum(next.morale - 5, 0, 100),
      coachRelationship: clampNum(next.coachRelationship - 2, 0, 100),
    };
    events.push(`Cedera! Absen ${injuryWeeks} minggu (pemulihan).`);
  }

  // --- 4. Status skuad & pantauan timnas diperbarui dari performa. ---
  next = { ...next, squadStatus: updateSquadStatus(next) };
  const seasonAvg =
    next.seasonStats.ratings.length > 0
      ? next.seasonStats.ratings.reduce((a, b) => a + b, 0) /
        next.seasonStats.ratings.length
      : 0;
  next = {
    ...next,
    nationalWatch: next.overall >= 70 && seasonAvg >= 6.8,
  };
  if (next.nationalWatch && !career.nationalWatch) {
    events.push("Pemandu timnas mulai memantau penampilanmu (SIMULASI).");
  }

  next = {
    ...next,
    week: next.week + 1,
    log: [
      ...next.log,
      {
        date,
        text: `Minggu ${career.week} musim ${career.season}: ${events.join(" ")}`,
      },
    ],
  };

  return {
    career: finishWeek(next),
    report: {
      week: career.week,
      season: career.season,
      date,
      minutes,
      rating,
      goals,
      assists,
      trainingGains,
      attributeGains: matchGains,
      injured,
      injuryWeeks,
      coachRelationshipDelta: next.coachRelationship - coachBefore,
      moraleDelta: next.morale - moraleBefore,
      events,
      seasonEnded: career.week === 52,
      playedMatch: Boolean(played && !career.contract.expired && minutes > 0),
      playedScore: played
        ? [played.homeScore, played.awayScore]
        : undefined,
    },
  };
}

/**
 * Penutup minggu: bila minggu melewati 52 → musim berakhir: riwayat +
 * penghargaan + reset statistik musim + kontrak berkurang 1 tahun.
 */
function finishWeek(career: PlayerCareer): PlayerCareer {
  if (career.week <= 52) return career;
  const s = career.seasonStats;
  const avg =
    s.ratings.length > 0
      ? round1(s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length)
      : null;
  const awards = seasonAwards(career);
  const yearsLeft = Math.max(0, career.contract.yearsLeft - 1);
  const expired = yearsLeft === 0;
  const next: PlayerCareer = {
    ...career,
    week: 1,
    season: nextSeason(career.season),
    age: career.age + 1,
    history: [
      ...career.history,
      {
        season: career.season,
        clubName: career.clubName ?? "Tanpa Klub",
        appearances: s.appearances,
        goals: s.goals,
        assists: s.assists,
        avgRating: avg,
      },
    ],
    awards: [...career.awards, ...awards],
    seasonStats: { appearances: 0, minutes: 0, goals: 0, assists: 0, ratings: [] },
    form: [],
    contract: { ...career.contract, yearsLeft, expired },
    log: [
      ...career.log,
      {
        date: career.currentDate,
        text:
          `Musim ${career.season} berakhir: ${s.appearances} laga, ${s.goals} gol, ${s.assists} assist` +
          (awards.length ? ` — penghargaan: ${awards.map((a) => a.title).join(", ")}.` : ".") +
          (expired ? " Kontrak HABIS — negosiasi perpanjangan di layar Transfer." : ""),
      },
    ],
  };
  return next;
}

// ---------------------------------------------------------------------------
// Transfer & kontrak.
// ---------------------------------------------------------------------------

export interface TransferOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  reputation: number;
  /** EUR/tahun (estimasi game). */
  salaryPerYear: number;
  durationYears: number;
  /** EUR (estimasi game). */
  transferFee: number;
}

export interface ClubOption {
  id: string;
  name: string;
  leagueName: string;
  reputation: number;
}

/**
 * Tawaran transfer deterministik (seed = id + minggu): 1–3 klub dengan
 * reputasi di sekitar klub saat ini; klub yang jauh lebih besar hanya
 * menawar bila overall pemain sudah tinggi.
 */
export function generateTransferOffers(
  career: PlayerCareer,
  clubs: ClubOption[],
): TransferOffer[] {
  const rnd = seededRandom(
    hashString(`${career.id}|offers|${career.season}|${career.week}`),
  );
  const currentRep = career.clubReputation;
  const candidates = clubs
    .filter((c) => c.id !== career.clubId)
    .filter((c) => {
      const diff = c.reputation - currentRep;
      if (diff > 20) return career.overall >= 75;
      if (diff < -25) return false;
      return true;
    })
    .sort((a, b) => {
      const da = Math.abs(a.reputation - currentRep);
      const db = Math.abs(b.reputation - currentRep);
      return da - db || a.name.localeCompare(b.name);
    });
  const count = 1 + Math.floor(rnd() * Math.min(3, candidates.length + 1));
  const picked = candidates.slice(0, Math.min(count, 3));
  return picked.map((c, i) => {
    const salary = Math.round(
      career.contract.salaryPerYear *
        (1 + (c.reputation - currentRep) / 120) *
        (1 + rnd() * 0.1),
    );
    return {
      id: `offer-${career.season}-${career.week}-${i}`,
      clubId: c.id,
      clubName: c.name,
      leagueName: c.leagueName,
      reputation: c.reputation,
      salaryPerYear: salary,
      durationYears: 2 + Math.floor(rnd() * 3),
      transferFee: Math.round(marketValue(career.overall, career.age) * (0.8 + rnd() * 0.5)),
    };
  });
}

/** Minta transfer: hubungan pelatih turun — keputusan yang punya konsekuensi. */
export function requestTransfer(career: PlayerCareer): PlayerCareer {
  if (career.transferRequested) return career;
  return {
    ...career,
    transferRequested: true,
    coachRelationship: clampNum(career.coachRelationship - 5, 0, 100),
    morale: clampNum(career.morale - 2, 0, 100),
    log: [
      ...career.log,
      {
        date: career.currentDate,
        text: "Kamu meminta transfer. Pelatih kecewa — hubungan dengannya memburuk.",
      },
    ],
  };
}

/** Jawab tawaran transfer. Terima → pindah klub + kontrak baru. */
export function respondToOffer(
  career: PlayerCareer,
  offer: TransferOffer,
  accept: boolean,
): PlayerCareer {
  if (!accept) {
    return {
      ...career,
      log: [
        ...career.log,
        {
          date: career.currentDate,
          text: `Menolak tawaran ${offer.clubName} (€${offer.salaryPerYear.toLocaleString("id-ID")}/tahun).`,
        },
      ],
    };
  }
  return {
    ...career,
    clubId: offer.clubId,
    clubName: offer.clubName,
    leagueName: offer.leagueName,
    clubReputation: offer.reputation,
    contract: {
      salaryPerYear: offer.salaryPerYear,
      durationYears: offer.durationYears,
      yearsLeft: offer.durationYears,
      releaseClause: Math.round(
        marketValue(career.overall, career.age) * 1.5,
      ),
      expired: false,
    },
    coachRelationship: 55,
    squadStatus: "Rotasi",
    transferRequested: false,
    morale: clampNum(career.morale + 5, 0, 100),
    history: [
      ...career.history,
      {
        season: career.season,
        clubName: career.clubName ?? "Tanpa Klub",
        appearances: career.seasonStats.appearances,
        goals: career.seasonStats.goals,
        assists: career.seasonStats.assists,
        avgRating:
          career.seasonStats.ratings.length > 0
            ? round1(
                career.seasonStats.ratings.reduce((a, b) => a + b, 0) /
                  career.seasonStats.ratings.length,
              )
            : null,
        note: `Transfer ke ${offer.clubName}`,
      },
    ],
    log: [
      ...career.log,
      {
        date: career.currentDate,
        text: `RESMI: transfer ke ${offer.clubName} (${offer.leagueName}) — kontrak ${offer.durationYears} tahun, gaji €${offer.salaryPerYear.toLocaleString("id-ID")}/tahun (estimasi game).`,
      },
    ],
  };
}

/** Gaji maksimum yang bersedia dibayar klub saat ini (aturan deterministik). */
export function clubMaxSalary(career: PlayerCareer): number {
  return Math.round(
    20000 + career.overall * 1500 + career.clubReputation * 1800,
  );
}

export interface NegotiationResult {
  career: PlayerCareer;
  accepted: boolean;
  /** Tawaran balik klub bila permintaan ditolak. */
  counterSalary: number | null;
  message: string;
}

/**
 * Negosiasi kontrak: minta gaji + durasi. Diterima bila gaji ≤ batas klub
 * dan durasi 1–5 tahun; ditolak bila di atas batas — klub memberi tawaran
 * balik (counter) sebesar batasnya. Keputusan punya konsekuensi nyata.
 */
export function negotiateContract(
  career: PlayerCareer,
  request: { salaryPerYear: number; durationYears: number },
): NegotiationResult {
  const max = clubMaxSalary(career);
  if (request.durationYears < 1 || request.durationYears > 5) {
    return {
      career,
      accepted: false,
      counterSalary: null,
      message: "Durasi kontrak harus 1–5 tahun.",
    };
  }
  if (request.salaryPerYear <= max) {
    const next: PlayerCareer = {
      ...career,
      contract: {
        salaryPerYear: Math.round(request.salaryPerYear),
        durationYears: request.durationYears,
        yearsLeft: request.durationYears,
        releaseClause: Math.round(
          marketValue(career.overall, career.age) * 1.5,
        ),
        expired: false,
      },
      coachRelationship: clampNum(career.coachRelationship + 3, 0, 100),
      log: [
        ...career.log,
        {
          date: career.currentDate,
          text: `Kontrak baru disepakati: ${request.durationYears} tahun, gaji €${Math.round(request.salaryPerYear).toLocaleString("id-ID")}/tahun (estimasi game).`,
        },
      ],
    };
    return {
      career: next,
      accepted: true,
      counterSalary: null,
      message: "Klub menerima tuntutanmu. Kontrak baru ditandatangani.",
    };
  }
  return {
    career: {
      ...career,
      coachRelationship: clampNum(career.coachRelationship - 2, 0, 100),
      log: [
        ...career.log,
        {
          date: career.currentDate,
          text: `Negosiasi gagal: permintaan €${Math.round(request.salaryPerYear).toLocaleString("id-ID")}/tahun di atas batas klub (€${max.toLocaleString("id-ID")}).`,
        },
      ],
    },
    accepted: false,
    counterSalary: max,
    message: `Klub menolak — batas mereka €${max.toLocaleString("id-ID")}/tahun. Hubungan pelatih sedikit memburuk.`,
  };
}
