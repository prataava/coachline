// COACHLINE — Play Center: tipe kontrak + konstanta setup.
//
// PERUBAHAN (integrasi engine live, 30 Nov 2026): engine live
// (src/lib/engine/live/) SUDAH mendarat, jadi tipe kontrak bersama v1
// TIDAK LAGI di-mirror lokal — file ini me-re-export tipe kanonis dari
// @/lib/engine/live/types (milik agen ENGINE). Yang tersisa milik
// Play Center: konstanta setup (kesulitan/cuaca/durasi/stadion),
// MatchConfig Play Center (= MatchConfig engine + source/fixtureId),
// dan tipe hasil tersimpan.
//
// Lapangan kontrak: 105 x 68 meter, x [0,105], y [0,68].
// Home menyerang +x di babak pertama.

import type {
  Difficulty,
  MatchConfig as EngineMatchConfig,
  Weather,
} from "@/lib/engine/live/types";
import type { MatchDetail } from "@/lib/analysis/types";

export type {
  BallState,
  CoachCommand,
  CoachCommandType,
  Difficulty,
  DirectInput,
  LiveInput,
  LiveMatch,
  MatchEvent,
  MatchEventType,
  MatchPhase,
  MatchState,
  MatchStats,
  PlayerState,
  RecordedOpponentCommand,
  Tactics,
  TeamIndex,
  TeamSetup,
  Weather,
} from "@/lib/engine/live/types";

/** Mode bermain Play Center (sama dengan `mode` di MatchConfig engine). */
export type MatchMode = "coach" | "direct";

/**
 * Konfigurasi pertandingan Play Center: MatchConfig engine ditambah
 * asal pertandingan (untuk penyimpanan hasil + anti double-counting).
 */
export interface MatchConfig extends EngineMatchConfig {
  /** "quick" | "career" | "classic" | "draft" — asal pertandingan. */
  source: "quick" | "career" | "classic" | "draft";
  /** ID fixture career bila source = "career". */
  fixtureId?: string;
}

export const DIFFICULTIES: {
  id: Difficulty;
  label: string;
  description: string;
}[] = [
  {
    id: "beginner",
    label: "Beginner",
    description: "AI lawan lambat bereaksi dan jarang pressing. Untuk belajar dasar.",
  },
  {
    id: "amateur",
    label: "Amateur",
    description: "AI lawan sesekali pressing, masih banyak ruang. Untuk pemula.",
  },
  {
    id: "semipro",
    label: "Semi-Pro",
    description: "AI lawan menutup ruang dan menyerang terorganisir. Tantangan seimbang.",
  },
  {
    id: "professional",
    label: "Professional",
    description: "AI lawan membaca kelemahan formasi dan menyesuaikan strategi.",
  },
  {
    id: "worldclass",
    label: "World Class",
    description: "AI lawan pressing agresif, transisi cepat, jarang salah umpan.",
  },
  {
    id: "legendary",
    label: "Legendary",
    description: "AI lawan nyaris sempurna: antisipasi, posisi, dan keputusan kelas atas.",
  },
];

export const WEATHERS: {
  id: Weather;
  label: string;
  description: string;
}[] = [
  { id: "clear", label: "Cerah", description: "Langit bersih, kondisi ideal." },
  { id: "rain", label: "Hujan", description: "Lapangan licin, bola lebih cepat." },
  { id: "snow", label: "Salju", description: "Lapangan berat, tempo melambat." },
  { id: "wind", label: "Angin", description: "Bola panjang sulit diprediksi." },
];

/** Durasi pertandingan (total menit). 2×5 / 2×10 / 2×15 untuk demo, 2×45 penuh. */
export const DURATIONS: { minutes: number; label: string; note: string }[] = [
  { minutes: 10, label: "2 × 5 menit", note: "Demo cepat" },
  { minutes: 20, label: "2 × 10 menit", note: "Demo" },
  { minutes: 30, label: "2 × 15 menit", note: "Singkat" },
  { minutes: 90, label: "2 × 45 menit", note: "Durasi penuh" },
];

/** Stadion generik — tanpa aset/nama berlisensi. Stadion klub dipakai apa adanya dari DB. */
export const GENERIC_STADIUMS: string[] = [
  "Stadion Utama",
  "Arena Kota",
  "Stadion Nasional",
  "Arena Pesisir",
  "Stadion Latihan",
];

// --- Hasil pertandingan (tersimpan, anti double-counting) ---

export interface StoredMatchResult {
  matchId: string;
  source: "quick" | "career" | "classic" | "draft";
  /**
   * ID karier pemilik hasil ini (hanya bila source "career") — key slot
   * karier game (`coachline:game:career:<slot>`) atau key karier legacy
   * (`coachline:career`). Hasil lama TANPA field ini adalah legacy tak
   * ber-scope: TIDAK BOLEH memblokir fixture karier mana pun, karena
   * sumber kebenaran fixture karier adalah `game.results` karier itu
   * sendiri (atau ledger `settledMatchIds` untuk karier legacy).
   */
  careerId?: string;
  fixtureId?: string;
  /** ID klub kandang/tandang (Batch 1 ROOT — settlement game + legacy
   * memakainya bila fixtureId tidak bisa di-parse; opsional agar hasil
   * lama tetap valid). */
  homeClubId?: string;
  awayClubId?: string;
  /** Tanggal laga (YYYY-MM-DD) — bila kosong dipakai playedAt. */
  date?: string;
  homeName: string;
  awayName: string;
  score: [number, number];
  difficulty: Difficulty;
  durationMinutes: number;
  stadium: string;
  weather: Weather;
  mode: MatchMode;
  /** "live" = dari engine live; "simulated" = dari simulateMatch Phase 1. */
  engine: "live" | "simulated";
  playedAt: string;
  /**
   * Detail lengkap (MatchState final) — opsional, aditif Phase 2.
   * Diisi pemanggil bila MatchState final tersedia saat hasil disimpan
   * (match shell / halaman analisis setelah replay); tanpa ini laporan
   * analisis hanya menampilkan skor + catatan kejujuran sumber data.
   */
  detail?: MatchDetail;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function difficultyLabel(d: Difficulty): string {
  return DIFFICULTIES.find((x) => x.id === d)?.label ?? d;
}

export function weatherLabel(w: Weather): string {
  return WEATHERS.find((x) => x.id === w)?.label ?? w;
}
