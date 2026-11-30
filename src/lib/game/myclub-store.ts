// COACHLINE Phase 3 — My Club / Create Your Club store (game shell).
// Key BARU "coachline:game:myclub:*" — JANGAN menimpa key lama
// ("coachline:career", "coachline:saves", "coachline:game:career:*").
// Semua fungsi aman dipanggil di server (guard typeof window) dan murni
// kecuali yang eksplisit membaca/menulis localStorage.
//
// Aturan jujur:
// - Pemain "real" berasal dari database riset 2026/27 (7.977 pemain /
//   250 klub / 13 liga) — TIDAK dikarang. Pemain "generated" dibuat
//   generator seeded dari daftar nama generik + atribut acak, dan UI
//   WAJIB melabelinya GENERATED.
// - Logo klub dibuat dari editor bentuk/warna/inisial — 100% ORIGINAL,
//   bukan tiruan crest klub nyata mana pun.
// - Uang, gaji, dan nilai pasar adalah ESTIMASI GAME (EUR), bukan data
//   resmi. Hasil laga/fasilitas yang disimulasikan mesin game dilabeli
//   SIMULASI di UI.

import { hashString, seededRandom } from "./career-store";
import type { PositionCode } from "@/lib/data/types";

export const MYCLUB_PREFIX = "coachline:game:myclub:";
export const MYCLUB_SLOTS_KEY = "coachline:game:myclub:slots";
export const MYCLUB_ACTIVE_KEY = "coachline:game:myclub:active";
export const MAX_MYCLUB_SLOTS = 5;

export type DifficultyId = "mudah" | "normal" | "sulit" | "legendaris";

export type CrestShape = "shield" | "circle" | "diamond" | "hexagon";
export type CrestPattern = "solid" | "stripes" | "halves" | "chevron";

export interface ClubCrest {
  shape: CrestShape;
  pattern: CrestPattern;
  /** Warna utama (hex). */
  primary: string;
  /** Warna sekunder (hex). */
  secondary: string;
  /** Warna aksen/garis tepi (hex). */
  accent: string;
  /** 1–3 huruf, diturunkan dari nama klub bila kosong. */
  initials: string;
}

export interface KitColors {
  homePrimary: string;
  homeSecondary: string;
  awayPrimary: string;
  awaySecondary: string;
}

export type FacilityId =
  | "training"
  | "youth"
  | "medical"
  | "scouting"
  | "stadium";

export type Facilities = Record<FacilityId, number>;

export interface MyClubSquadPlayer {
  id: string;
  name: string;
  position: PositionCode;
  detail: string;
  number: number | null;
  nationality: string;
  age: number | null;
  /** Estimasi game. */
  overall: number;
  /** Estimasi game. */
  potential: number;
  /** Estimasi game (EUR). */
  marketValue: number;
  /** Estimasi game (EUR/tahun). */
  salary: number;
  /** "real" = dari database 2026/27; "generated" = dibuat generator. */
  source: "real" | "generated";
  /** ID pemain di database bila source = "real". */
  realPlayerId?: string;
}

export interface MyClubManager {
  name: string;
  age: number;
  nationality: string;
  license:
    | "Tanpa Lisensi"
    | "Lisensi C"
    | "Lisensi B"
    | "Lisensi A"
    | "Lisensi Pro";
}

export interface MyClubObjective {
  id: string;
  text: string;
  done: boolean;
}

export type MatchResult = "win" | "draw" | "loss";

export interface MyClub {
  id: string;
  slot: number;
  createdAt: string;
  updatedAt: string;
  name: string;
  shortName: string;
  crest: ClubCrest;
  kit: KitColors;
  stadiumName: string;
  capacity: number;
  facilities: Facilities;
  /** Kas klub (EUR, estimasi game). */
  balance: number;
  /** Anggaran transfer tersisa (EUR, estimasi game). */
  transferBudget: number;
  /** Anggaran gaji tahunan (EUR, estimasi game). */
  wageBudget: number;
  squad: MyClubSquadPlayer[];
  manager: MyClubManager;
  leagueId: string;
  leagueName: string;
  difficulty: DifficultyId;
  season: string;
  /** ISO date (YYYY-MM-DD) dalam game. */
  currentDate: string;
  morale: number;
  boardConfidence: number;
  supporterConfidence: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  objectives: MyClubObjective[];
  log: { date: string; text: string }[];
}

