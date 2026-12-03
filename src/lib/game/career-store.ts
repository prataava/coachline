// COACHLINE Phase 3 — Manager Career game store (game shell).
// Key BARU "coachline:game:career:*" — JANGAN menimpa key lama
// ("coachline:career", "coachline:saves"). Semua fungsi aman dipanggil
// di server (guard typeof window) dan murni kecuali yang eksplisit
// membaca/menulis localStorage.
//
// Aturan jujur: data pemain/klub/liga berasal dari database riset
// 2026/27 (7.977 pemain / 250 klub / 13 liga). Berita/event yang
// dihasilkan mesin game (hasil liga lain, rumor, opini suporter)
// ditandai source: "simulated" dan UI WAJIB melabelinya SIMULASI.

import type {
  Club,
  LeadershipStyle,
  LicenseLevel,
  Manager,
  PhilosophyId,
  Tactic,
} from "@/lib/data/types";
import { boardTargetFor } from "@/lib/engine/career-engine";
import { loadCareer } from "@/lib/store/career-store";
import type { CareerState } from "@/lib/data/types";
import type { SeasonFixture } from "./fixtures";

export const GAME_CAREER_PREFIX = "coachline:game:career:";
export const GAME_CAREER_SLOTS_KEY = "coachline:game:career:slots";
export const GAME_CAREER_ACTIVE_KEY = "coachline:game:career:active";

/**
 * ID scope hasil karier game ini — key slot penyimpanannya. Dipakai
 * sebagai `careerId` pada StoredMatchResult agar hasil satu karier
 * tidak bisa mengunci fixture karier lain dengan fixtureId yang sama
 * (fixtureId game deterministik per klub + musim).
 */
export function careerIdForGame(game: CareerGame): string {
  return `${GAME_CAREER_PREFIX}${game.slot}`;
}
/** Event yang dipancarkan tiap kali karier game berubah (simpan/aktif/hapus). */
export const CAREER_CHANGED_EVENT = "coachline:career-changed";
export const MAX_GAME_CAREER_SLOTS = 5;

export type GameCareerType =
  | "club"
  | "international"
  | "club-international"
  | "unemployed"
  | "custom"
  | "womens";

export type TeamType = "mens" | "womens";

export type DifficultyId = "mudah" | "normal" | "sulit" | "legendaris";

export interface GameWorldConfig {
  useRealPlayers: boolean;
  useGeneratedPlayers: boolean;
  attributeMasking: boolean;
  /** Tanggal database, mis. "2026-07-01". */
  databaseDate: string;
  transferSettings: "realistic" | "relaxed" | "strict";
  financialRegulation: "strict" | "standard" | "off";
  leagueActivity: "all" | "selected" | "minimal";
  simulationDetail: "full" | "key" | "minimal";
  gameSpeed: "slow" | "normal" | "fast";
  seasonLength: "full" | "short";
}

export interface FinancialRules {
  ffp: "strict" | "standard" | "off";
  transferBudgetMode: "realistic" | "generous" | "tight";
  wageCap: boolean;
  allowDebt: boolean;
}

export interface AdditionalOptions {
  injuries: boolean;
  firstWindowOpen: boolean;
  workPermits: boolean;
  disableSacking: boolean;
  youthIntake: boolean;
  pressConferences: boolean;
}

export interface CoachingStyle {
  leadership: LeadershipStyle;
  philosophy: PhilosophyId;
  mentality: "Bertahan" | "Seimbang" | "Menyerang";
  pressing: "Rendah" | "Sedang" | "Tinggi" | "Ekstrem";
}

export interface InboxChoiceEffect {
  squadMorale?: number;
  boardConfidence?: number;
  supporterConfidence?: number;
  transferBudget?: number;
}

export interface JobOffer {
  clubId: string;
  clubName: string;
  leagueName: string;
  boardTarget: string;
}

export interface InboxChoice {
  id: string;
  label: string;
  effects: InboxChoiceEffect;
  /** Teks balasan yang tampil setelah pilihan diambil. */
  responseText: string;
  /** Bila pilihan ini menerima tawaran pekerjaan (karier menganggur). */
  jobOffer?: JobOffer;
}

export type InboxCategory =
  | "Direksi"
  | "Staf"
  | "Pemain"
  | "Media"
  | "Suporter"
  | "Transfer"
  | "Jadwal"
  | "Timnas"
  | "Pekerjaan";

export interface InboxMessage {
  id: string;
  category: InboxCategory;
  title: string;
  body: string;
  /** ISO date (YYYY-MM-DD) dalam game. */
  date: string;
  read: boolean;
  /** "real" = memakai data nyata karier; "simulated" = hasil mesin game. */
  source: "real" | "simulated";
  choices?: InboxChoice[];
  resolvedChoiceId?: string | null;
  resolvedText?: string | null;
}

export interface CareerObjective {
  id: string;
  text: string;
  done: boolean;
}

/** Hasil SATU laga yang benar-benar dimainkan manajer (F4). Satu
 * fixtureId = satu hasil (idempotent — tidak bisa dihitung dua kali). */
export interface CareerMatchResult {
  fixtureId: string;
  date: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
}

export interface CareerGame {
  id: string;
  slot: number;
  createdAt: string;
  updatedAt: string;
  careerType: GameCareerType;
  teamType: TeamType;
  managerGender: "Pria" | "Wanita";
  nations: string[];
  leagueIds: string[];
  clubId: string | null;
  clubName: string | null;
  leagueName: string | null;
  clubReputation: number;
  manager: Manager;
  coachingStyle: CoachingStyle;
  difficulty: DifficultyId;
  financialRules: FinancialRules;
  worldConfig: GameWorldConfig;
  options: AdditionalOptions;
  season: string;
  /** ISO date (YYYY-MM-DD) dalam game. */
  currentDate: string;
  boardConfidence: number;
  supporterConfidence: number;
  squadMorale: number;
  /** EUR (estimasi game). */
  transferBudget: number;
  /** EUR/tahun (estimasi game). */
  wageBudget: number;
  objectives: CareerObjective[];
  inbox: InboxMessage[];
  log: { date: string; text: string }[];
  matchesPlayed: number;
  /** Hasil laga nyata manajer (F4 — klasemen hanya berubah dari ini). */
  results: CareerMatchResult[];
  /**
   * Kalender musim karier ini (audit live #4, 3 Des 2026): dibuat
   * SEKALI (hub, saat pertama load) dan TERSIMPAN bersama karier —
   * jangan di-generate ulang tiap load. Tanpa ini lawan pekan 1 bisa
   * berubah antar kunjungan bila daftar klub sumbernya berubah.
   * Karier lama (dibuat sebelum field ini ada) tidak punya fixtures —
   * hub membuatnya sekali lalu menyimpan.
   */
  fixtures?: SeasonFixture[];
  /** matchId yang SUDAH di-settlement ke karier game ini (ledger
   * idempotency, cermin `settledMatchIds` legacy — Batch 1 ROOT).
   * `results` idempotent per fixtureId; ledger ini idempotent per
   * matchId (satu laga tersimpan = satu settlement, walau fixtureId
   * tidak ada / berbeda format). */
  settledMatchIds?: string[];
  /**
   * State editor legacy (lineup/taktik) untuk karier game — ditulis
   * DULU ke sini oleh halaman Skuad/Taktik (Batch 1 ROOT), supaya
   * karier game jadi sumber kebenaran dan key legacy tidak lagi
   * ditulis diam-diam. `gameCareerToLegacyCareer` membawanya kembali
   * saat halaman legacy butuh CareerState.
   */
  lineup?: Record<number, string | null>;
  bench?: string[];
  tactics?: Tactic[];
  activeTacticId?: string | null;
  /** true bila karier ini hasil migrasi dari coachline:career (F1). */
  migratedFromLegacy?: boolean;
  /** Klasemen parsial bawaan karier lama (F1) — titik awal klasemen. */
  legacyLeagueTable?: Record<
    string,
    { played: number; won: number; drawn: number; lost: number; goalsFor: number; goalsAgainst: number; points: number }
  >;
  /** matchId legacy yang sudah di-settlement (anti double-counting, F1). */
  legacySettledMatchIds?: string[];
  /**
   * Rekrutmen (Wave B2-B, Recruitment Hub). Opsional — karier lama tidak
   * punya field ini dan tetap valid. Shortlist + negosiasi + transfer yang
   * sudah difinalisasi tersimpan di sini (localStorage, ikut saveGameCareer).
   * Nilai transfer memakai marketValue/salary database (ESTIMASI GAME).
   */
  recruitment?: CareerRecruitment;
}

