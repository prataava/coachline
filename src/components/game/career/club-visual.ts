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
