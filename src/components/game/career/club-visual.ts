// COACHLINE Wave B2-B — visual helpers karier (FM VIDEO REBUILD).
// Warna crest original (deterministik dari nama klub — BUKAN crest resmi
// klub mana pun) + kode negara untuk FlagChip + warna topik inbox.
// Crest resmi tidak dipakai: lisensi belum terverifikasi (lihat
// src/lib/data/identity/club-registry.ts — semua "unknown").
"use client";

import type { InboxCategory } from "@/lib/game/career-store";

/** Nama negara (Indonesia) → kode ISO untuk FlagChip. */
export const COUNTRY_CODES: Record<string, string> = {
  Indonesia: "ID",
  Inggris: "GB",
  Spanyol: "ES",
  Jerman: "DE",
  Italia: "IT",
  Prancis: "FR",
  Belanda: "NL",
  Portugal: "PT",
  Brasil: "BR",
  Argentina: "AR",
  Jepang: "JP",
  "Korea Selatan": "KR",
  "Arab Saudi": "SA",
  "Amerika Serikat": "US",
  Turki: "TR",
  Kroasia: "HR",
};

export function countryCodeFor(country: string): string {
  return COUNTRY_CODES[country] ?? country.slice(0, 2).toUpperCase();
}

/** Pasangan warna crest original per klub — stabil per nama (hash). */
const CREST_PALETTE: Array<{
  primary: string;
  secondary: string;
  shape: "shield" | "circle" | "diamond" | "hexagon";
  pattern: "solid" | "stripes" | "halves" | "chevron";
}> = [
  { primary: "#c8102e", secondary: "#ffffff", shape: "shield", pattern: "solid" },
  { primary: "#034694", secondary: "#ffffff", shape: "shield", pattern: "stripes" },
  { primary: "#6c1d45", secondary: "#f6c343", shape: "shield", pattern: "halves" },
  { primary: "#0057b8", secondary: "#ffd200", shape: "circle", pattern: "solid" },
  { primary: "#007a3d", secondary: "#ffffff", shape: "shield", pattern: "chevron" },
  { primary: "#e30613", secondary: "#000000", shape: "diamond", pattern: "solid" },
  { primary: "#f0b90b", secondary: "#1a1a1a", shape: "shield", pattern: "stripes" },
  { primary: "#1b1b3a", secondary: "#8ecae6", shape: "hexagon", pattern: "solid" },
  { primary: "#0b6e4f", secondary: "#ffd166", shape: "shield", pattern: "halves" },
  { primary: "#7b2d8b", secondary: "#ffffff", shape: "circle", pattern: "solid" },
  { primary: "#d1495b", secondary: "#f7ede2", shape: "shield", pattern: "chevron" },
  { primary: "#22333b", secondary: "#eae0d5", shape: "shield", pattern: "solid" },
  { primary: "#006d77", secondary: "#83c5be", shape: "diamond", pattern: "stripes" },
  { primary: "#9d0208", secondary: "#ffd60a", shape: "hexagon", pattern: "halves" },
  { primary: "#2d6a4f", secondary: "#ffffff", shape: "shield", pattern: "solid" },
  { primary: "#3a0ca3", secondary: "#f72585", shape: "circle", pattern: "solid" },
];

export function crestColorsForClub(name: string): {
  primary: string;
  secondary: string;
  shape: "shield" | "circle" | "diamond" | "hexagon";
  pattern: "solid" | "stripes" | "halves" | "chevron";
} {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CREST_PALETTE[hash % CREST_PALETTE.length];
}

/** Warna topik (FM Portal: pesan berkode warna per topik). */
export const TOPIC_COLORS: Record<InboxCategory, string> = {
  Direksi: "#e7549e",
  Staf: "#8b5cf6",
  Pemain: "#4ade80",
  Media: "#fbbf24",
  Suporter: "#38bdf8",
  Transfer: "#f6c343",
  Jadwal: "#a7b8ad",
  Timnas: "#f87171",
  Pekerjaan: "#e8b93e",
};

/** Pengirim yang ditampilkan di daftar inbox (pesan tidak menyimpan nama pengirim). */
export const INBOX_SENDERS: Record<InboxCategory, { name: string; initials: string }> = {
  Direksi: { name: "Dewan Direksi", initials: "DD" },
  Staf: { name: "Tim Pelatih", initials: "TP" },
  Pemain: { name: "Skuad", initials: "SK" },
  Media: { name: "Ruang Media", initials: "RM" },
  Suporter: { name: "Suporter", initials: "SP" },
  Transfer: { name: "Agen & Bursa", initials: "AB" },
  Jadwal: { name: "Operator Liga", initials: "OL" },
  Timnas: { name: "Federasi", initials: "FE" },
  Pekerjaan: { name: "Bursa Pelatih", initials: "BP" },
};