/** Satu pesan chat negosiasi gaya SMS (FM26: negosiasi lewat chat agen). */
export interface NegotiationChatMessage {
  from: "kamu" | "agen";
  text: string;
  date: string;
}

export type NegotiationStage = "menawar" | "sepakat" | "kontrak" | "selesai" | "gagal";

/** Satu negosiasi transfer yang sedang / pernah berjalan. */
export interface CareerNegotiation {
  playerId: string;
  playerName: string;
  playerDetail: string;
  playerNationality: string;
  overall: number;
  /** Harga yang diminta agen saat ini (EUR, estimasi game dari marketValue). */
  askingPrice: number;
  /** Tawaran terakhir yang kamu ajukan (EUR). */
  lastOffer: number | null;
  /** Mood agen 0–100 — naik bila tawaranmu mendekati harga, turun bila lowball. */
  mood: number;
  stage: NegotiationStage;
  chat: NegotiationChatMessage[];
  /** Gaji yang disepakati (EUR/tahun, estimasi game) — diisi saat stage kontrak. */
  agreedWage?: number;
  /** Biaya final saat deal selesai (EUR). */
  finalFee?: number;
}

/** Transfer yang sudah difinalisasi (tercatat di karier — anggaran terpotong). */
export interface CompletedTransfer {
  playerId: string;
  playerName: string;
  playerDetail: string;
  playerNationality: string;
  overall: number;
  fee: number;
  wage: number;
  date: string;
}

/** State rekrutmen karier: shortlist + negosiasi + transfer selesai. */
export interface CareerRecruitment {
  shortlist: string[];
  negotiations: CareerNegotiation[];
  completed: CompletedTransfer[];
}

/** Draf wizard (langkah 1–13). Field opsional sampai diisi. */
export interface CareerDraft {
  careerType?: GameCareerType;
  teamType?: TeamType;
  managerGender?: "Pria" | "Wanita";
  nations?: string[];
  leagueIds?: string[];
  clubId?: string | null;
  clubName?: string | null;
  leagueName?: string | null;
  clubReputation?: number;
  manager?: Partial<Manager>;
  coachingStyle?: Partial<CoachingStyle>;
  difficulty?: DifficultyId;
  financialRules?: Partial<FinancialRules>;
  worldConfig?: Partial<GameWorldConfig>;
  options?: Partial<AdditionalOptions>;
}

export interface ValidationError {
  /** Indeks langkah wizard 0–12. */
  step: number;
  message: string;
}

export const CAREER_TYPE_META: {
  id: GameCareerType;
  label: string;
  desc: string;
  /** false = belum bisa dimainkan penuh — wizard menampilkan alasan jujur. */
  available: boolean;
  unavailableReason?: string;
}[] = [
  {
    id: "club",
    label: "Club Career",
    desc: "Latih satu klub dari database 250 klub musim 2026/27.",
    available: true,
  },
  {
    id: "international",
    label: "International Career",
    desc: "Latih tim nasional.",
    available: false,
    unavailableReason:
      "Data tim nasional lengkap belum tersedia di database (baru 13 liga klub). Mode ini belum bisa dimulai — jangan sampai karier rusak.",
  },
  {
    id: "club-international",
    label: "Club & International",
    desc: "Latih klub sekaligus tim nasional.",
    available: false,
    unavailableReason:
      "Data tim nasional lengkap belum tersedia di database (baru 13 liga klub). Mode ini belum bisa dimulai.",
  },
  {
    id: "unemployed",
    label: "Unemployed Career",
    desc: "Mulai tanpa klub — tawaran pekerjaan datang lewat inbox.",
    available: true,
  },
  {
    id: "custom",
    label: "Custom Manager Career",
    desc: "Club career dengan konfigurasi dunia game yang kamu racik sendiri.",
    available: true,
  },
  {
    id: "womens",
    label: "Women's Football Career",
    desc: "Latih tim sepak bola wanita.",
    available: false,
    unavailableReason:
      "Data liga wanita belum tersedia di database (baru 13 liga pria). Mode ini belum bisa dimulai — jangan sampai karier rusak.",
  },
];

export const DIFFICULTY_META: Record<
  DifficultyId,
  { label: string; desc: string; boardStart: number; budgetMult: number }
> = {
  mudah: {
    label: "Mudah",
    desc: "Dewan sabar, anggaran longgar.",
    boardStart: 75,
    budgetMult: 1.5,
  },
  normal: {
    label: "Normal",
    desc: "Ekspektasi dewan realistis.",
    boardStart: 65,
    budgetMult: 1.0,
  },
  sulit: {
    label: "Sulit",
    desc: "Dewan menuntut, anggaran ketat.",
    boardStart: 55,
    budgetMult: 0.7,
  },
  legendaris: {
    label: "Legendaris",
    desc: "Satu musim buruk bisa berarti pemecatan.",
    boardStart: 45,
    budgetMult: 0.5,
  },
};

export function defaultWorldConfig(): GameWorldConfig {
  return {
    useRealPlayers: true,
    useGeneratedPlayers: false,
    attributeMasking: true,
    databaseDate: "2026-07-01",
    transferSettings: "realistic",
    financialRegulation: "standard",
    leagueActivity: "selected",
    simulationDetail: "key",
    gameSpeed: "normal",
    seasonLength: "full",
  };
}

export function defaultFinancialRules(): FinancialRules {
  return {
    ffp: "standard",
    transferBudgetMode: "realistic",
    wageCap: false,
    allowDebt: false,
  };
}

export function defaultOptions(): AdditionalOptions {
  return {
    injuries: true,
    firstWindowOpen: true,
    workPermits: true,
    disableSacking: false,
    youthIntake: true,
    pressConferences: true,
  };
}