/** Draf wizard (langkah 1–10). Field opsional sampai diisi. */
export interface MyClubDraft {
  name?: string;
  shortName?: string;
  crest?: Partial<ClubCrest>;
  kit?: Partial<KitColors>;
  stadiumName?: string;
  capacity?: number;
  facilities?: Partial<Facilities>;
  startingBalance?: number;
  squad?: MyClubSquadPlayer[];
  manager?: Partial<MyClubManager>;
  leagueId?: string;
  leagueName?: string;
  difficulty?: DifficultyId;
}

export interface ValidationError {
  /** Indeks langkah wizard 0–9. */
  step: number;
  message: string;
}

// ---------------------------------------------------------------------------
// Meta: warna, fasilitas, kesulitan.
// ---------------------------------------------------------------------------

export const CREST_SHAPES: { id: CrestShape; label: string }[] = [
  { id: "shield", label: "Perisai" },
  { id: "circle", label: "Lingkaran" },
  { id: "diamond", label: "Berlian" },
  { id: "hexagon", label: "Segi Enam" },
];

export const CREST_PATTERNS: { id: CrestPattern; label: string }[] = [
  { id: "solid", label: "Polos" },
  { id: "stripes", label: "Garis Vertikal" },
  { id: "halves", label: "Dua Bagian" },
  { id: "chevron", label: "Chevron" },
];

/** Palet warna logo/kit — warna umum, bukan warna identitas klub nyata. */
export const CLUB_COLORS: { value: string; label: string }[] = [
  { value: "#15803d", label: "Hijau Stadion" },
  { value: "#1d4ed8", label: "Biru" },
  { value: "#b91c1c", label: "Merah" },
  { value: "#ca8a04", label: "Kuning Emas" },
  { value: "#0f766e", label: "Teal" },
  { value: "#7c3aed", label: "Ungu" },
  { value: "#ea580c", label: "Oranye" },
  { value: "#0f172a", label: "Hitam Navy" },
  { value: "#f8fafc", label: "Putih" },
  { value: "#be185d", label: "Magenta" },
  { value: "#475569", label: "Abu-abu" },
  { value: "#65a30d", label: "Hijau Limau" },
];

export interface FacilityMeta {
  id: FacilityId;
  label: string;
  desc: string;
  /** Biaya naik ke level berikutnya = baseCost × level saat ini. */
  baseCost: number;
  effect: string;
  maxLevel: number;
}

export const FACILITY_META: FacilityMeta[] = [
  {
    id: "training",
    label: "Lapangan Latihan",
    desc: "Kualitas sesi latihan dan perkembangan pemain.",
    baseCost: 500_000,
    effect: "Moral skuad +2 per peningkatan level.",
    maxLevel: 5,
  },
  {
    id: "youth",
    label: "Akademi Muda",
    desc: "Kualitas pemain generated dari akademi klub.",
    baseCost: 400_000,
    effect: "Pemain generated akademi lebih bagus (OVR +2/level) · moral +1.",
    maxLevel: 5,
  },
  {
    id: "medical",
    label: "Pusat Medis",
    desc: "Pemulihan dan kebugaran skuad.",
    baseCost: 350_000,
    effect: "Moral skuad +1 per peningkatan level.",
    maxLevel: 5,
  },
  {
    id: "scouting",
    label: "Jaringan Scouting",
    desc: "Jangkauan pencarian pemain baru.",
    baseCost: 300_000,
    effect: "Membuka laporan scouting yang lebih luas (dicatat di log).",
    maxLevel: 5,
  },
  {
    id: "stadium",
    label: "Stadion",
    desc: "Kapasitas dan pendapatan hari pertandingan.",
    baseCost: 2_000_000,
    effect: "Kapasitas +5.000 kursi per peningkatan level.",
    maxLevel: 5,
  },
];

