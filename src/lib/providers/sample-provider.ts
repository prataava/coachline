// COACHLINE — Sample provider (Impl-1).
//
// Implementasi FootballDataProvider di atas database lokal hasil merge
// riset manual (src/lib/data/database.json). Ini provider AKTIF saat ini:
// tidak ada API key, tidak ada request jaringan.
//
// PENTING: file ini HANYA boleh diimpor dari kode server (Route Handler /
// sync worker) — lihat src/lib/providers/index.ts. Karena itu ia boleh
// mengimpor database.json langsung: file itu TIDAK PERNAH masuk ke JS
// bundle browser (bundle client memakai fetch lazy lewat
// src/lib/data/loader). Logika pencocokan nama dipakai bersama lewat
// helper murni loader (toPlayerSummary, searchSummaries).
//
// Fakta pemain (nama, posisi, klub, nomor, kewarganegaraan, tanggal lahir)
// berasal dari riset manual dengan provenance tercatat per pemain.
// Overall/atribut/market value/gaji adalah ESTIMASI GAME — UI wajib
// melabelinya demikian.
//
// Jadwal pertandingan (fixtures) BELUM tersedia dari riset manual, jadi
// getFixtures() mengembalikan [] sampai ada sumber jadwal yang
// terverifikasi. JANGAN mengarang jadwal.

import database from "../data/database.json";
import {
  searchSummaries,
  toPlayerSummary,
} from "../data/loader";
import type { PlayerDatabase } from "../data/types";
import type {
  Fixture,
  FixtureFilters,
  FootballDataProvider,
  PlayerSearchFilters,
  SyncStatus,
} from "./types";

const db = database as unknown as PlayerDatabase;

/**
 * Liga prioritas spek §3 yang BELUM tersedia di database lokal.
 * Daftar ini dipakai syncStatus().pendingLeagues — liga-liga ini TIDAK
 * dimunculkan sebagai pilihan karier sampai datanya masuk (lihat
 * src/lib/data/DATA-COVERAGE.md). Diperbarui saat liga baru di-merge.
 */
export const PENDING_LEAGUES: string[] = [
  "2. Bundesliga",
  "Serie B",
  "Ligue 2",
  "Championship",
  "Segunda División",
  "Liga Portugal 2",
  "Liga Argentina",
  "Liga Turki",
  "Liga Australia",
];

export class SampleFootballProvider implements FootballDataProvider {
  readonly name = "sample";

  async listLeagues() {
    return [...db.leagues].sort((a, b) => a.name.localeCompare(b.name));
  }

  async listClubs(leagueId: string) {
    return [...db.clubs.filter((c) => c.leagueId === leagueId)].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  async listPlayers(clubId: string) {
    return [...db.players.filter((p) => p.clubId === clubId)].sort(
      (a, b) => (a.number ?? 999) - (b.number ?? 999),
    );
  }

  async searchPlayers(query: string, filters?: PlayerSearchFilters) {
    const results = searchSummaries(
      db.players.map(toPlayerSummary),
      query,
      {
        leagueId: filters?.leagueId,
        clubId: filters?.clubId,
        position: filters?.position,
      },
    );
    const limited =
      filters?.limit !== undefined ? results.slice(0, filters.limit) : results;
    // Kembalikan Player lengkap (dengan atribut): hidrasi dari database.
    const byId = new Map(db.players.map((p) => [p.id, p]));
    return limited.map((s) => byId.get(s.id)!).filter(Boolean);
  }

  async getPlayer(playerId: string) {
    return db.players.find((p) => p.id === playerId) ?? null;
  }

  async getFixtures(_filters?: FixtureFilters): Promise<Fixture[]> {
    // Belum ada data jadwal terverifikasi dari riset manual.
    return [];
  }

  async syncStatus(): Promise<SyncStatus> {
    const lastSyncAt = db.leagues
      .map((l) => l.provenance.asOf)
      .filter((d): d is string => typeof d === "string")
      .sort()
      .at(-1);
    return {
      provider: "sample",
      configured: true,
      lastSyncAt,
      lastSyncResult: "ok",
      quota: null,
      leaguesSynced: db.leagues.length,
      clubsSynced: db.clubs.length,
      playersSynced: db.players.length,
      fixturesSynced: 0,
      pendingLeagues: [...PENDING_LEAGUES],
      freshness: "fresh",
    };
  }
}

/** Helper kecil untuk pemakaian langsung tanpa factory. */
export const sampleProvider = new SampleFootballProvider();
