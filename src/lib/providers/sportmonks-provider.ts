// COACHLINE — Stub provider Sportmonks (Impl-1).
//
// STUB: belum ada implementasi klien dan TIDAK ADA request jaringan.
// Sesuai R2, Sportmonks adalah provider kedua yang bisa ditukar lewat
// adapter (bukan dibangun ulang) — relevan bila Fase lanjut membutuhkan
// xG / Pressure Index, ball coordinates, trends, atau Match Facts.
//
// Catatan R2: free tier Sportmonks hanya membuka 2 liga (Danish Superliga
// + Scottish Premiership) dan paket termurah yang menutup liga prioritas
// spek §3 adalah Growth €99/bln (30 liga) — karena itu API-Football
// dipakai dulu.
//
// Aktivasi di masa depan (keputusan user; tanpa signup/pembelian di sini):
//   1. User memasukkan SPORTMONKS_API_TOKEN sendiri ke environment
//      backend — token TIDAK PERNAH di frontend, repo, atau chat.
//   2. Implementasikan klien di kelas ini (REST v3 + parameter `include`
//      untuk menarik resource terkait, autentikasi api_token),
//      lalu petakan respons ke model kanonik (lihat R2 §6.2) dengan
//      provenance { source: "sportmonks", asOf: tanggal sync }.
//   3. Perhatikan batasan lisensi: data hanya untuk SATU domain dan
//      dilarang didistribusikan ulang lewat API publik.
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

export const SPORTMONKS_NOT_CONFIGURED =
  "Sportmonks belum dikonfigurasi — atur FOOTBALL_PROVIDER=sportmonks dan SPORTMONKS_API_TOKEN di environment backend (bukan di frontend). Game memakai data lokal (sample provider).";

export class SportmonksProvider implements FootballDataProvider {
  readonly name = "sportmonks";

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
      provider: "sportmonks",
      configured: false,
      lastSyncResult: "failed",
      lastError: SPORTMONKS_NOT_CONFIGURED,
      quota: null,
      leaguesSynced: 0,
      clubsSynced: 0,
      playersSynced: 0,
      fixturesSynced: 0,
      pendingLeagues: [],
      freshness: "unknown",
    };
  }
}
