// COACHLINE — AI Opponent: difficulty scaling (spec §2B + §3).
//
// Prinsip (sesuai spec): kesulitan mengubah REAKSI, ERROR POSISI,
// KUALITAS KEPUTUSAN, dan KOORDINASI PRESSING AI — BUKAN boost statistik
// pemain. Atribut pemain lawan tetap dari DB (estimasi game); yang
// berubah adalah seberapa cepat/tepat AI memakai atribut itu.
//
// Lima angka pertama di setiap baris SAMA PERSIS dengan tabel
// difficultyParams() di src/lib/engine/live/ai-teammate.ts (reaksi,
// error, noise, pressBonus, gkReaction) — supaya pemetaan ke engine
// bersifat mekanis (lihat README.md §Integrasi). Enam angka tambahan
// adalah dimensi AI yang belum dikonsumsi engine hari ini dan
// didokumentasikan sebagai hook Gelombang 3.
//
// Justifikasi per dimensi:
// - reactionSeconds: interval antar keputusan AI. Manusia bereaksi
//   ~0,2 dtk; pemula AI "berpikir" lebih lambat (0,55 dtk) sehingga
//   pemain manusia sempat memanfaatkan ruang.
// - positioningErrorMeters: error target posisi. Pemula berdiri 3,5 m
//   dari posisi ideal (ruang terbuka), legenda hampir sempurna (0,5 m).
// - decisionNoise: noise Gaussian pada skor aksi. Pemula sering memilih
//   aksi kedua-terbaik (operan aman padahal ada through pass); legenda
//   hampir selalu memilih aksi terbaik.
// - pressingCoordination: pressing butuh sinkronisasi 2 pemain +
//   menutup jalur umpan. Pemula press sendiri-sendiri dan terlambat;
//   legenda menjebak (trap) secara terkoordinasi.
// - anticipation: membaca umpan sebelum dilepas (intersepsi). Naik
//   bersama kesulitan karena ini murni "membaca permainan".
// - riskAppetite: keberanian mengambil risiko (terobosan, garis naik).
//   Pemula bermain aman; legenda berani — dan karena itu kadang bisa
//   dihukum balik (bukan sekadar "lebih kuat").
// - adaptationIntervalMinutes: seberapa sering pelatih AI mengevaluasi
//   ulang laga. Pemula butuh 15 menit untuk sadar tertinggal; legenda
//   merespons dalam 5 menit.
// - substitutionAggression: pemula jarang mengganti pemain lelah;
//   legenda menarik pemain yang stamina-nya drop lebih awal.

import type { Difficulty } from "../live/types";
import type { AIModifiers } from "./types";

export const DIFFICULTY_ORDER: Difficulty[] = [
  "beginner",
  "amateur",
  "semipro",
  "professional",
  "worldclass",
  "legendary",
];

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  amateur: "Amateur",
  semipro: "Semi-Pro",
  professional: "Professional",
  worldclass: "World Class",
  legendary: "Legendary",
};

const TABLE: Record<Difficulty, Omit<AIModifiers, "difficulty">> = {
  beginner: {
    reactionSeconds: 0.55,
    positioningErrorMeters: 3.5,
    decisionNoise: 0.5,
    decisionQuality: 0.5,
    pressingCoordination: 0.25,
    pressingRadiusBonusMeters: -2,
    gkReactionSeconds: 0.45,
    anticipation: 0.35,
    riskAppetite: 0.25,
    adaptationIntervalMinutes: 15,
    substitutionAggression: 0.3,
  },
  amateur: {
    reactionSeconds: 0.45,
    positioningErrorMeters: 2.8,
    decisionNoise: 0.4,
    decisionQuality: 0.6,
    pressingCoordination: 0.4,
    pressingRadiusBonusMeters: -1,
    gkReactionSeconds: 0.38,
    anticipation: 0.48,
    riskAppetite: 0.35,
    adaptationIntervalMinutes: 12,
    substitutionAggression: 0.45,
  },
  semipro: {
    reactionSeconds: 0.35,
    positioningErrorMeters: 2.0,
    decisionNoise: 0.3,
    decisionQuality: 0.7,
    pressingCoordination: 0.55,
    pressingRadiusBonusMeters: 0,
    gkReactionSeconds: 0.3,
    anticipation: 0.6,
    riskAppetite: 0.45,
    adaptationIntervalMinutes: 10,
    substitutionAggression: 0.55,
  },
  professional: {
    reactionSeconds: 0.25,
    positioningErrorMeters: 1.4,
    decisionNoise: 0.18,
    decisionQuality: 0.82,
    pressingCoordination: 0.7,
    pressingRadiusBonusMeters: 1,
    gkReactionSeconds: 0.22,
    anticipation: 0.72,
    riskAppetite: 0.55,
    adaptationIntervalMinutes: 8,
    substitutionAggression: 0.65,
  },
  worldclass: {
    reactionSeconds: 0.18,
    positioningErrorMeters: 0.9,
    decisionNoise: 0.1,
    decisionQuality: 0.9,
    pressingCoordination: 0.85,
    pressingRadiusBonusMeters: 2,
    gkReactionSeconds: 0.15,
    anticipation: 0.84,
    riskAppetite: 0.65,
    adaptationIntervalMinutes: 6,
    substitutionAggression: 0.8,
  },
  legendary: {
    reactionSeconds: 0.12,
    positioningErrorMeters: 0.5,
    decisionNoise: 0.05,
    decisionQuality: 0.95,
    pressingCoordination: 0.95,
    pressingRadiusBonusMeters: 3,
    gkReactionSeconds: 0.1,
    anticipation: 0.92,
    riskAppetite: 0.7,
    adaptationIntervalMinutes: 5,
    substitutionAggression: 0.9,
  },
};

/** Modifier AI untuk satu tingkat kesulitan (salinan baru tiap panggil). */
export function difficultyModifiers(difficulty: Difficulty): AIModifiers {
  return { difficulty, ...TABLE[difficulty] };
}

/**
 * Perbandingan dua tingkat kesulitan — dipakai UI/test untuk menunjukkan
 * bahwa Legendary vs Beginner berbeda secara TERUKUR (bukan label saja).
 */
export function difficultyDelta(
  from: Difficulty,
  to: Difficulty,
): {
  reactionSeconds: number;
  positioningErrorMeters: number;
  decisionQuality: number;
  pressingCoordination: number;
} {
  const a = TABLE[from];
  const b = TABLE[to];
  return {
    reactionSeconds: b.reactionSeconds - a.reactionSeconds,
    positioningErrorMeters: b.positioningErrorMeters - a.positioningErrorMeters,
    decisionQuality: b.decisionQuality - a.decisionQuality,
    pressingCoordination: b.pressingCoordination - a.pressingCoordination,
  };
}
