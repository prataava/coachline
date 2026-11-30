// COACHLINE — AI Opponent: tipe bersama (Gelombang 2, agen AI-OPPONENT).
//
// Modul ini MILIK agen AI-OPPONENT (src/lib/engine/ai/*). Ia mengonsumsi
// API publik engine live (src/lib/engine/live/types.ts) dan TIDAK
// mengubah file di src/lib/engine/live/*.
//
// Aturan data: nama/klub/pemain berasal dari DB COACHLINE (riset manual
// musim 2026/27). Filosofi klub yang disimpulkan dari gaya bermain umum
// (bukan dari data resmi klub) WAJIB dilabel "estimasi game" di UI —
// lihat `ClubPhilosophy.source`.

import type {
  CoachCommand,
  Difficulty,
  MatchEvent,
  MatchState,
  PlayerState,
  Tactics,
  TeamIndex,
} from "../live/types";

export type {
  CoachCommand,
  Difficulty,
  MatchEvent,
  MatchState,
  PlayerState,
  Tactics,
  TeamIndex,
};

// ---------------------------------------------------------------------------
// Filosofi lawan (spec §3 — 7 tipe)
// ---------------------------------------------------------------------------

export type PhilosophyId =
  | "possession"
  | "high-pressing"
  | "counter-attack"
  | "low-block"
  | "direct"
  | "positional-play"
  | "high-line";

export const PHILOSOPHY_IDS: PhilosophyId[] = [
  "possession",
  "high-pressing",
  "counter-attack",
  "low-block",
  "direct",
  "positional-play",
  "high-line",
];

/** Gaya build-up — dipakai scouting + narasi (bukan parameter engine). */
export type BuildUpStyle = "short" | "mixed" | "long";

export interface Philosophy {
  id: PhilosophyId;
  /** Nama Indonesia. */
  name: string;
  /** Nama Inggris (istilah umum sepak bola). */
  nameEn: string;
  shortDescription: string;
  /** Parameter taktik konkret untuk engine (Tactics kanonis). */
  tactics: Tactics;
  buildUp: BuildUpStyle;
  gkDistribution: BuildUpStyle;
  /** Ciri yang terlihat di lapangan. */
  traits: string[];
  /** Kekuatan khas filosofi ini. */
  strengths: string[];
  /** Kelemahan khas filosofi ini (untuk counter-taktik). */
  weaknesses: string[];
  inPossession: string;
  outOfPossession: string;
}

// ---------------------------------------------------------------------------
// Pemetaan klub -> filosofi
// ---------------------------------------------------------------------------

export type PhilosophySource = "riset" | "estimasi";

export interface ClubPhilosophy {
  philosophy: Philosophy;
  /** "riset" = gaya bermain klub ini dikenal luas; "estimasi" = simpulan
   *  dari reputasi/liga — UI WAJIB menampilkan label "Estimasi game". */
  source: PhilosophySource;
  /** "tinggi" | "sedang" | "rendah" — keyakinan pemetaan. */
  confidence: "tinggi" | "sedang" | "rendah";
  /** Catatan singkat alasan (mis. pelatih/gaya umum). */
  note: string;
}

// ---------------------------------------------------------------------------
// Difficulty — modifier AI (BUKAN boost statistik pemain)
// ---------------------------------------------------------------------------

export interface AIModifiers {
  difficulty: Difficulty;
  /** Interval antar keputusan AI lawan (detik). Sama dengan
   *  DifficultyParams.reaction di engine (ai-teammate.ts). */
  reactionSeconds: number;
  /** Error posisi target (meter). Sama dengan DifficultyParams.error. */
  positioningErrorMeters: number;
  /** Noise skor keputusan 0..1 (0 = selalu pilih aksi terbaik).
   *  Sama dengan DifficultyParams.noise. */
  decisionNoise: number;
  /** Kualitas keputusan 0..1 = 1 - decisionNoise. */
  decisionQuality: number;
  /** Koordinasi pressing 0..1: seberapa sinkron 1–2 presser mengejar
   *  pembawa bola (0 = press sendiri-sendiri / terlambat, 1 = jebakan
   *  pressing terkoordinasi). */
  pressingCoordination: number;
  /** Bonus radius pressing (meter). Sama dengan
   *  DifficultyParams.pressBonus. */
  pressingRadiusBonusMeters: number;
  /** Delay reaksi kiper lawan terhadap tembakan (detik). Sama dengan
   *  DifficultyParams.gkReaction. */
  gkReactionSeconds: number;
  /** Antisipasi 0..1: membaca umpan / gerakan lawan sebelum terjadi. */
  anticipation: number;
  /** Selera risiko 0..1: keberanian operan terobosan, garis naik,
   *  dan tweak menyerang saat tertinggal. */
  riskAppetite: number;
  /** Interval minimum antar adaptasi taktik (menit pertandingan).
   *  Makin sulit makin cepat lawan membaca dan merespons laga. */
  adaptationIntervalMinutes: number;
  /** Agresivitas pergantian 0..1: seberapa cepat pelatih AI menarik
   *  pemain kelelahan / mengubah laga dari bangku cadangan. */
  substitutionAggression: number;
}

