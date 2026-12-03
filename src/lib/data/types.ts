// COACHLINE — tipe data bersama (kontrak antar modul).
// Atribut pemain 1–99 adalah ESTIMASI GAME, bukan data resmi — UI wajib
// melabelinya demikian. Fakta (nama, posisi, klub, nomor, kewarganegaraan,
// tanggal lahir) berasal dari riset manual musim 2026/27 dengan provenance
// tercatat; yang belum terverifikasi ditandai isSimulated = true.

export type PositionCode = "GK" | "DF" | "MF" | "FW";

export interface DataProvenance {
  /** Nama sumber, mis. "Wikipedia — 2026–27 Arsenal F.C. season" atau "SIMULASI". */
  source: string;
  sourceUrl?: string;
  /** Tanggal verifikasi, YYYY-MM-DD. */
  asOf?: string;
  /** true = data sampel/fiktif, wajib ditandai SIMULASI di UI. */
  isSimulated: boolean;
}

export interface PlayerAttributes {
  // Teknis (estimasi game)
  passing: number;
  shortPassing: number;
  longPassing: number;
  vision: number;
  ballControl: number;
  dribbling: number;
  finishing: number;
  firstTouch: number;
  crossing: number;
  heading: number;
  tackling: number;
  marking: number;
  positioning: number;
  shooting: number;
  setPieces: number;
  // Fisik (estimasi game)
  pace: number;
  acceleration: number;
  sprintSpeed: number;
  stamina: number;
  strength: number;
  agility: number;
  balance: number;
  jumping: number;
  naturalFitness: number;
  // Mental (estimasi game)
  leadership: number;
  decisions: number;
  concentration: number;
  composure: number;
  anticipation: number;
  workRate: number;
  teamwork: number;
  determination: number;
  aggression: number;
  professionalism: number;
  // Kiper (estimasi game, opsional)
  reflexes?: number;
  handling?: number;
  diving?: number;
  oneOnOne?: number;
  aerialAbility?: number;
  distribution?: number;
  communication?: number;
}

export interface Player {
  id: string;
  name: string;
  clubId: string | null;
  leagueId: string | null;
  position: PositionCode;
  /** Detail posisi, mis. "CB", "LB", "CDM", "CAM", "LW", "ST". */
  detail: string;
  number: number | null;
  nationality: string;
  dob: string | null;
  age: number | null;
  /** Estimasi game. */
  overall: number;
  /** Estimasi game. */
  potential: number;
  /** Estimasi game. */
  attributes: PlayerAttributes;
  /** 0–100, berubah lewat latihan/pertandingan. */
  fitness: number;
  /** 0–100. */
  morale: number;
  /** 0–100, ketajaman bertanding. */
  sharpness: number;
  /** Estimasi game (EUR). */
  marketValue: number;
  /** Estimasi game (EUR/tahun). */
  salary: number;
  provenance: DataProvenance;
}

export interface Club {
  id: string;
  name: string;
  leagueId: string;
  country: string;
  stadium: string;
  reputation: number;
  /** 0–100 kondisi finansial (game). */
  finances: number;
  /** 0–100 fasilitas latihan (game). */
  facilities: number;
  /** Target manajemen musim ini (game). */
  boardTarget: string;
  /** Rival utama. */
  rival: string;
  provenance: DataProvenance;
}

export interface League {
  id: string;
  name: string;
  country: string;
  season: string;
  tier: number;
  provenance: DataProvenance;
}

export interface PlayerDatabase {
  leagues: League[];
  clubs: Club[];
  players: Player[];
}

/**
 * Ringkasan pemain TANPA atribut lengkap — dipakai Database Pemain
 * (pencarian/filter/sort + PlayerCard) agar halaman itu cukup memuat
 * public/data/players-index.json (~1–2 MB) dan bukan seluruh database.
 * Player lengkap (dengan attributes) selalu assignable ke PlayerSummary.
 */
export interface PlayerSummary {
  id: string;
  name: string;
  clubId: string | null;
  leagueId: string | null;
  position: PositionCode;
  /** Detail posisi, mis. "CB", "LB", "CDM", "CAM", "LW", "ST". */
  detail: string;
  number: number | null;
  nationality: string;
  dob: string | null;
  age: number | null;
  /** Estimasi game. */
  overall: number;
  /** Estimasi game. */
  potential: number;
  /** Estimasi game (EUR). */
  marketValue: number;
  /** Estimasi game (EUR/tahun). */
  salary: number;
  provenance: DataProvenance;
}

export type LeadershipStyle =
  | "Motivator"
  | "Taktisi"
  | "Disiplin"
  | "Pengembang Muda"
  | "Manajer Pemain";

export type PhilosophyId =
  | "possession"
  | "tiki-taka"
  | "gegenpressing"
  | "high-press"
  | "counter-attack"
  | "direct"
  | "positional-play"
  | "low-block"
  | "mid-block"
  | "vertical-tiki-taka"
  | "custom";

export type LicenseLevel =
  | "Tanpa Lisensi"
  | "Lisensi C"
  | "Lisensi B"
  | "Lisensi A"
  | "Lisensi Pro";

export type OutfitId =
  | "formal"
  | "training"
  | "tracksuit"
  | "polo"
  | "matchday"
  | "winter";