export function facilityUpgradeCost(
  facilityId: FacilityId,
  currentLevel: number,
): number {
  const meta = FACILITY_META.find((f) => f.id === facilityId);
  if (!meta) return 0;
  return meta.baseCost * currentLevel;
}

export const DIFFICULTY_META: Record<
  DifficultyId,
  { label: string; desc: string; startingBalance: number; boardStart: number }
> = {
  mudah: {
    label: "Mudah",
    desc: "Dewan sabar, kas awal longgar.",
    startingBalance: 40_000_000,
    boardStart: 75,
  },
  normal: {
    label: "Normal",
    desc: "Ekspektasi dewan realistis.",
    startingBalance: 20_000_000,
    boardStart: 65,
  },
  sulit: {
    label: "Sulit",
    desc: "Dewan menuntut, kas awal ketat.",
    startingBalance: 10_000_000,
    boardStart: 55,
  },
  legendaris: {
    label: "Legendaris",
    desc: "Satu musim buruk bisa berarti pemecatan.",
    startingBalance: 5_000_000,
    boardStart: 45,
  },
};

export const MIN_SQUAD_SIZE = 18;
export const MAX_SQUAD_SIZE = 25;

export function defaultCrest(): ClubCrest {
  return {
    shape: "shield",
    pattern: "solid",
    primary: "#15803d",
    secondary: "#f8fafc",
    accent: "#ca8a04",
    initials: "FC",
  };
}

export function defaultKit(): KitColors {
  return {
    homePrimary: "#15803d",
    homeSecondary: "#f8fafc",
    awayPrimary: "#f8fafc",
    awaySecondary: "#15803d",
  };
}

export function defaultFacilities(): Facilities {
  return { training: 1, youth: 1, medical: 1, scouting: 1, stadium: 1 };
}

export function defaultDraft(): MyClubDraft {
  return {
    name: "",
    shortName: "",
    crest: defaultCrest(),
    kit: defaultKit(),
    stadiumName: "",
    capacity: 20000,
    facilities: defaultFacilities(),
    startingBalance: undefined,
    squad: [],
    manager: {
      name: "",
      age: 35,
      nationality: "Indonesia",
      license: "Tanpa Lisensi",
    },
    leagueId: undefined,
    leagueName: undefined,
    difficulty: "normal",
  };
}

