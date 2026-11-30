// COACHLINE — Interface provider data sepak bola (Impl-1).
//
// Desain mengikuti R2 (~/workspace/coachline-research/
// R2-provider-api-football-vs-sportmonks.md §6.2): game TIDAK PERNAH
// memanggil provider secara langsung — semua akses data lewat interface
// `FootballDataProvider`, dan UI / match engine / career engine hanya
// mengenal model kanonik di src/lib/data/types.ts.
//
// Pemilihan provider HANYA lewat environment backend (FOOTBALL_PROVIDER =
// "sample" | "api-football" | "sportmonks") — lihat
// src/lib/providers/index.ts. Tidak pernah dari frontend, dan API key
// tidak pernah masuk ke kode frontend (speks §20).
//
// Catatan: DataProvenance di sini memakai definisi kanonik
// src/lib/data/types.ts (source, sourceUrl, asOf, isSimulated) —
// data provider yang sebenarnya nanti dipetakan ke bentuk yang sama
// (sumber = nama provider, asOf = tanggal sinkronisasi).

import type { Club, League, Player, PositionCode } from "../data/types";

export type FixtureStatus =
  | "scheduled"
  | "live"
  | "finished"
  | "postponed"
  | "cancelled";

export interface Fixture {
  id: string;
  leagueId: string;
  homeClubId: string;
  awayClubId: string;
  kickoffAt: string;
  status: FixtureStatus;
  homeScore?: number;
  awayScore?: number;
}

export type Freshness = "fresh" | "stale" | "expired" | "unknown";

export interface SyncStatus {
  /** Nama provider aktif, mis. "sample" / "api-football" / "sportmonks". */
  provider: string;
  /** false = provider belum dikonfigurasi (mode SIMULASI / data lokal). */
  configured: boolean;
  lastSyncAt?: string;
  lastSyncResult?: "ok" | "partial" | "failed";
  /** Pesan error terakhir — TANPA key/token atau respons mentah provider. */
  lastError?: string;
  quota?: { usedToday?: number; limitPerDay?: number; resetAt?: string } | null;
  leaguesSynced: number;
  clubsSynced: number;
  playersSynced: number;
  fixturesSynced: number;
  /** Liga prioritas spek §3 yang belum tersedia di database lokal. */
  pendingLeagues: string[];
  freshness: Freshness;
}

export interface PlayerSearchFilters {
  leagueId?: string;
  clubId?: string;
  position?: PositionCode;
  limit?: number;
}

export interface FixtureFilters {
  leagueId?: string;
  clubId?: string;
  season?: string;
  from?: string;
  to?: string;
  status?: FixtureStatus;
  liveOnly?: boolean;
}

/**
 * SATU kontrak untuk semua provider. Adapter hanya tahu cara bicara ke
 * satu provider dan cara memetakan responsnya ke model kanonik — adapter
 * DILARANG berisi logika game (rating, harga, taktik).
 */
export interface FootballDataProvider {
  readonly name: string;

  listLeagues(): Promise<League[]>;
  listClubs(leagueId: string): Promise<Club[]>;
  listPlayers(clubId: string): Promise<Player[]>;
  searchPlayers(
    query: string,
    filters?: PlayerSearchFilters,
  ): Promise<Player[]>;
  getPlayer(playerId: string): Promise<Player | null>;
  getFixtures(filters?: FixtureFilters): Promise<Fixture[]>;
  syncStatus(): Promise<SyncStatus>;
}