/**
 * FOTO STADION KANDANG sebagai identitas visual klub (Batch foto, 3 Des 2026).
 * Crest klub ASLI tetap TIDAK dipakai (tidak tersedia berlisensi bebas) —
 * crest di game tetap desain original COACHLINE. Foto di bawah ini adalah
 * karya fotografer independen berlisensi bebas (Wikimedia Commons / CC0),
 * dan HANYA dipakai bila file-nya ada di public/stadium/ — pemakai wajib
 * memasang onError ke foto generik (lihat STADIUM_PHOTO_GENERIC).
 *
 * - `stadiumName`: nama stadion kandang ASLI klub (data database) — hanya
 *   diisi bila `src` memang foto stadion itu. Bila null, UI TIDAK BOLEH
 *   memberi label nama stadion pada foto (foto generik bukan foto stadion
 *   klub itu).
 * - PSG TIDAK BOLEH pakai foto stadion (Prancis tanpa Freedom of Panorama —
 *   Parc des Princes berisiko hukum): pakai foto aksi generik Pexels.
 * - Klub tanpa foto stadion terverifikasi: foto udara generik
 *   stadium-aerial.jpg (CC0, Liane Metzler) + stadiumName null.
 */
export interface ClubStadiumPhoto {
  /** Path lokal di public/ (bukan hotlink). */
  src: string;
  /** Nama stadion kandang asli — null bila foto BUKAN foto stadion klub itu. */
  stadiumName: string | null;
  /** true = foto generik (bukan foto stadion kandang klub ini). */
  generic: boolean;
  /** true = foto aksi generik (bukan foto stadion sama sekali, mis. PSG). */
  actionPhoto?: boolean;
}

export const STADIUM_PHOTO_GENERIC: ClubStadiumPhoto = {
  src: "/stadium/stadium-aerial.jpg",
  stadiumName: null,
  generic: true,
};

const CLUB_STADIUM_PHOTOS: Record<string, ClubStadiumPhoto> = {
  // Nama file PERSIS seperti yang diunduh agen unduh ke public/stadium/
  // (lihat ~/workspace/coachline-download-photos.py — STADIUM) + file lama
  // signal-iduna-park.jpg. Juventus: foto dari daftar KLUB skrip unduh
  // (public/clubs/allianz-stadium-turin.jpg) — SUDAH terunduh 3 Des 2026.
  "Real Madrid": { src: "/stadium/Estadio%20Santiago%20Bernab%C3%A9u%20-%20Real%20Madrid-Monaco.jpg", stadiumName: "Estadio Santiago Bernabéu", generic: false },
  Barcelona: { src: "/stadium/Camp%20Nou%20-%20FC%20Barcelona%2C%20SP(5).jpg", stadiumName: "Spotify Camp Nou", generic: false },
  "Manchester City": { src: "/stadium/Etihad%20Stadium.jpg", stadiumName: "Etihad Stadium", generic: false },
  Liverpool: { src: "/stadium/Anfield%20Stadium%2C%20The%20Main%20Stand%20(from%20Stanley%20Park)%20-%20geograph.org.uk%20-%207321163.jpg", stadiumName: "Anfield", generic: false },
  Arsenal: { src: "/stadium/Arsenal%20FC%2C%20Emirates%20stadium%2011.jpg", stadiumName: "Emirates Stadium", generic: false },
  "Manchester United": { src: "/stadium/Old%20Trafford%20(interior)%2C%20Manchester%20United.jpg", stadiumName: "Old Trafford", generic: false },
  "Bayern München": { src: "/stadium/Allianz%20Arena%2C%20M%C3%BAnich%2C%20Alemania%2C%202013-02-11%2C%20DD%2012.JPG", stadiumName: "Allianz Arena", generic: false },
  Inter: { src: "/stadium/San%20Siro%20Stadium%2002.jpg", stadiumName: "San Siro", generic: false },
  "AC Milan": { src: "/stadium/San%20Siro%20Stadium%2002.jpg", stadiumName: "San Siro", generic: false },
  Juventus: { src: "/clubs/allianz-stadium-turin.jpg", stadiumName: "Allianz Stadium", generic: false },
  "Borussia Dortmund": { src: "/stadium/signal-iduna-park.jpg", stadiumName: "Signal Iduna Park", generic: false },
  // PSG: JANGAN pakai foto stadion (risiko Freedom of Panorama Prancis) —
  // foto aksi generik Pexels (sudah ada di repo, mode-action-1.jpg).
  "Paris Saint-Germain": { src: "/modes/mode-action-1.jpg", stadiumName: null, generic: true, actionPhoto: true },
};

/** Foto identitas visual untuk sebuah klub (berdasarkan nama klub persis di database). */
export function stadiumPhotoForClub(clubName: string | null | undefined): ClubStadiumPhoto {
  if (!clubName) return STADIUM_PHOTO_GENERIC;
  return CLUB_STADIUM_PHOTOS[clubName] ?? STADIUM_PHOTO_GENERIC;
}