export function defaultDraft(): CareerDraft {
  return {
    careerType: "club",
    teamType: "mens",
    managerGender: "Pria",
    nations: [],
    leagueIds: [],
    clubId: null,
    clubName: null,
    leagueName: null,
    clubReputation: 50,
    manager: {
      name: "",
      age: 35,
      nationality: "Indonesia",
      gender: "Pria",
      leadership: "Motivator",
      philosophy: "possession",
      experience: "Tanpa Pengalaman",
      license: "Tanpa Lisensi",
      reputation: 20,
      outfit: "formal",
      languages: ["Indonesia"],
      skinTone: "#c98f5f",
      hairStyle: "Pendek",
      hairColor: "#171412",
      heightCm: 178,
      build: "Rata-rata",
    },
    coachingStyle: {
      leadership: "Motivator",
      philosophy: "possession",
      mentality: "Seimbang",
      pressing: "Sedang",
    },
    difficulty: "normal",
    financialRules: defaultFinancialRules(),
    worldConfig: defaultWorldConfig(),
    options: defaultOptions(),
  };
}

// ---------------------------------------------------------------------------
// RNG deterministik (mulberry32) — simulasi liga lain harus stabil.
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

function clamp(n: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Parse tanggal ISO (YYYY-MM-DD) sebagai UTC tengah malam.
 *
 * JANGAN pakai `new Date("YYYY-MM-DDT00:00:00")` (local) lalu
 * `toISOString()` (UTC): di WIB (UTC+7) hasilnya mundur sehari.
 * Temuan audit live 3 Des 2026: Continue 1 Jul → 12 Agu lalu MACET
 * (klik 2/3/4 tanggal tidak berubah) dan Go To Match tidak pernah
 * aktif — karena `addDays` + `addDaysIso`/`firstSaturdayOnOrAfter`
 * memakai pola local→UTC itu. Semua aritmetika tanggal game WAJIB
 * UTC dari parse sampai serialisasi.
 */
export function parseIsoDateUtc(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

/** Tanggal hari ini (lokal perangkat) sebagai YYYY-MM-DD. */
export function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function formatGameDate(iso: string): string {
  const d = parseIsoDateUtc(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDateUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Validasi wizard (murni, bisa diuji).
// ---------------------------------------------------------------------------

export function validateDraft(
  draft: CareerDraft,
  opts?: { validClubIds?: string[] },
): ValidationError[] {
  const errors: ValidationError[] = [];
  const type = draft.careerType;
  if (!type) {
    errors.push({ step: 0, message: "Pilih tipe karier dulu." });
  } else {
    const meta = CAREER_TYPE_META.find((m) => m.id === type);
    if (meta && !meta.available) {
      errors.push({
        step: 0,
        message: meta.unavailableReason ?? "Tipe karier ini belum tersedia.",
      });
    }
  }
  if (draft.teamType === "womens") {
    errors.push({
      step: 1,
      message:
        "Data liga wanita belum tersedia di database. Pilih tim pria untuk melanjutkan.",
    });
  }
  if (!draft.managerGender) {
    errors.push({ step: 1, message: "Pilih jenis kelamin manajer." });
  }
  if (!draft.nations || draft.nations.length === 0) {
    errors.push({ step: 2, message: "Pilih minimal satu negara." });
  }
  if (!draft.leagueIds || draft.leagueIds.length === 0) {
    errors.push({ step: 3, message: "Pilih minimal satu liga." });
  }
  if (type !== "unemployed" && !draft.clubId) {
    errors.push({ step: 4, message: "Pilih klub yang akan kamu latih." });
  }
  // Jaring pengaman silang (Batch 1 ROOT, F-W1): klub harus berasal dari
  // liga yang dipilih — bukan hanya "clubId ada". Pemanggil (wizard)
  // mengisi `validClubIds` dari daftar klub yang difilter per liga;
  // tanpa daftar itu pemeriksaan ini dilewati (kompatibilitas lama).
  if (
    draft.clubId &&
    opts?.validClubIds &&
    !opts.validClubIds.includes(draft.clubId)
  ) {
    errors.push({
      step: 4,
      message:
        "Klub yang dipilih tidak ada di liga yang kamu pilih. Pilih ulang klub dari daftar.",
    });
  }
  // F-W5 (Batch 6): dunia tanpa pemain — kedua toggle pemain OFF.
  // Default: pemain asli ON, generated OFF; hanya error bila keduanya
  // eksplisit OFF. Langkah 5 = "Dunia Game".
  const world = draft.worldConfig;
  if (
    world &&
    (world.useRealPlayers ?? true) === false &&
    (world.useGeneratedPlayers ?? false) === false
  ) {
    errors.push({
      step: 5,
      message:
        "Pilih minimal satu jenis pemain — pemain asli atau pemain generated. Dunia tanpa pemain tidak bisa dimainkan.",
    });
  }
  const name = draft.manager?.name?.trim() ?? "";
  if (!name) {
    errors.push({ step: 6, message: "Nama pelatih wajib diisi." });
  }
  const age = draft.manager?.age ?? 0;
  // F-W8 (Batch 6): NaN tidak boleh lolos — NaN < 25 dan NaN > 70
  // sama-sama false, jadi tanpa isFinite umur NaN lolos validasi.
  if (!Number.isFinite(age) || age < 25 || age > 70) {
    errors.push({ step: 6, message: "Umur pelatih harus 25–70 tahun." });
  }
  return errors;
}

export function canProceed(
  draft: CareerDraft,
  step: number,
  opts?: { validClubIds?: string[] },
): boolean {
  return !validateDraft(draft, opts).some((e) => e.step === step);
}

export function firstInvalidStep(
  draft: CareerDraft,
  opts?: { validClubIds?: string[] },
): number | null {
  const errors = validateDraft(draft, opts);
  return errors.length ? Math.min(...errors.map((e) => e.step)) : null;
}

// ---------------------------------------------------------------------------
// Inbox: seed awal + event harian deterministik.
// ---------------------------------------------------------------------------

let messageCounter = 0;
function nextMessageId(prefix: string): string {
  messageCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${messageCounter}`;
}

export interface CreateCareerOptions {
  slot: number;
  /** Nama pemain skuad klub (data nyata) untuk berita pemain. */
  squadNames?: string[];
  /** Tawaran pekerjaan awal (karier menganggur): klub nyata dari liga terpilih. */
  jobOffers?: JobOffer[];
  /** Target dewan klub (bila klub dipilih). */
  boardTarget?: string;
  /** Daftar clubId yang valid (klub terfilter per liga) — diteruskan
   * ke validateDraft untuk jaring pengaman silang F-W1. Opsional. */
  validClubIds?: string[];
}

function seedInbox(
  draft: CareerDraft,
  opts: CreateCareerOptions,
  startDate: string,
): InboxMessage[] {
  const clubName = draft.clubName ?? "klubmu";
  const messages: InboxMessage[] = [];
  if (draft.careerType === "unemployed") {
    messages.push({
      id: nextMessageId("inbox"),
      category: "Pekerjaan",
      title: "Kamu memulai karier tanpa klub",
      body: "Kamu belum terikat kontrak dengan klub mana pun. Tawaran pekerjaan dari klub akan masuk ke inbox ini. Pantau terus — dewan klub menilai reputasi dan lisensimu.",
      date: startDate,
      read: false,
      source: "real",
    });
    (opts.jobOffers ?? []).forEach((offer) => {
      messages.push({
        id: nextMessageId("inbox"),
        category: "Pekerjaan",
        title: `Tawaran pekerjaan: ${offer.clubName}`,
        body: `${offer.clubName} (${offer.leagueName}) menawarkan kursi pelatih kepala. Target dewan: ${offer.boardTarget}. Terima tawaran ini untuk langsung memulai karier di sana, atau tolak dan tunggu tawaran lain.`,
        date: startDate,
        read: false,
        source: "real",
        choices: [
          {
            id: "accept",
            label: "Terima tawaran",
            effects: { boardConfidence: 5, supporterConfidence: 5 },
            responseText: `Kamu resmi menjadi pelatih ${offer.clubName}.`,
            jobOffer: offer,
          },
          {
            id: "decline",
            label: "Tolak — tunggu tawaran lain",
            effects: {},
            responseText: `Kamu menolak tawaran ${offer.clubName}.`,
          },
        ],
      });
    });
  } else {
    messages.push({
      id: nextMessageId("inbox"),
      category: "Direksi",
      title: `Selamat datang di ${clubName}`,
      body: `Dewan ${clubName} resmi menyambutmu sebagai pelatih kepala musim 2026/27. Target musim ini: ${opts.boardTarget ?? "finis sesuai ekspektasi dewan"}. Jaga kepercayaan dewan dengan hasil di lapangan.`,
      date: startDate,
      read: false,
      source: "real",
    });
    messages.push({
      id: nextMessageId("inbox"),
      category: "Staf",
      title: "Laporan staf: kondisi skuad minggu pertama",
      body: "Tim pelatih melaporkan skuad dalam kondisi bugar untuk pramusim. Beberapa pemain muda menunjukkan perkembangan menjanjikan di sesi latihan pertama.",
      date: startDate,
      read: false,
      source: "simulated",
      choices: [
        {
          id: "trust",
          label: "Percaya penuh pada staf",
          effects: { squadMorale: 3 },
          responseText: "Staf merasa dipercaya. Moral skuad naik.",
        },
        {
          id: "detail",
          label: "Minta laporan latihan lebih detail",
          effects: { boardConfidence: 2 },
          responseText: "Dewan mengapresiasi ketelitianmu.",
        },
        {
          id: "ignore",
          label: "Abaikan laporan ini",
          effects: { squadMorale: -3 },
          responseText: "Staf merasa diabaikan. Moral skuad turun.",
        },
      ],
    });
  }

  const starPlayer = (opts.squadNames ?? [])[0];
  if (starPlayer && draft.careerType !== "unemployed") {
    messages.push({
      id: nextMessageId("inbox"),
      category: "Pemain",
      title: `${starPlayer} meminta menit bermain lebih banyak`,
      body: `${starPlayer} datang ke kantormu dan meminta jaminan menit bermain musim ini. Ia merasa pantas menjadi pilihan utama di posisinya.`,
      date: startDate,
      read: false,
      source: "real",
      choices: [
        {
          id: "promise",
          label: "Janjikan menit bermain reguler",
          effects: { squadMorale: 5, boardConfidence: -2 },
          responseText: `${starPlayer} senang dengan janjimu. Moral skuad naik, tapi dewan mencatat janjimu.`,
        },
        {
          id: "compete",
          label: "Minta ia bersaing memperebutkan tempat",
          effects: { squadMorale: 1, boardConfidence: 2 },
          responseText: "Kamu menuntut persaingan sehat. Dewan menyukainya.",
        },
        {
          id: "refuse",
          label: "Tolak mentah-mentah",
          effects: { squadMorale: -5 },
          responseText: `${starPlayer} kecewa. Moral skuad turun.`,
        },
      ],
    });
  }

  messages.push({
    id: nextMessageId("inbox"),
    category: "Media",
    title: "Media: bagaimana ekspektasimu musim ini?",
    body: "Wartawan menanyakan target realistis tim musim ini. Jawabanmu akan dibaca suporter dan dewan.",
    date: startDate,
    read: false,
    source: "simulated",
    choices: [
      {
        id: "ambitious",
        label: "Kami membidik gelar",
        effects: { supporterConfidence: 5, boardConfidence: -3 },
        responseText: "Suporter bersorak, dewan mencatat target tinggimu.",
      },
      {
        id: "realistic",
        label: "Target realistis, langkah demi langkah",
        effects: { supporterConfidence: 2, boardConfidence: 2 },
        responseText: "Jawaban tenangmu diterima baik semua pihak.",
      },
      {
        id: "deflect",
        label: "Fokus ke pertandingan berikutnya saja",
        effects: { supporterConfidence: -2 },
        responseText: "Suporter menganggapmu menghindari pertanyaan.",
      },
    ],
  });

  messages.push({
    id: nextMessageId("inbox"),
    category: "Suporter",
    title: "Opini suporter: antusiasme pramusim",
    body: "Suporter menyambut musim baru dengan optimisme. Penjualan tiket musiman naik dibanding musim lalu — kabar baik untuk keuangan klub.",
    date: startDate,
    read: false,
    source: "simulated",
  });
  return messages;
}

/** Template event harian (SIMULASI) — dipilih deterministik dari tanggal. */
const DAILY_TEMPLATES: {
  category: InboxCategory;
  title: string;
  body: string;
  choices?: InboxChoice[];
}[] = [
  {
    category: "Staf",
    title: "Laporan kebugaran harian tim medis",
    body: "Tim medis melaporkan tidak ada cedera baru. Dua pemain menjalani pemulihan ringan dan diperkirakan fit untuk laga berikutnya.",
    choices: [
      {
        id: "rest",
        label: "Beri sesi pemulihan ringan",
        effects: { squadMorale: 2 },
        responseText: "Pemain berterima kasih atas sesi pemulihan.",
      },
      {
        id: "push",
        label: "Tetap jalankan latihan intensif",
        effects: { squadMorale: -2, boardConfidence: 1 },
        responseText: "Latihan keras berjalan, tapi beberapa pemain kelelahan.",
      },
    ],
  },
  {
    category: "Transfer",
    title: "Rumor transfer: klub lain memantau pemainmu",
    body: "Media melaporkan ketertarikan klub lain terhadap salah satu pemain skuadmu. Belum ada tawaran resmi masuk. (SIMULASI — rumor dari mesin game, bukan kabar resmi.)",
    choices: [
      {
        id: "deny",
        label: "Tegaskan pemain tidak dijual",
        effects: { squadMorale: 3, supporterConfidence: 2 },
        responseText: "Suporter dan pemain menyukai ketegasanmu.",
      },
      {
        id: "open",
        label: "Buka peluang bila harga cocok",
        effects: { boardConfidence: 2, squadMorale: -2 },
        responseText: "Dewan menyukai sikap bisnismu; ruang ganti gelisah.",
      },
    ],
  },
  {
    category: "Media",
    title: "Konferensi pers pra-pertandingan",
    body: "Wartawan bertanya soal kesiapan tim untuk laga berikutnya. (SIMULASI.)",
    choices: [
      {
        id: "confident",
        label: "Tunjukkan rasa percaya diri",
        effects: { supporterConfidence: 3, squadMorale: 2 },
        responseText: "Ruang ganti termotivasi oleh kepercayaan dirimu.",
      },
      {
        id: "cautious",
        label: "Tetap rendah hati",
        effects: { supporterConfidence: 1, boardConfidence: 1 },
        responseText: "Jawaban diplomatis — tidak ada yang tersinggung.",
      },
    ],
  },
  {
    category: "Suporter",
    title: "Suporter membahas taktikmu di forum",
    body: "Forum suporter ramai membahas gaya bermain tim. Mayoritas mendukung pendekatanmu sejauh ini. (SIMULASI — opini dari mesin game.)",
  },
  {
    category: "Jadwal",
    title: "Pengingat jadwal kompetisi",
    body: "Jadwal pertandingan berikutnya sudah dikonfirmasi. Pastikan skuad dalam kondisi fit dan taktik sudah disiapkan.",
  },
  {
    category: "Timnas",
    title: "Kabar timnas: pemanggilan pemain",
    body: "Beberapa pemain dari ligamu masuk daftar pantauan tim nasional untuk jeda internasional berikutnya. (SIMULASI — bukan pengumuman resmi federasi.)",
  },
];

function dailyEvent(game: CareerGame, date: string): InboxMessage {
  const rnd = seededRandom(hashString(`${game.id}|${date}`));
  const template = DAILY_TEMPLATES[Math.floor(rnd() * DAILY_TEMPLATES.length)];
  return {
    id: nextMessageId("inbox"),
    category: template.category,
    title: template.title,
    body: template.body,
    date,
    read: false,
    source: "simulated",
    choices: template.choices,
  };
}

// ---------------------------------------------------------------------------
// Pembuatan career.
// ---------------------------------------------------------------------------

export function createCareerGame(
  draft: CareerDraft,
  opts: CreateCareerOptions,
): CareerGame {
  const errors = validateDraft(draft, { validClubIds: opts.validClubIds });
  if (errors.length) {
    throw new Error(
      `Career tidak valid: ${errors.map((e) => e.message).join(" ")}`,
    );
  }
  if (opts.slot < 1 || opts.slot > MAX_GAME_CAREER_SLOTS) {
    throw new Error(`Slot harus 1–${MAX_GAME_CAREER_SLOTS}.`);
  }
  const difficulty = draft.difficulty ?? "normal";
  const meta = DIFFICULTY_META[difficulty];
  const reputation = draft.clubReputation ?? 50;
  const manager: Manager = {
    ...(draft.manager as Manager),
    reputation:
      draft.manager?.reputation ??
      (draft.manager?.license === "Lisensi Pro"
        ? 80
        : draft.manager?.license === "Lisensi A"
          ? 65
          : draft.manager?.license === "Lisensi B"
            ? 50
            : draft.manager?.license === "Lisensi C"
              ? 35
              : 20),
  };
  const coachingStyle: CoachingStyle = {
    leadership: draft.coachingStyle?.leadership ?? "Motivator",
    philosophy: draft.coachingStyle?.philosophy ?? "possession",
    mentality: draft.coachingStyle?.mentality ?? "Seimbang",
    pressing: draft.coachingStyle?.pressing ?? "Sedang",
  };
  const startDate =
    draft.worldConfig?.databaseDate ?? defaultWorldConfig().databaseDate;
  const club: Club | null = draft.clubId
    ? {
        id: draft.clubId,
        name: draft.clubName ?? "Klub",
        leagueId: draft.leagueIds?.[0] ?? "",
        country: draft.nations?.[0] ?? "",
        stadium: "",
        reputation,
        finances: 60,
        facilities: 60,
        boardTarget: opts.boardTarget ?? "",
        rival: "",
        provenance: { source: "Database COACHLINE 2026/27", isSimulated: false },
      }
    : null;
  const boardTarget = club ? boardTargetFor(club) : "Dapatkan kontrak klub";
  const transferBudget = Math.round(
    (2000000 + reputation * 120000) * meta.budgetMult,
  );
  const game: CareerGame = {
    id: `game-${Date.now().toString(36)}-${opts.slot}`,
    slot: opts.slot,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    careerType: draft.careerType as GameCareerType,
    teamType: draft.teamType ?? "mens",
    managerGender: draft.managerGender ?? "Pria",
    nations: draft.nations ?? [],
    leagueIds: draft.leagueIds ?? [],
    clubId: draft.clubId ?? null,
    clubName: draft.clubName ?? null,
    leagueName: draft.leagueName ?? null,
    clubReputation: reputation,
    manager,
    coachingStyle,
    difficulty,
    financialRules: {
      ...defaultFinancialRules(),
      ...(draft.financialRules ?? {}),
    },
    worldConfig: {
      ...defaultWorldConfig(),
      ...(draft.worldConfig ?? {}),
    },
    options: { ...defaultOptions(), ...(draft.options ?? {}) },
    season: "2026/27",
    currentDate: startDate,
    boardConfidence: meta.boardStart,
    supporterConfidence: 60,
    squadMorale: 65,
    transferBudget,
    wageBudget: Math.round(transferBudget * 0.12),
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
    inbox: [],
    log: [
      {
        date: startDate,
        text: `${manager.name} memulai karier ${draft.careerType === "unemployed" ? "tanpa klub" : `di ${draft.clubName ?? "klub"}`} (musim 2026/27).`,
      },
    ],
    matchesPlayed: 0,
    results: [],
  };
  game.inbox = seedInbox(draft, { ...opts, boardTarget }, startDate);
  return game;
}

// ---------------------------------------------------------------------------
// localStorage (key BARU — tidak menyentuh coachline:career).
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

/**
 * Tulis yang TIDAK menelan error (Batch 1 ROOT): kuota penuh / storage
 * tidak tersedia melempar Error berbahasa Indonesia yang jelas — pemanggil
 * (saveGameCareer) tidak boleh diam-diam menganggap save berhasil.
 */
function writeStrict(key: string, value: string): void {
  if (typeof window === "undefined") {
    throw new Error("Penyimpanan tidak tersedia (bukan di browser).");
  }
  try {
    window.localStorage.setItem(key, value);
  } catch (err) {
    const name =
      err instanceof Error ? err.name : "";
    if (
      name === "QuotaExceededError" ||
      name === "NS_ERROR_DOM_QUOTA_REACHED"
    ) {
      throw new Error(
        "Penyimpanan penuh — karier TIDAK tersimpan. Hapus salah satu karier/slot lama, lalu coba simpan lagi.",
      );
    }
    throw new Error(
      `Gagal menyimpan karier (${err instanceof Error ? err.message : "penyimpanan tidak tersedia"}). Karier TIDAK tersimpan.`,
    );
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

/** Pancarkan `coachline:career-changed` agar Continue / menu tidak basi. */
export function emitCareerChanged(slot: number): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent(CAREER_CHANGED_EVENT, { detail: { slot } }),
    );
  } catch {
    // abaikan
  }
}

export interface GameCareerSlotSummary {
  slot: number;
  label: string;
  updatedAt: string;
  clubName: string | null;
  managerName: string;
  careerType: GameCareerType;
}

export function slotSummaryFor(game: CareerGame): GameCareerSlotSummary {
  return {
    slot: game.slot,
    label: `${game.manager.name} — ${game.clubName ?? "Tanpa Klub"} (${game.season})`,
    updatedAt: game.updatedAt,
    clubName: game.clubName,
    managerName: game.manager.name,
    careerType: game.careerType,
  };
}

/**
 * Normalisasi satu angka kepercayaan/moral 0–100 (B3).
 * Bukan angka finite (hilang, null, NaN, string, Infinity) → fallback.
 * Angka di luar rentang dijepit ke 0–100 (bukan dibuang), supaya save
 * lama yang korup sebagian tetap bisa dibuka dengan nilai aman.
 */
export function normalizeConfidence(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return clamp(value, 0, 100);
}

/**
 * Validasi + normalisasi satu CareerGame hasil parse JSON (murni).
 * Field inti yang hilang/rusak → corrupt (alasan jelas, bukan null
 * diam-diam). Field opsional yang hilang diisi default yang aman
 * (results/inbox/log kosong) supaya save lama tetap bisa dibuka.
 */
export function parseGameCareerData(
  raw: string,
  slot: number,
): { ok: true; game: CareerGame } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: `Slot ${slot}: JSON rusak, tidak bisa dibaca.` };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, reason: `Slot ${slot}: isi save bukan objek karier.` };
  }
  const v = parsed as Record<string, unknown>;
  const manager = v.manager as Record<string, unknown> | undefined;
  if (!manager || typeof manager.name !== "string" || !manager.name.trim()) {
    return { ok: false, reason: `Slot ${slot}: nama manajer hilang/rusak.` };
  }
  if (typeof v.season !== "string" || !v.season) {
    return { ok: false, reason: `Slot ${slot}: musim hilang/rusak.` };
  }
  if (typeof v.currentDate !== "string" || !v.currentDate) {
    return { ok: false, reason: `Slot ${slot}: tanggal game hilang/rusak.` };
  }
  if (v.results !== undefined && !Array.isArray(v.results)) {
    return { ok: false, reason: `Slot ${slot}: daftar hasil rusak.` };
  }
  if (v.inbox !== undefined && !Array.isArray(v.inbox)) {
    return { ok: false, reason: `Slot ${slot}: inbox rusak.` };
  }
  if (v.clubId !== undefined && v.clubId !== null && typeof v.clubId !== "string") {
    return { ok: false, reason: `Slot ${slot}: clubId rusak.` };
  }
  if (v.fixtures !== undefined && !Array.isArray(v.fixtures)) {
    return { ok: false, reason: `Slot ${slot}: jadwal fixture rusak.` };
  }
  const game = parsed as CareerGame;
  // Normalisasi ringan: slot mengikuti key penyimpanan; array opsional
  // yang hilang diisi default agar kode lama tidak crash.
  game.slot = slot;
  game.results = Array.isArray(game.results) ? game.results : [];
  game.fixtures = Array.isArray(game.fixtures) ? game.fixtures : undefined;
  game.inbox = Array.isArray(game.inbox) ? game.inbox : [];
  game.log = Array.isArray(game.log) ? game.log : [];
  game.objectives = Array.isArray(game.objectives) ? game.objectives : [];
  game.matchesPlayed =
    typeof game.matchesPlayed === "number" &&
    Number.isFinite(game.matchesPlayed)
      ? game.matchesPlayed
      : game.results.length;
  // B3: normalisasi angka kepercayaan/moral — save lama/rusak sebagian
  // (hilang, null, NaN, di luar 0–100) tidak boleh lolos mentah ke UI.
  // Default boardConfidence mengikuti kesulitan yang berlaku di save.
  const difficultyMeta =
    typeof game.difficulty === "string"
      ? DIFFICULTY_META[game.difficulty as DifficultyId]
      : undefined;
  game.squadMorale = normalizeConfidence(game.squadMorale, 65);
  game.boardConfidence = normalizeConfidence(
    game.boardConfidence,
    difficultyMeta?.boardStart ?? 65,
  );
  game.supporterConfidence = normalizeConfidence(
    game.supporterConfidence,
    60,
  );
  return { ok: true, game };
}

/** Pindai slot 1–5: status tiap slot (dipakai perbaikan + UI Load). */
export function scanGameCareerSlots(): {
  slot: number;
  status: "ok" | "empty" | "corrupt";
  reason?: string;
}[] {
  const out: {
    slot: number;
    status: "ok" | "empty" | "corrupt";
    reason?: string;
  }[] = [];
  for (let slot = 1; slot <= MAX_GAME_CAREER_SLOTS; slot++) {
    const raw = read(`${GAME_CAREER_PREFIX}${slot}`);
    if (!raw) {
      out.push({ slot, status: "empty" });
      continue;
    }
    const parsed = parseGameCareerData(raw, slot);
    out.push(
      parsed.ok
        ? { slot, status: "ok" }
        : { slot, status: "corrupt", reason: parsed.reason },
    );
  }
  return out;
}

/**
 * Perbaiki pointer/index karier game (Batch 1 ROOT): pindai slot 1–5,
 * bangun ulang index dari data per-slot yang VALID, buang entri index
 * orphan (tidak ada data slotnya) dan entri slot rusak dari index.
 * Data per-slot TIDAK PERNAH dihapus — slot rusak dibiarkan apa adanya
 * supaya masih bisa diperbaiki/diperiksa manual.
 */
export function repairGameCareerIndex(): {
  repaired: boolean;
  orphansRemoved: number;
  corrupt: { slot: number; reason: string }[];
} {
  const scanned = scanGameCareerSlots();
  const corrupt = scanned
    .filter((s) => s.status === "corrupt")
    .map((s) => ({ slot: s.slot, reason: s.reason ?? "Data rusak." }));
  const valid: GameCareerSlotSummary[] = [];
  for (const s of scanned) {
    if (s.status !== "ok") continue;
    const game = loadGameCareer(s.slot);
    if (game) valid.push(slotSummaryFor(game));
  }
  valid.sort((a, b) => a.slot - b.slot);
  const previous = listGameCareerSlots();
  const orphansRemoved = previous.filter(
    (p) => !valid.some((v) => v.slot === p.slot),
  ).length;
  const sameShape =
    previous.length === valid.length &&
    previous.every(
      (p, i) =>
        p.slot === valid[i].slot && p.updatedAt === valid[i].updatedAt,
    );
  if (!sameShape) {
    write(GAME_CAREER_SLOTS_KEY, JSON.stringify(valid));
  }
  return {
    repaired: !sameShape || orphansRemoved > 0,
    orphansRemoved,
    corrupt,
  };
}

/**
 * SATU-SATUNYA sumber kebenaran karier (Batch 1 ROOT): karier game
 * aktif → slot game mana pun (bila pointer `:active` hilang/rusak,
 * slot terbaru jadi aktif) → karier legacy (hanya dibaca; tawaran
 * migrasi ditampilkan pemanggil). Tidak pernah mengembalikan null
 * diam-diam saat slot berisi data: `corruptSlots` melaporkan slot
 * rusak agar UI bisa menampilkan pesan, bukan "no save".
 */
export function loadUnifiedCareer(): {
  game: CareerGame | null;
  source: "active" | "slot" | "legacy" | "none";
  legacy: CareerState | null;
  corruptSlots: { slot: number; reason: string }[];
} {
  const repair = repairGameCareerIndex();
  let game = loadActiveGameCareer();
  if (game) {
    return { game, source: "active", legacy: null, corruptSlots: repair.corrupt };
  }
  // Pointer hilang / menunjuk slot kosong/rusak → pindai semua slot,
  // ambil yang terakhir diubah, dan perbaiki pointer-nya.
  const slots = listGameCareerSlots().sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  for (const s of slots) {
    const candidate = loadGameCareer(s.slot);
    if (candidate) {
      game = candidate;
      setActiveGameCareer(candidate.slot);
      return {
        game,
        source: "slot",
        legacy: null,
        corruptSlots: repair.corrupt,
      };
    }
  }
  let legacy: CareerState | null = null;
  try {
    legacy = loadCareer();
  } catch {
    legacy = null;
  }
  return {
    game: null,
    source: legacy ? "legacy" : "none",
    legacy,
    corruptSlots: repair.corrupt,
  };
}

export function saveGameCareer(game: CareerGame): void {
  const saved: CareerGame = { ...game, updatedAt: new Date().toISOString() };
  const payload = JSON.stringify(saved);
  // Error kuota/penyimpanan DILEMPAR (bukan ditelan) — pemanggil wajib
  // menampilkannya ke pengguna.
  writeStrict(`${GAME_CAREER_PREFIX}${game.slot}`, payload);
  const summaries = listGameCareerSlots().filter((s) => s.slot !== game.slot);
  summaries.push(slotSummaryFor(saved));
  summaries.sort((a, b) => a.slot - b.slot);
  writeStrict(GAME_CAREER_SLOTS_KEY, JSON.stringify(summaries));
  write(GAME_CAREER_ACTIVE_KEY, String(game.slot));
  emitCareerChanged(game.slot);
}

export function loadGameCareer(slot: number): CareerGame | null {
  const raw = read(`${GAME_CAREER_PREFIX}${slot}`);
  if (!raw) return null;
  const parsed = parseGameCareerData(raw, slot);
  return parsed.ok ? parsed.game : null;
}

/** Alasan kerusakan satu slot (null bila slot kosong/valid). */
export function getGameCareerLoadError(slot: number): string | null {
  const raw = read(`${GAME_CAREER_PREFIX}${slot}`);
  if (!raw) return null;
  const parsed = parseGameCareerData(raw, slot);
  return parsed.ok ? null : parsed.reason;
}

export function loadActiveGameCareer(): CareerGame | null {
  const raw = read(GAME_CAREER_ACTIVE_KEY);
  const slot = raw ? Number(raw) : NaN;
  if (!Number.isInteger(slot)) return null;
  return loadGameCareer(slot);
}

export function setActiveGameCareer(slot: number): void {
  write(GAME_CAREER_ACTIVE_KEY, String(slot));
  emitCareerChanged(slot);
}

export function listGameCareerSlots(): GameCareerSlotSummary[] {
  const raw = read(GAME_CAREER_SLOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as GameCareerSlotSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deleteGameCareer(slot: number): void {
  remove(`${GAME_CAREER_PREFIX}${slot}`);
  write(
    GAME_CAREER_SLOTS_KEY,
    JSON.stringify(listGameCareerSlots().filter((s) => s.slot !== slot)),
  );
  const active = read(GAME_CAREER_ACTIVE_KEY);
  if (active === String(slot)) remove(GAME_CAREER_ACTIVE_KEY);
  emitCareerChanged(slot);
}

// ---------------------------------------------------------------------------
// Aksi game (murni — mengembalikan state baru; pemanggil yang menyimpan).
// ---------------------------------------------------------------------------

export function applyEffects(
  game: CareerGame,
  effects: InboxChoiceEffect,
): CareerGame {
  return {
    ...game,
    squadMorale: clamp(
      game.squadMorale + (effects.squadMorale ?? 0),
    ),
    boardConfidence: clamp(
      game.boardConfidence + (effects.boardConfidence ?? 0),
    ),
    supporterConfidence: clamp(
      game.supporterConfidence + (effects.supporterConfidence ?? 0),
    ),
    transferBudget: Math.max(
      0,
      game.transferBudget + (effects.transferBudget ?? 0),
    ),
  };
}

/**
 * Terapkan pilihan respons pada satu berita inbox. Efek benar-benar
 * mengubah state (moral/board/suporter/keuangan). Pilihan yang sudah
 * dijawab tidak bisa diulang. Tawaran pekerjaan yang diterima
 * menetapkan klub karier.
 */
export function applyInboxChoice(
  game: CareerGame,
  messageId: string,
  choiceId: string,
): CareerGame {
  const message = game.inbox.find((m) => m.id === messageId);
  if (!message || message.resolvedChoiceId) return game;
  const choice = message.choices?.find((c) => c.id === choiceId);
  if (!choice) return game;
  let next = applyEffects(game, choice.effects);
  if (choice.jobOffer) {
    next = {
      ...next,
      clubId: choice.jobOffer.clubId,
      clubName: choice.jobOffer.clubName,
      leagueName: choice.jobOffer.leagueName,
      objectives: [
        {
          id: "obj-league",
          text: `Target liga: ${choice.jobOffer.boardTarget}`,
          done: false,
        },
        ...next.objectives.slice(1),
      ],
      log: [
        ...next.log,
        {
          date: next.currentDate,
          text: `${next.manager.name} menerima tawaran ${choice.jobOffer.clubName}.`,
        },
      ],
    };
  }
  return {
    ...next,
    inbox: next.inbox.map((m) =>
      m.id === messageId
        ? {
            ...m,
            read: true,
            resolvedChoiceId: choice.id,
            resolvedText: choice.responseText,
          }
        : m,
    ),
    log: [
      ...next.log,
      {
        date: next.currentDate,
        text: `Respons inbox — ${message.title}: ${choice.label}.`,
      },
    ],
  };
}

export function markInboxRead(game: CareerGame, messageId: string): CareerGame {
  return {
    ...game,
    inbox: game.inbox.map((m) =>
      m.id === messageId ? { ...m, read: true } : m,
    ),
  };
}

export function markAllInboxRead(game: CareerGame): CareerGame {
  return { ...game, inbox: game.inbox.map((m) => ({ ...m, read: true })) };
}

// ---------------------------------------------------------------------------
// Rekrutmen (Wave B2-B — Recruitment Hub). Semua fungsi murni: mengembalikan
// state baru; pemanggil yang menyimpan via saveGameCareer.
// ---------------------------------------------------------------------------

export function defaultRecruitment(): CareerRecruitment {
  return { shortlist: [], negotiations: [], completed: [] };
}

export function getRecruitment(game: CareerGame): CareerRecruitment {
  return game.recruitment ?? defaultRecruitment();
}

/** Perbarui state rekrutmen (shortlist / negosiasi) tanpa menyentuh field lain. */
export function updateRecruitment(
  game: CareerGame,
  patch: Partial<CareerRecruitment>,
): CareerGame {
  return {
    ...game,
    recruitment: { ...getRecruitment(game), ...patch },
  };
}

/**
 * Finalisasi transfer yang sudah sepakat: potong anggaran transfer + gaji
 * tahunan dari wageBudget, catat di log + inbox, simpan pemain ke daftar
 * "Direkrut musim ini". Rekrutan digabungkan ke skuad laga (buildSquads di
 * /play/career, loadData di CareerHubRoute, effectiveSquad di CareerHub) —
 * bukan hanya tampil di daftar rekrutan. Menolak keras (throw) bila fee
 * melebihi anggaran transfer atau gaji melebihi anggaran gaji.
 */
export function finaliseTransfer(
  game: CareerGame,
  transfer: CompletedTransfer,
): CareerGame {
  const rec = getRecruitment(game);
  if (rec.completed.some((t) => t.playerId === transfer.playerId)) return game;
  if (transfer.fee > game.transferBudget) {
    throw new Error(
      `Biaya transfer ${transfer.fee.toLocaleString("id-ID")} EUR melebihi anggaran transfer tersisa ${game.transferBudget.toLocaleString("id-ID")} EUR.`,
    );
  }
  if (transfer.wage > game.wageBudget) {
    throw new Error(
      `Gaji ${transfer.wage.toLocaleString("id-ID")} EUR/tahun melebihi anggaran gaji tersisa ${game.wageBudget.toLocaleString("id-ID")} EUR/tahun.`,
    );
  }
  return {
    ...game,
    transferBudget: game.transferBudget - transfer.fee,
    wageBudget: game.wageBudget - transfer.wage,
    recruitment: {
      ...rec,
      completed: [...rec.completed, transfer],
      shortlist: rec.shortlist.filter((id) => id !== transfer.playerId),
      negotiations: rec.negotiations.map((n) =>
        n.playerId === transfer.playerId
          ? { ...n, stage: "selesai" as const, finalFee: transfer.fee }
          : n,
      ),
    },
    inbox: [
      {
        id: `inbox-transfer-${Date.now().toString(36)}`,
        category: "Transfer",
        title: `RESMI: ${transfer.playerName} bergabung dengan ${game.clubName ?? "klubmu"}`,
        body: `Transfer ${transfer.playerName} (${transfer.playerDetail}) selesai dengan biaya ${transfer.fee.toLocaleString("id-ID")} EUR dan gaji ${transfer.wage.toLocaleString("id-ID")} EUR/tahun. Nilai transfer adalah estimasi game dari database 2026/27. Pemain tercatat di daftar rekrutan musim ini.`,
        date: game.currentDate,
        read: false,
        source: "simulated",
      },
      ...game.inbox,
    ],
    log: [
      ...game.log,
      {
        date: game.currentDate,
        text: `Transfer masuk: ${transfer.playerName} (${transfer.playerDetail}) — ${transfer.fee.toLocaleString("id-ID")} EUR.`,
      },
    ],
  };
}

/**
 * Maju tanggal dalam game. Setiap hari menghasilkan 1 event inbox
 * (SIMULASI, deterministik dari id + tanggal) agar dunia terasa hidup.
 * `opts.addDailyEvents: false` = lompat langsung ke tanggal tujuan tanpa
 * membanjiri inbox (dipakai Continue "maju ke hari pertandingan", F4);
 * tetap dicatat satu baris log.
 */
export function advanceDate(
  game: CareerGame,
  days = 1,
  opts?: { addDailyEvents?: boolean },
): CareerGame {
  const addDailyEvents = opts?.addDailyEvents ?? true;
  if (!addDailyEvents && days > 0) {
    const date = addDays(game.currentDate, days);
    return {
      ...game,
      currentDate: date,
      log: [
        ...game.log,
        { date, text: `Maju ke ${formatGameDate(date)} (hari pertandingan).` },
      ],
    };
  }
  let next: CareerGame = { ...game };
  for (let i = 0; i < days; i++) {
    const date = addDays(next.currentDate, 1);
    const event = dailyEvent(next, date);
    next = {
      ...next,
      currentDate: date,
      inbox: [event, ...next.inbox],
      log: [...next.log, { date, text: `Hari berlalu — ${formatGameDate(date)}.` }],
    };
  }
  return next;
}

/**
 * Catat hasil laga nyata ke karier (F4). Idempotent per fixtureId:
 * hasil yang sama tidak dihitung dua kali; `matchesPlayed` hanya naik
 * untuk fixture baru. Mengembalikan state baru (pemanggil menyimpan).
 */
export function recordMatchResult(
  game: CareerGame,
  result: CareerMatchResult,
): CareerGame {
  if (game.results.some((r) => r.fixtureId === result.fixtureId)) {
    return game;
  }
  return {
    ...game,
    results: [...game.results, result],
    matchesPlayed: game.matchesPlayed + 1,
    log: [
      ...game.log,
      {
        date: result.date,
        text: `Laga dimainkan: ${result.homeGoals}–${result.awayGoals} (fixture ${result.fixtureId}).`,
      },
    ],
  };
}

/** Jumlah hari dari tanggal game saat ini ke tanggal tujuan (>= 0). */
export function daysUntil(currentDate: string, targetDate: string): number {
  const a = parseIsoDateUtc(currentDate).getTime();
  const b = parseIsoDateUtc(targetDate).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

// ---------------------------------------------------------------------------
// Simulasi deterministik liga lain (label SIMULASI di UI).
// ---------------------------------------------------------------------------

export interface LeagueTableRow {
  clubId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

/**
 * Klasemen awal musim yang disimulasikan deterministik dari seed klub.
 * BUKAN hasil nyata — UI wajib melabeli SIMULASI. Dipakai agar hub bisa
 * menampilkan posisi liga sebelum ada laga yang dimainkan.
 *
 * DEPRECATED (INTEGRATE-A, F4): hub kini memakai `computeLeagueTable`
 * dari `src/lib/game/fixtures.ts` (klasemen dari 0 + hasil nyata).
 * Fungsi ini dipertahankan hanya demi kompatibilitas test lama — JANGAN
 * dipakai layar baru.
 */
export function generateLeagueTable(
  clubId: string,
  clubs: { id: string; name: string }[],
  playedRounds = 5,
): LeagueTableRow[] {
  const rows: LeagueTableRow[] = clubs.map((club) => {
    const rnd = seededRandom(hashString(`${clubId}|table|${club.id}`));
    let won = 0;
    let drawn = 0;
    let lost = 0;
    let gf = 0;
    let ga = 0;
    for (let r = 0; r < playedRounds; r++) {
      const x = rnd();
      gf += Math.floor(rnd() * 3);
      ga += Math.floor(rnd() * 3);
      if (x < 0.42) won += 1;
      else if (x < 0.68) drawn += 1;
      else lost += 1;
    }
    return {
      clubId: club.id,
      name: club.name,
      played: playedRounds,
      won,
      drawn,
      lost,
      goalsFor: gf,
      goalsAgainst: ga,
      points: won * 3 + drawn,
    };
  });
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      a.name.localeCompare(b.name),
  );
  return rows;
}

/**
 * Lawan berikutnya (deterministik dari tanggal + klub) — jadwal SIMULASI.
 * DEPRECATED (INTEGRATE-A, F4): pakai `nextFixture` dari
 * `src/lib/game/fixtures.ts`. Dipertahankan hanya demi kompatibilitas.
 */
export function pickNextOpponent(
  clubId: string,
  date: string,
  clubs: { id: string; name: string }[],
): { id: string; name: string } | null {
  const others = clubs.filter((c) => c.id !== clubId);
  if (others.length === 0) return null;
  const rnd = seededRandom(hashString(`${clubId}|fixture|${date}`));
  return others[Math.floor(rnd() * others.length)];
}
