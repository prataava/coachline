// COACHLINE — Football Legends Collection + Historical Squad Database.
// Tipe data (Gelombang 2A, agen LEGENDS).
//
// ATURAN DATA (spec §2–§4, §9):
// - Fakta historis (nama, posisi, negara, klub, prestasi + TAHUN) WAJIB
//   punya sumber per prestasi (field `source` + `sourceUrl`).
// - Atribut game (overall, attributes) adalah ESTIMASI GAME, bukan fakta —
//   UI wajib melabelinya demikian. Rating TIDAK PERNAH disajikan sebagai
//   data resmi.
// - Pemain historis TIDAK masuk skuad modern: ID memakai prefix `leg-`
//   (legenda) / `hist-` (pemain skuad historis non-legenda) sehingga tidak
//   pernah bertabrakan dengan ID pemain database modern.
// - Status verifikasi per record: verified / historical-unverified /
//   estimated (lihat VerificationStatus).

import type { PositionCode } from "../types";

export type VerificationStatus =
  | "verified"
  | "historical-unverified"
  | "estimated";

export type LegendCategory =
  | "all-time-greats"
  | "club-legends"
  | "national-legends"
  | "world-cup"
  | "ucl"
  | "ballon-dor"
  | "golden-boot"
  | "goalkeeper"
  | "defensive"
  | "midfield"
  | "striker"
  | "young-legends";

export const LEGEND_CATEGORIES: { id: LegendCategory; label: string }[] = [
  { id: "all-time-greats", label: "All-Time Greats" },
  { id: "club-legends", label: "Club Legends" },
  { id: "national-legends", label: "National Legends" },
  { id: "world-cup", label: "World Cup Legends" },
  { id: "ucl", label: "Champions League Legends" },
  { id: "ballon-dor", label: "Ballon d'Or Winners" },
  { id: "golden-boot", label: "Golden Boot Winners" },
  { id: "goalkeeper", label: "Goalkeeper Legends" },
  { id: "defensive", label: "Defensive Legends" },
  { id: "midfield", label: "Midfield Legends" },
  { id: "striker", label: "Striker Legends" },
  { id: "young-legends", label: "Young Legends" },
];

/** Satu prestasi dengan tahun + sumber. Tahun WAJIB ada (string berisi tahun 4 digit). */
export interface Achievement {
  /** Mis. "Piala Dunia FIFA". */
  title: string;
  /** Tahun, mis. "1970" atau "1958, 1962, 1970". */
  year: string;
  /** Nama sumber, mis. "Wikipedia — Pelé". */
  source: string;
  sourceUrl: string;
}

export interface Legend {
  /** ID stabil (tanpa prefix; prefix `leg-` ditambah saat dipetakan ke Player). */
  id: string;
  name: string;
  fullName?: string;
  position: PositionCode;
  /** Detail posisi, mis. "ST", "CAM", "CB", "GK". */
  detail: string;
  country: string;
  /** Kode ISO 2 huruf untuk bendera/label. */
  countryCode: string;
  /** Rentang karier, mis. "1958–1977". */
  era: string;
  birthYear: number;
  /** Tahun puncak karier (untuk estimasi umur saat atribut dihitung). */
  peakYear: number;
  mainClub: string;
  clubs: string[];
  categories: LegendCategory[];
  /**
   * Overall ESTIMASI GAME (bukan data resmi). Dipakai engine + UI dengan
   * label "Estimasi game" yang jelas.
   */
  overall: number;
  /** 1–2 kalimat ringkas (fakta umum, bukan statistik karangan). */
  bio: string;
  /**
   * Foto asli berlisensi (path lokal di public/legends, BUKAN hotlink).
   * Hanya diisi bila foto terverifikasi lisensinya di Wikimedia Commons
   * (domain publik / CC). Bila kosong, kartu memakai avatar prosedural
   * (siluet) — JANGAN pernah pasang foto tanpa lisensi terverifikasi.
   */
  photoUrl?: string;
  /** Kredit foto, mis. "Bryan Berlin / WikiPortraits — CC BY-SA 4.0". */
  photoCredit?: string;
  /** Lisensi foto, mis. "CC BY-SA 4.0" atau "Domain publik". */
  photoLicense?: string;
  achievements: Achievement[];
  verification: VerificationStatus;
}

/** Satu pemain dalam skuad historis. Urutan = urutan slot formasi (XI dulu, lalu cadangan). */
export interface SquadPlayer {
  /** Bila pemain ini ada di koleksi legenda, rujuk ID-nya (tanpa prefix `leg-`). */
  legendId?: string;
  name: string;
  position: PositionCode;
  detail: string;
  number: number | null;
  captain?: boolean;
}

export interface HistoricalSquad {
  /** ID stabil, mis. "man-utd-1998-99". */
  id: string;
  /** Nama tampil, mis. "Manchester United 1998/99 — Treble". */
  name: string;
  team: string;
  kind: "club" | "national";
  season: string;
  coach: string;
  /** ID formasi engine (harus ada di FORMATIONS). */
  formation: string;
  /** Bentuk historis bila berbeda dari formasi engine, mis. "4-2-4". */
  historicalFormation?: string;
  competition: string;
  stadium?: string;
  honours: Achievement[];
  /** XI (11 pertama, urutan slot formasi) + cadangan. Minimal 14 pemain. */
  players: SquadPlayer[];
  /** Sumber arsip skuad (teamsheet / halaman resmi / arsip). */
  sources: { label: string; url: string }[];
  verification: VerificationStatus;
}
