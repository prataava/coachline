// COACHLINE — Stub provider API-Football (Impl-1).
//
// STUB: belum ada implementasi klien dan TIDAK ADA request jaringan.
// Sesuai R2, API-Football adalah provider utama yang direkomendasikan saat
// key tersedia (free tier 100 req/hari, semua liga + semua endpoint).
//
// Aktivasi di masa depan (keputusan user; tanpa signup/pembelian di sini):
//   1. User memasukkan API_FOOTBALL_KEY sendiri ke environment backend
//      (Vercel/Render) — key TIDAK PERNAH di frontend, repo, atau chat.
//   2. Implementasikan klien di kelas ini: base URL
//      https://v3.football.api-sports.io, header x-apisports-key,
//      lalu petakan respons ke model kanonik (lihat R2 §6.2) dengan
//      provenance { source: "api-football", asOf: tanggal sync }.
//   3. Hormati kuota (berhenti rapi di 80% kuota harian; 429 = berhenti,
//      bukan retry) dan cache hasil sync di database lokal.
//
// Sampai saat itu, semua fungsi mengembalikan data kosong dan syncStatus()
// melaporkan "not configured" — game tetap jalan di atas sample provider.

import type {
  Fixture,
  FixtureFilters,
  FootballDataProvider,
  PlayerSearchFilters,
  SyncStatus,
} from "./types";

export const API_FOOTBALL_NOT_CONFIGURED =
  "API-Football belum dikonfigurasi — atur FOOTBALL_PROVIDER=api-football dan API_FOOTBALL_KEY di environment backend (bukan di frontend). Game memakai data lokal (sample provider).";

export class ApiFootballProvider implements FootballDataProvider {
  readonly name = "api-football";

  async listLeagues() {
    return [];
  }

  async listClubs(_leagueId: string) {
    return [];
  }

  async listPlayers(_clubId: string) {
    return [];
  }

  async searchPlayers(_query: string, _filters?: PlayerSearchFilters) {
    return [];
  }

  async getPlayer(_playerId: string) {
    return null;
  }

  async getFixtures(_filters?: FixtureFilters): Promise<Fixture[]> {
    return [];
  }

  async syncStatus(): Promise<SyncStatus> {
    return {
      provider: "api-football",
      configured: false,
      lastSyncResult: "failed",
      lastError: API_FOOTBALL_NOT_CONFIGURED,
      quota: { usedToday: 0, limitPerDay: 100, resetAt: undefined },
      leaguesSynced: 0,
      clubsSynced: 0,
      playersSynced: 0,
      fixturesSynced: 0,
      pendingLeagues: [],
      freshness: "unknown",
    };
  }
}
