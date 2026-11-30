// COACHLINE — Stable identifiers (§9 spec).
//
// Aturan: JANGAN pakai nama sebagai primary key. Internal ID dibuat
// deterministik dari kunci sumber yang stabil (legacy ID / provider ID),
// lalu diperlakukan sebagai opaque string ke depannya. Dua record dengan
// ID sama = entitas sama, apa pun ejaan namanya.
//
// Format: <prefix>-<8 hex FNV-1a 32-bit>. Deterministik murni (tanpa
// random / tanggal) sehingga mapping legacy → stabil bisa direproduksi
// kapan pun tanpa database tambahan.

import type { EntityKind } from "./types";

const ENTITY_PREFIX: Record<EntityKind, string> = {
  player: "ply",
  club: "clb",
  competition: "cmp",
  nation: "nat",
};

/** FNV-1a 32-bit — kecil, deterministik, tanpa dependensi. */
export function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Buat stable ID dari kunci sumber yang stabil.
 * Contoh: stableId("club", "bundesliga:bayern-munchen") → "clb-xxxxxxxx".
 * Kunci HARUS stabil (legacy ID / "provider:id"), JANGAN nama mentah.
 */
export function stableId(kind: EntityKind, stableKey: string): string {
  const key = stableKey.trim();
  if (key === "") {
    throw new Error(`stableId: kunci kosong untuk kind "${kind}"`);
  }
  return `${ENTITY_PREFIX[kind]}-${fnv1a32(`${kind}:${key}`)}`;
}

/** Cek bentuk ID stabil (prefix + 8 hex). */
export function isStableId(id: string): boolean {
  return /^(ply|clb|cmp|nat)-[0-9a-f]{8}$/.test(id);
}

/**
 * Peta legacy ID → stable ID (read-only terhadap database lama).
 * Dibangun dari array record legacy; TIDAK membaca database.json
 * langsung — pemanggil yang menyuplai record (mis. dari loader).
 */
export class LegacyIdMap {
  private readonly playerIds = new Map<string, string>();
  private readonly clubIds = new Map<string, string>();
  private readonly competitionIds = new Map<string, string>();

  constructor(input: {
    playerLegacyIds: readonly string[];
    clubLegacyIds: readonly string[];
    competitionLegacyIds: readonly string[];
  }) {
    for (const legacyId of input.playerLegacyIds) {
      this.playerIds.set(legacyId, stableId("player", legacyId));
    }
    for (const legacyId of input.clubLegacyIds) {
      this.clubIds.set(legacyId, stableId("club", legacyId));
    }
    for (const legacyId of input.competitionLegacyIds) {
      this.competitionIds.set(legacyId, stableId("competition", legacyId));
    }
  }

  player(legacyId: string): string | undefined {
    return this.playerIds.get(legacyId);
  }

  club(legacyId: string): string | undefined {
    return this.clubIds.get(legacyId);
  }

  competition(legacyId: string): string | undefined {
    return this.competitionIds.get(legacyId);
  }

  /** Stable ID pemain dari legacy ID; undefined bila legacy ID tak dikenal. */
  resolvePlayer(legacyId: string): string | undefined {
    return this.player(legacyId);
  }

  get counts(): { players: number; clubs: number; competitions: number } {
    return {
      players: this.playerIds.size,
      clubs: this.clubIds.size,
      competitions: this.competitionIds.size,
    };
  }
}

/**
 * Kunci dedup berbasis identitas (bukan nama mentah): nama dinormalisasi
 * (tanpa diakritik, huruf kecil) + tanggal lahir bila ada. Dipakai HANYA
 * sebagai sinyal kandidat dedup antar provider — keputusan akhir tetap
 * butuh stable ID / external provider ID yang cocok (lihat dedup.ts).
 */
export function identityKey(
  fullName: string,
  dateOfBirth: string | null,
): string {
  const normalized = fullName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return dateOfBirth ? `${normalized}|${dateOfBirth}` : normalized;
}