export interface Manager {
  name: string;
  age: number;
  nationality: string;
  gender: "Pria" | "Wanita";
  leadership: LeadershipStyle;
  philosophy: PhilosophyId;
  experience: string;
  license: LicenseLevel;
  reputation: number;
  outfit: OutfitId;
  languages: string[];
  /** Opsi avatar: warna kulit, gaya rambut, warna rambut. */
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  heightCm: number;
  build: "Atletis" | "Rata-rata" | "Kurus" | "Besar";
  /**
   * Foto pelatih yang diunggah user sendiri (opsional): data-URL JPEG hasil
   * downscale (maks 512 px), disimpan di dalam payload karier localStorage
   * — TIDAK diunggah ke server. null/kosong = tidak ada foto → pakai avatar
   * prosedural 3D (label jujur "gambar game — bukan foto asli").
   */
  avatarPhoto?: string | null;
}

/** Satu slot di lapangan: koordinat 0–100 (x = kiri→kanan, y = belakang→depan). */
export interface FormationSlot {
  x: number;
  y: number;
  position: PositionCode;
  detail: string;
}

export interface Formation {
  id: string;
  name: string;
  /** 11 slot (1 GK + 10). */
  slots: FormationSlot[];
}

export type RoleId = string;

export interface TeamInstructions {
  inPossession: {
    width: "Sempit" | "Sedang" | "Lebar";
    tempo: "Lambat" | "Sedang" | "Cepat" | "Sangat Cepat";
    passingDirectness: "Pendek" | "Campuran" | "Langsung";
    buildUp: "Dari Belakang" | "Campuran" | "Panjang";
    workBallIntoBox: boolean;
    earlyCrosses: boolean;
  };
  inTransition: {
    counterPress: boolean;
    counterAttack: boolean;
    regroup: boolean;
    gkDistribution: "Pendek" | "Campuran" | "Panjang";
  };
  outOfPossession: {
    defensiveLine: "Rendah" | "Sedang" | "Tinggi" | "Sangat Tinggi";
    lineOfEngagement: "Rendah" | "Sedang" | "Tinggi";
    pressingIntensity: "Rendah" | "Sedang" | "Tinggi" | "Ekstrem";
    offsideTrap: boolean;
    tackling: "Hati-hati" | "Normal" | "Agresif";
  };
}

export interface Tactic {
  id: string;
  name: string;
  formationId: string;
  /** Slot custom (bila formasi diubah dari bawaan). */
  customSlots?: FormationSlot[];
  /** Role per indeks slot (0–10). */
  roles: Record<number, RoleId>;
  /** Instruksi individu per ID pemain. */
  individualInstructions: Record<string, string[]>;
  teamInstructions: TeamInstructions;
}

export type TrainingCategory =
  | "technical"
  | "tactical"
  | "physical"
  | "specialized"
  | "recovery";

export interface TrainingSession {
  id: string;
  category: TrainingCategory;
  /** Fokus, mis. "Passing", "Pressing", "Endurance", "Finishing". */
  focus: string;
  /** 1 = ringan, 2 = sedang, 3 = berat. */
  intensity: 1 | 2 | 3;
  durationMin: number;
}

export type WeekDay =
  | "Senin"
  | "Selasa"
  | "Rabu"
  | "Kamis"
  | "Jumat"
  | "Sabtu"
  | "Minggu";

export type TrainingSchedule = Record<WeekDay, TrainingSession[]>;

export interface PlayerDevelopmentState {
  fitness: number;
  morale: number;
  sharpness: number;
  /** 0–100 kelelahan (training engine). */
  fatigue?: number;
  /** Sisa minggu cedera; 0/undefined = fit. */
  injuryWeeksLeft?: number;
  /** Kenaikan atribut kumulatif dari latihan (estimasi game). */
  attributeGains?: Partial<Record<keyof PlayerAttributes, number>>;
}

export interface Contract {
  clubId: string;
  salaryPerYear: number;
  durationYears: number;
  leagueTarget: string;
  cupTarget: string;
  youthTarget: string;
  bonus: string;
  releaseClause: string;
}

/**
 * Satu baris klasemen liga karier (Phase 2, settlement).
 * CATATAN JUJUR: klasemen ini hanya mencakup pertandingan yang MANAJER
 * mainkan/simulasikan sendiri — laga antar klub AI lain tidak
 * disimulasikan, jadi tabel ini parsial sampai seluruh jadwal dimainkan.
 */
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

/** Statistik pemain selama satu musim karier (Phase 2, settlement). */
export interface PlayerSeasonStats {
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
}

export interface CareerState {
  manager: Manager;
  contract: Contract;
  season: string;
  /** ID pemain starter per indeks slot formasi (0–10). */
  lineup: Record<number, string | null>;
  /** ID pemain cadangan. */
  bench: string[];
  tactics: Tactic[];
  activeTacticId: string | null;
  trainingSchedule: TrainingSchedule;
  /** Perkembangan pemain: kondisi + kenaikan atribut per ID pemain. */
  playerDevelopment: Record<string, PlayerDevelopmentState>;
  /** Minggu berjalan (1–52). */
  week: number;
  /** Log kejadian karier. */
  log: { week: number; text: string }[];
  // --- Phase 2: hasil pertandingan yang sudah di-settlement (spec §9).
  // Semua opsional & aditif: career Phase 1 tanpa field ini tetap valid.
  /** matchId yang SUDAH masuk klasemen/statistik (idempotency ledger). */
  settledMatchIds?: string[];
  /** matchId yang gol/assist-nya sudah diterapkan (ledger terpisah). */
  scorerSettledMatchIds?: string[];
  /** Klasemen liga karier per clubId (parsial — hanya laga yang dimainkan). */
  leagueTable?: Record<string, LeagueTableRow>;
  /** Statistik musim per ID pemain. */
  playerSeasonStats?: Record<string, PlayerSeasonStats>;
  /** 0–100 kepercayaan board (game). */
  boardConfidence?: number;
}

export interface SaveSlotData {
  slot: number;
  label: string;
  savedAt: string;
  career: CareerState;
}