// ---------------------------------------------------------------------------
// Adaptasi in-match
// ---------------------------------------------------------------------------

export type AdaptationTrigger =
  | "kickoff"
  | "interval"
  | "goal"
  | "red-card"
  | "halftime";

export interface BenchOption {
  id: string;
  position: string;
  /** 0–100. */
  stamina: number;
  /** Estimasi game. */
  overall: number;
}

export interface MatchContext {
  /** Tim lawan (AI). Default 1 (away). */
  opponentTeam?: TeamIndex;
  /** Tim kita (manusia). Default 0 (home). */
  ourTeam?: TeamIndex;
  /** ID formasi kita, mis. "4-4-2" (dari getFormation). */
  ourFormation: string;
  /** Pemicu evaluasi adaptasi ini. */
  trigger: AdaptationTrigger;
  /** Menit pertandingan saat adaptasi terakhir dilakukan (null = belum
   *  pernah). Dipakai rate-limit interval. */
  lastAdaptationMinute: number | null;
  /** Bangku cadangan lawan (bila tersedia) — tanpa ini AI tidak
   *  mengeluarkan perintah substitution. */
  opponentBench?: BenchOption[];
}

export type WeaknessKind =
  | "exposed-flank"
  | "high-fullbacks"
  | "midfield-outnumbered"
  | "tired-flank"
  | "no-defensive-midfielder"
  | "man-down"
  | "yellow-card-risk";

export interface Weakness {
  id: string;
  kind: WeaknessKind;
  /** 1 = ringan, 2 = sedang, 3 = parah. */
  severity: 1 | 2 | 3;
  zone: "left" | "right" | "centre" | "both";
  description: string;
  /** Saran counter yang dieksekusi AI (atau disarankan ke pelatih kita). */
  counter: string;
}

// ---------------------------------------------------------------------------
// Scouting pra-pertandingan
// ---------------------------------------------------------------------------

export interface ScoutKeyPlayer {
  id: string;
  name: string;
  position: string;
  detail: string;
  /** Estimasi game. */
  overall: number;
  /** Catatan dari atribut estimasi (mis. "cepat, bahaya di ruang kosong"). */
  note: string;
}

export interface SquadComparison {
  /** Rata-rata overall skuad (estimasi game). */
  avgOverall: number;
  attackAvg: number;
  midfieldAvg: number;
  defenseAvg: number;
  /** Overall kiper utama (estimasi game). */
  gkOverall: number;
  strongestFlank: "left" | "right" | "balanced";
  /** 0–100 ancaman bola mati (dari heading penyerang + setPieces). */
  setPieceThreat: number;
}

export interface ScoutReport {
  homeClubId: string;
  homeClubName: string;
  awayClubId: string;
  awayClubName: string;
  /** Klub yang di-scout = tim tandang (lawan). */
  opponentClubId: string;
  opponentClubName: string;
  opponentPhilosophy: Philosophy;
  /** "riset" | "estimasi" — lihat ClubPhilosophy. */
  opponentPhilosophySource: PhilosophySource;
  /** Formasi perkiraan lawan (dari filosofi). Estimasi game. */
  opponentFormation: string;
  keyPlayers: ScoutKeyPlayer[];
  strengths: string[];
  weaknesses: string[];
  /** Pola permainan yang teramati/diperkirakan (estimasi game). */
  patterns: string[];
  /** Saran counter-taktik untuk tim kita. */
  counterTactics: string[];
  squadComparison: SquadComparison;
  /** true bila ada bagian laporan yang merupakan estimasi game. */
  estimated: boolean;
  generatedAt: string;
}