/** Inisial klub dari nama (maks 3 huruf, huruf besar). */
export function initialsFromName(name: string): string {
  const words = name
    .replace(/[^A-Za-zÀ-ÿ' ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(fc|cf|sc|ac|club|clubde|de|united)$/i.test(w));
  const source = words.length > 0 ? words : [name];
  const initials = source
    .slice(0, 3)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return initials.slice(0, 3) || "FC";
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatGameDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Validasi wizard (murni, bisa diuji). Langkah 0–9:
// 0 Nama · 1 Logo · 2 Kit · 3 Stadion · 4 Keuangan · 5 Liga ·
// 6 Skuad · 7 Pelatih · 8 Kesulitan · 9 Ringkasan.
// ---------------------------------------------------------------------------

export function validateDraft(draft: MyClubDraft): ValidationError[] {
  const errors: ValidationError[] = [];
  const name = draft.name?.trim() ?? "";
  if (name.length < 3 || name.length > 40) {
    errors.push({ step: 0, message: "Nama klub harus 3–40 karakter." });
  }
  const shortName = draft.shortName?.trim() ?? "";
  if (shortName.length < 2 || shortName.length > 4) {
    errors.push({ step: 0, message: "Nama singkat klub harus 2–4 karakter." });
  }
  const initials = draft.crest?.initials?.trim() ?? "";
  if (initials.length < 1 || initials.length > 3) {
    errors.push({ step: 1, message: "Inisial logo harus 1–3 huruf." });
  }
  const stadium = draft.stadiumName?.trim() ?? "";
  if (stadium.length < 3 || stadium.length > 40) {
    errors.push({ step: 3, message: "Nama stadion harus 3–40 karakter." });
  }
  const capacity = draft.capacity ?? 0;
  if (capacity < 1000 || capacity > 90000) {
    errors.push({ step: 3, message: "Kapasitas stadion harus 1.000–90.000." });
  }
  const balance = draft.startingBalance;
  if (balance !== undefined && balance < 0) {
    errors.push({ step: 4, message: "Kas awal tidak boleh negatif." });
  }
  if (!draft.leagueId) {
    errors.push({ step: 5, message: "Pilih liga tempat klubmu bermain." });
  }
  const squad = draft.squad ?? [];
  if (squad.length < MIN_SQUAD_SIZE) {
    errors.push({
      step: 6,
      message: `Skuad minimal ${MIN_SQUAD_SIZE} pemain (saat ini ${squad.length}).`,
    });
  } else if (squad.length > MAX_SQUAD_SIZE) {
    errors.push({
      step: 6,
      message: `Skuad maksimal ${MAX_SQUAD_SIZE} pemain (saat ini ${squad.length}).`,
    });
  }
  if (squad.filter((p) => p.position === "GK").length < 2) {
    errors.push({ step: 6, message: "Skuad butuh minimal 2 kiper (GK)." });
  }
  const managerName = draft.manager?.name?.trim() ?? "";
  if (!managerName) {
    errors.push({ step: 7, message: "Nama pelatih wajib diisi." });
  }
  const age = draft.manager?.age ?? 0;
  if (age < 25 || age > 70) {
    errors.push({ step: 7, message: "Umur pelatih harus 25–70 tahun." });
  }
  if (!draft.difficulty) {
    errors.push({ step: 8, message: "Pilih tingkat kesulitan." });
  }
  return errors;
}

export function canProceed(draft: MyClubDraft, step: number): boolean {
  return !validateDraft(draft).some((e) => e.step === step);
}

export function firstInvalidStep(draft: MyClubDraft): number | null {
  const errors = validateDraft(draft);
  return errors.length ? Math.min(...errors.map((e) => e.step)) : null;
}

// ---------------------------------------------------------------------------
// Generator pemain generated (JUJUR: nama generik + atribut acak seeded).
// Nama diambil dari daftar nama depan/belakang generik — BUKAN meniru
// pemain nyata. Setiap pemain generated membawa source: "generated".
// ---------------------------------------------------------------------------

const GENERATED_FIRST_NAMES = [
  "Andi", "Budi", "Rizky", "Fajar", "Dimas", "Putra", "Agus", "Eko",
  "Joko", "Rudi", "Bagas", "Dedi", "Ilham", "Yoga", "Arif", "Hendra",
  "Alex", "Marco", "Lucas", "Diego", "Tom", "James", "Liam", "Noah",
  "Ethan", "Mateo", "Leo", "Omar", "Felix", "Bruno", "Carlos", "Ivan",
];

const GENERATED_LAST_NAMES = [
  "Santoso", "Pratama", "Wijaya", "Kusuma", "Saputra", "Hidayat",
  "Nugroho", "Rahman", "Setiawan", "Gunawan", "Firmansyah", "Maulana",
  "Anggara", "Purnomo", "Siregar", "Harahap", "Lubis", "Nasution",
  "Smith", "Garcia", "Costa", "Muller", "Rossi", "Dubois", "Tanaka",
  "Okafor", "Diallo", "Moreira", "Ferreira", "Larsen", "Novak",
];

const GENERATED_NATIONALITIES = [
  "Indonesia", "Indonesia", "Indonesia", "Brasil", "Argentina", "Spanyol",
  "Prancis", "Jerman", "Belanda", "Portugal", "Inggris", "Italia",
  "Jepang", "Korea Selatan", "Nigeria", "Senegal",
];

const POSITION_DETAILS: Record<PositionCode, string[]> = {
  GK: ["GK"],
  DF: ["CB", "LB", "RB", "LCB", "RCB", "LWB", "RWB"],
  MF: ["CDM", "CM", "CAM", "LM", "RM"],
  FW: ["LW", "RW", "ST", "CF"],
};

function salaryForOverall(overall: number): number {
  // Estimasi game: gaji tahunan naik kuadrat dengan overall.
  return Math.round(overall * overall * 45);
}

function valueForOverall(overall: number, age: number): number {
  // Estimasi game: nilai pasar naik kubik dengan overall, turun dgn umur.
  const ageFactor = age <= 24 ? 1.2 : age <= 29 ? 1 : age <= 32 ? 0.7 : 0.45;
  return Math.round(overall * overall * overall * 28 * ageFactor);
}

export function generatePlayer(
  seed: string,
  position: PositionCode,
  youthLevel = 1,
): MyClubSquadPlayer {
  const rnd = seededRandom(hashString(seed));
  const first =
    GENERATED_FIRST_NAMES[Math.floor(rnd() * GENERATED_FIRST_NAMES.length)];
  const last =
    GENERATED_LAST_NAMES[Math.floor(rnd() * GENERATED_LAST_NAMES.length)];
  const details = POSITION_DETAILS[position];
  const detail = details[Math.floor(rnd() * details.length)];
  const age = 17 + Math.floor(rnd() * 16); // 17–32
  // OVR dasar 55–72, akademi bagus menambah +2/level di atas level 1.
  const overall = clamp(
    55 + Math.floor(rnd() * 18) + (youthLevel - 1) * 2,
    40,
    85,
  );
  const potential = clamp(
    overall + Math.floor(rnd() * 12),
    overall,
    92,
  );
  const nationality =
    GENERATED_NATIONALITIES[
      Math.floor(rnd() * GENERATED_NATIONALITIES.length)
    ];
  return {
    id: `gen-${seed}`,
    name: `${first} ${last}`,
    position,
    detail,
    number: null,
    nationality,
    age,
    overall,
    potential,
    marketValue: valueForOverall(overall, age),
    salary: salaryForOverall(overall),
    source: "generated",
  };
}

/** Distribusi posisi skuad 22 pemain: 3 GK, 7 DF, 7 MF, 5 FW. */
const SQUAD_DISTRIBUTION: PositionCode[] = [
  "GK", "GK", "GK",
  "DF", "DF", "DF", "DF", "DF", "DF", "DF",
  "MF", "MF", "MF", "MF", "MF", "MF", "MF",
  "FW", "FW", "FW", "FW", "FW",
];

export function generateSquad(
  seedBase: string,
  count = 22,
  youthLevel = 1,
): MyClubSquadPlayer[] {
  const players: MyClubSquadPlayer[] = [];
  for (let i = 0; i < count; i++) {
    const position = SQUAD_DISTRIBUTION[i % SQUAD_DISTRIBUTION.length];
    players.push(
      generatePlayer(`${seedBase}|${i}|${position}`, position, youthLevel),
    );
  }
  // Nomor punggung 1–25 berurutan (GK 1, 13, 22 mengikuti urutan).
  players.forEach((p, i) => {
    p.number = i + 1;
  });
  return players;
}

/** Konversi pemain database nyata menjadi pemain skuad My Club. */
export function squadPlayerFromReal(p: {
  id: string;
  name: string;
  position: PositionCode;
  detail: string;
  number: number | null;
  nationality: string;
  age: number | null;
  overall: number;
  potential: number;
  marketValue: number;
  salary: number;
}): MyClubSquadPlayer {
  return {
    id: `real-${p.id}`,
    name: p.name,
    position: p.position,
    detail: p.detail,
    number: p.number,
    nationality: p.nationality,
    age: p.age,
    overall: p.overall,
    potential: p.potential,
    marketValue: p.marketValue,
    salary: p.salary,
    source: "real",
    realPlayerId: p.id,
  };
}

/** Total gaji tahunan skuad (EUR). */
export function annualWages(squad: MyClubSquadPlayer[]): number {
  return squad.reduce((sum, p) => sum + p.salary, 0);
}

// ---------------------------------------------------------------------------
// Pembuatan klub.
// ---------------------------------------------------------------------------

export interface CreateMyClubOptions {
  slot: number;
}

export function createMyClub(
  draft: MyClubDraft,
  opts: CreateMyClubOptions,
): MyClub {
  const errors = validateDraft(draft);
  if (errors.length) {
    throw new Error(
      `Klub tidak valid: ${errors.map((e) => e.message).join(" ")}`,
    );
  }
  if (opts.slot < 1 || opts.slot > MAX_MYCLUB_SLOTS) {
    throw new Error(`Slot harus 1–${MAX_MYCLUB_SLOTS}.`);
  }
  const difficulty = draft.difficulty ?? "normal";
  const meta = DIFFICULTY_META[difficulty];
  const balance = draft.startingBalance ?? meta.startingBalance;
  const squad = [...(draft.squad ?? [])];
  const wages = annualWages(squad);
  const startDate = "2026-07-01";
  const crest: ClubCrest = {
    ...defaultCrest(),
    ...(draft.crest ?? {}),
    initials: (draft.crest?.initials?.trim() ||
      initialsFromName(draft.name ?? "FC")) as string,
  };
  const kit: KitColors = { ...defaultKit(), ...(draft.kit ?? {}) };
  const club: MyClub = {
    id: `myclub-${Date.now().toString(36)}-${opts.slot}`,
    slot: opts.slot,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    name: draft.name!.trim(),
    shortName: (draft.shortName ?? initialsFromName(draft.name ?? "FC"))
      .trim()
      .toUpperCase(),
    crest,
    kit,
    stadiumName: draft.stadiumName!.trim(),
    capacity: draft.capacity ?? 20000,
    facilities: { ...defaultFacilities(), ...(draft.facilities ?? {}) },
    balance,
    transferBudget: Math.round(balance * 0.5),
    wageBudget: Math.round(wages * 1.15),
    squad,
    manager: {
      name: draft.manager!.name!.trim(),
      age: draft.manager!.age ?? 35,
      nationality: draft.manager!.nationality ?? "Indonesia",
      license: draft.manager!.license ?? "Tanpa Lisensi",
    },
    leagueId: draft.leagueId!,
    leagueName: draft.leagueName ?? draft.leagueId!,
    difficulty,
    season: "2026/27",
    currentDate: startDate,
    morale: 65,
    boardConfidence: meta.boardStart,
    supporterConfidence: 60,
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    objectives: [
      {
        id: "obj-league",
        text: "Finis di papan atas liga di musim perdana klub",
        done: false,
      },
      {
        id: "obj-youth",
        text: "Beri menit bermain kepada pemain akademi (generated)",
        done: false,
      },
      {
        id: "obj-facility",
        text: "Tingkatkan satu fasilitas klub ke level 2",
        done: false,
      },
    ],
    log: [
      {
        date: startDate,
        text: `${draft.name!.trim()} resmi berdiri dan bergabung dengan ${draft.leagueName ?? draft.leagueId} musim 2026/27.`,
      },
    ],
  };
  return club;
}

// ---------------------------------------------------------------------------
// localStorage (key BARU — tidak menyentuh key lama mana pun).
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

export interface MyClubSlotSummary {
  slot: number;
  label: string;
  updatedAt: string;
  clubName: string;
  managerName: string;
}

export function saveMyClub(club: MyClub): void {
  const saved: MyClub = { ...club, updatedAt: new Date().toISOString() };
  write(`${MYCLUB_PREFIX}${club.slot}`, JSON.stringify(saved));
  const summaries = listMyClubSlots().filter((s) => s.slot !== club.slot);
  summaries.push({
    slot: club.slot,
    label: `${club.name} — ${club.leagueName} (${club.season})`,
    updatedAt: saved.updatedAt,
    clubName: club.name,
    managerName: club.manager.name,
  });
  summaries.sort((a, b) => a.slot - b.slot);
  write(MYCLUB_SLOTS_KEY, JSON.stringify(summaries));
  write(MYCLUB_ACTIVE_KEY, String(club.slot));
}

export function loadMyClub(slot: number): MyClub | null {
  const raw = read(`${MYCLUB_PREFIX}${slot}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MyClub;
  } catch {
    return null;
  }
}

export function loadActiveMyClub(): MyClub | null {
  const raw = read(MYCLUB_ACTIVE_KEY);
  const slot = raw ? Number(raw) : NaN;
  if (!Number.isInteger(slot)) return null;
  return loadMyClub(slot);
}

export function setActiveMyClub(slot: number): void {
  write(MYCLUB_ACTIVE_KEY, String(slot));
}

export function listMyClubSlots(): MyClubSlotSummary[] {
  const raw = read(MYCLUB_SLOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as MyClubSlotSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deleteMyClub(slot: number): void {
  remove(`${MYCLUB_PREFIX}${slot}`);
  write(
    MYCLUB_SLOTS_KEY,
    JSON.stringify(listMyClubSlots().filter((s) => s.slot !== slot)),
  );
  const active = read(MYCLUB_ACTIVE_KEY);
  if (active === String(slot)) remove(MYCLUB_ACTIVE_KEY);
}

// ---------------------------------------------------------------------------
// Aksi game (murni — mengembalikan state baru; pemanggil yang menyimpan).
// ---------------------------------------------------------------------------

export interface FacilityUpgradeResult {
  club: MyClub;
  ok: boolean;
  message: string;
  cost: number;
}

/**
 * Tingkatkan satu fasilitas satu level. Biaya nyata (baseCost × level
 * saat ini) dikurangi dari kas klub. Gagal bila level sudah maksimal
 * atau kas tidak cukup — state tidak berubah.
 */
export function upgradeFacility(
  club: MyClub,
  facilityId: FacilityId,
): FacilityUpgradeResult {
  const meta = FACILITY_META.find((f) => f.id === facilityId);
  if (!meta) {
    return { club, ok: false, message: "Fasilitas tidak dikenal.", cost: 0 };
  }
  const level = club.facilities[facilityId];
  if (level >= meta.maxLevel) {
    return {
      club,
      ok: false,
      message: `${meta.label} sudah mencapai level maksimal (${meta.maxLevel}).`,
      cost: 0,
    };
  }
  const cost = facilityUpgradeCost(facilityId, level);
  if (club.balance < cost) {
    return {
      club,
      ok: false,
      message: `Kas tidak cukup untuk meningkatkan ${meta.label} (butuh ${formatEur(cost)}).`,
      cost,
    };
  }
  const facilities: Facilities = { ...club.facilities, [facilityId]: level + 1 };
  const moraleGain =
    facilityId === "training" ? 2 : facilityId === "medical" ? 1 : facilityId === "youth" ? 1 : 0;
  const next: MyClub = {
    ...club,
    facilities,
    balance: club.balance - cost,
    morale: clamp(club.morale + moraleGain),
    capacity:
      facilityId === "stadium" ? club.capacity + 5000 : club.capacity,
    objectives: club.objectives.map((o) =>
      o.id === "obj-facility" ? { ...o, done: true } : o,
    ),
    log: [
      ...club.log,
      {
        date: club.currentDate,
        text: `${meta.label} ditingkatkan ke level ${level + 1} (biaya ${formatEur(cost)}). ${meta.effect}`,
      },
    ],
  };
  return {
    club: next,
    ok: true,
    message: `${meta.label} kini level ${level + 1}.`,
    cost,
  };
}

/**
 * Simulasi satu laga liga (SIMULASI — hasil dari RNG seeded klub +
 * jumlah laga, BUKAN hasil nyata). Keuangan berubah nyata dari hasil:
 * pendapatan tiket + hadiah laga − gaji per laga − perawatan fasilitas.
 * Moral, kepercayaan dewan/suporter, klasemen mini, dan tanggal ikut
 * berubah. Deterministik untuk (id klub, nomor laga) yang sama.
 */
export function advanceMatch(
  club: MyClub,
  result?: MatchResult,
): MyClub {
  const matchNo = club.matchesPlayed + 1;
  const rnd = seededRandom(hashString(`${club.id}|match|${matchNo}`));
  const outcome: MatchResult =
    result ?? (rnd() < 0.45 ? "win" : rnd() < 0.7 ? "draw" : "loss");
  let goalsFor: number;
  let goalsAgainst: number;
  if (outcome === "win") {
    goalsFor = 1 + Math.floor(rnd() * 3);
    goalsAgainst = Math.floor(rnd() * 2);
    if (goalsFor <= goalsAgainst) goalsFor = goalsAgainst + 1;
  } else if (outcome === "draw") {
    goalsFor = Math.floor(rnd() * 3);
    goalsAgainst = goalsFor;
  } else {
    goalsFor = Math.floor(rnd() * 2);
    goalsAgainst = goalsFor + 1 + Math.floor(rnd() * 2);
  }
  const attendance = Math.round(
    club.capacity * (0.55 + club.morale / 400 + rnd() * 0.1),
  );
  const ticketPrice = 22; // EUR, estimasi game
  const ticketRevenue = attendance * ticketPrice;
  const prize = outcome === "win" ? 250_000 : outcome === "draw" ? 100_000 : 0;
  const wagePerMatch = Math.round(annualWages(club.squad) / 38);
  const upkeep =
    Object.values(club.facilities).reduce((s, l) => s + l, 0) * 15_000;
  const balanceDelta = ticketRevenue + prize - wagePerMatch - upkeep;
  const moraleDelta = outcome === "win" ? 3 : outcome === "draw" ? 1 : -3;
  const date = addDays(club.currentDate, 7);
  const resultLabel =
    outcome === "win" ? "Menang" : outcome === "draw" ? "Seri" : "Kalah";
  return {
    ...club,
    currentDate: date,
    balance: club.balance + balanceDelta,
    morale: clamp(club.morale + moraleDelta),
    boardConfidence: clamp(
      club.boardConfidence + (outcome === "win" ? 2 : outcome === "loss" ? -2 : 0),
    ),
    supporterConfidence: clamp(
      club.supporterConfidence + (outcome === "win" ? 3 : outcome === "loss" ? -2 : 0),
    ),
    matchesPlayed: matchNo,
    wins: club.wins + (outcome === "win" ? 1 : 0),
    draws: club.draws + (outcome === "draw" ? 1 : 0),
    losses: club.losses + (outcome === "loss" ? 1 : 0),
    goalsFor: club.goalsFor + goalsFor,
    goalsAgainst: club.goalsAgainst + goalsAgainst,
    points:
      club.points + (outcome === "win" ? 3 : outcome === "draw" ? 1 : 0),
    log: [
      ...club.log,
      {
        date,
        text: `Laga ${matchNo} (SIMULASI): ${resultLabel} ${goalsFor}–${goalsAgainst}. Penonton ${attendance.toLocaleString("id-ID")} · tiket ${formatEur(ticketRevenue)} · hadiah ${formatEur(prize)} · gaji ${formatEur(wagePerMatch)} · perawatan fasilitas ${formatEur(upkeep)} · saldo ${balanceDelta >= 0 ? "+" : ""}${formatEur(balanceDelta)}.`,
      },
    ],
  };
}

/** Majukan satu musim (atau sebagian): terapkan daftar hasil laga berurutan. */
export function advanceSeason(club: MyClub, results: MatchResult[]): MyClub {
  return results.reduce((c, r) => advanceMatch(c, r), club);
}

/** Rata-rata OVR skuad (efektif, tanpa modifikator). */
export function squadAverageOverall(club: MyClub): number {
  if (club.squad.length === 0) return 0;
  const sum = club.squad.reduce((s, p) => s + p.overall, 0);
  return Math.round((sum / club.squad.length) * 10) / 10;
}
