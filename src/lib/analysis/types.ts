// COACHLINE — Analysis: tipe bersama laporan pasca-pertandingan & Data Hub.
//
// MatchDetail adalah snapshot LENGKAP keadaan akhir pertandingan live
// (MatchState engine: events + stats + posisi akhir pemain). Disimpan
// per matchId di localStorage (lihat src/lib/play/match-store.ts) agar
// laporan /analysis/match/[id] dan Data Hub bisa dibuka kapan saja
// tanpa mengulang pertandingan.
//
// SUMBER DETAIL (jujur, ditampilkan di UI):
// - "stored": ditangkap saat pertandingan selesai (match shell menyimpan
//   MatchState final bersama hasil). Sumber paling tepercaya.
// - "replay": direkonstruksi deterministik dari konfigurasi tersimpan
//   (seed sama + input sama = state sama — teruji di
//   tests/unit/analysis-settlement.test.ts). Valid untuk Coach Mode
//   TANPA perintah pelatih/input langsung selama laga; skor replay
//   DIVERIFIKASI terhadap skor tersimpan — bila berbeda, replay
//   ditolak dan laporan menampilkan skor tersimpan + peringatan.
// - "simulated": hasil simulasi engine Phase 1 — TIDAK punya event log
//   live, jadi laporan hanya menampilkan skor + catatan ini.
// - "score-only": tidak ada detail maupun konfigurasi — hanya skor.

import type { MatchState, ShootoutKick } from "@/lib/engine/live/types";

export type MatchDetailSource = "stored" | "replay" | "simulated" | "score-only";

export interface MatchDetail {
  matchId: string;
  /** Dari mana detail ini berasal (lihat catatan di atas). */
  source: MatchDetailSource;
  /** Snapshot keadaan akhir engine live. */
  state: MatchState;
  /** ISO timestamp kapan detail ditangkap/direkonstruksi. */
  capturedAt: string;
  /**
   * Skor adu penalti terpisah (Batch B4): skor penalti [home, away] +
   * daftar tendangan. Skor agregat `state.score` SUDAH mencakup gol
   * penalti, jadi skor regulasi = state.score − shootout.score; riwayat
   * bisa menampilkannya sebagai "1-1 (pen. 4-3)". Hanya ada bila laga
   * sampai adu penalti; tanpa ini laporan hanya bisa menampilkan skor
   * agregat. Settlement tetap memakai pemenang dari skor agregat.
   */
  shootout?: {
    score: [number, number];
    kicks: ShootoutKick[];
  };
  /**
   * true bila skor hasil replay sama persis dengan skor tersimpan
   * (hanya relevan untuk source "replay").
   */
  replayVerified?: boolean;
}
