// COACHLINE — Loader database pemain (lazy, per liga).
//
// Data TIDAK LAGI diimpor statis: src/lib/data/database.json (13,5 MB)
// tidak masuk ke JS bundle. Sebagai gantinya, scripts/split-database.ts
// menurunkan database.json menjadi file-file di public/data/:
//   public/data/index.json          — liga + klub (tanpa pemain)
//   public/data/players-index.json  — ringkasan semua pemain (tanpa atribut)
//   public/data/leagues/<id>.json   — satu liga: liga + klub + pemain lengkap
// File-file itu di-generate otomatis sebelum dev/build/test (predev /
// prebuild / pretest di package.json) dan di-cache di memori per sesi.
//
// Kontrak antar-track (dipakai squad/player DB, career, match engine):
//   getLeagues(), getClubs(leagueId?), getClub(id),
//   getPlayersByClub(clubId), getPlayerById(id), searchPlayers(query, filters?).
// Semua fungsi di atas ASYNC — halaman wajib menunggu dengan loading state
// dan tidak boleh crash saat data belum termuat.
//
// Semua fakta pemain membawa provenance; overall/atribut/market value/gaji
// adalah ESTIMASI GAME (lihat src/lib/data/attributes.ts) dan UI wajib
// melabelinya demikian.
//
// Catatan server: sample-provider (server-only) TIDAK memakai fetch di
// sini — ia mengimpor database.json langsung dan memakai helper murni
// di bawah (toPlayerSummary, searchSummaries). Helper-helper itu tidak
// menyentuh I/O sehingga aman dipakai di kedua sisi.

import type {
  Club,
  League,
  Player,
  PlayerSummary,
  PositionCode,
} from "./types";

/** Bentuk public/data/index.json. */
export interface DatabaseIndex {
  generatedAt: string;
  source: string;
  counts: { leagues: number; clubs: number; players: number };
  leagues: League[];
  clubs: Club[];
}

/** Bentuk public/data/leagues/<leagueId>.json. */
export interface LeagueFile {
  league: League;
  clubs: Club[];
  players: Player[];
}

/** Bentuk public/data/players-index.json. */
export interface PlayersIndexFile {
  generatedAt: string;
  count: number;
  players: PlayerSummary[];
}

export interface SearchFilters {
  leagueId?: string;
  clubId?: string;
  position?: PositionCode;
  minOverall?: number;
  maxAge?: number;
}

// ---------------------------------------------------------------------------
// Helper murni (tanpa I/O) — dipakai loader DAN sample-provider.
// ---------------------------------------------------------------------------

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Turunkan Player lengkap menjadi ringkasan tanpa atribut (untuk index). */
export function toPlayerSummary(p: Player): PlayerSummary {
  return {
    id: p.id,
    name: p.name,
    clubId: p.clubId,
    leagueId: p.leagueId,
    position: p.position,
    detail: p.detail,
    number: p.number,
    nationality: p.nationality,
    dob: p.dob,
    age: p.age,
    overall: p.overall,
    potential: p.potential,
    marketValue: p.marketValue,
    salary: p.salary,
    provenance: p.provenance,
  };
}

/**
 * Cari pemain berdasarkan nama (substring, tanpa huruf besar/kecil dan
 * diakritik) di atas array ringkasan. Filter bersifat AND; hasil
 * diurutkan berdasarkan overall tertinggi, lalu nama.
 */
export function searchSummaries(
  players: PlayerSummary[],
  query: string,
  filters: SearchFilters = {},
): PlayerSummary[] {
  const q = normalize(query.trim());
  return players
    .filter((p) => {
      if (q && !normalize(p.name).includes(q)) return false;
      if (filters.leagueId && p.leagueId !== filters.leagueId) return false;
      if (filters.clubId && p.clubId !== filters.clubId) return false;
      if (filters.position && p.position !== filters.position) return false;
      if (
        filters.minOverall !== undefined &&
        p.overall < filters.minOverall
      ) {
        return false;
      }
      if (
        filters.maxAge !== undefined &&
        (p.age === null || p.age > filters.maxAge)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Fetch + cache memori (satu sesi browser).
// ---------------------------------------------------------------------------

const indexPromise: { current: Promise<DatabaseIndex> | null } = {
  current: null,
};
const playersIndexPromise: { current: Promise<PlayerSummary[]> | null } = {
  current: null,
};
const leaguePromises = new Map<string, Promise<LeagueFile>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    // Detail teknis hanya ke console (untuk dev) — pesan yang dilempar
    // harus ramah untuk pemain, tanpa perintah dev.
    console.error(
      `Gagal memuat data ${url} (HTTP ${res.status}). ` +
        `Jalankan "npm run data:split" lalu muat ulang halaman.`,
    );
    throw new Error(
      "Database gagal dimuat — periksa koneksi lalu muat ulang halaman.",
    );
  }
  return (await res.json()) as T;
}

/** Metadata liga + klub (tanpa pemain). Di-cache selama sesi. */
export function loadIndex(): Promise<DatabaseIndex> {
  if (!indexPromise.current) {
    indexPromise.current = fetchJson<DatabaseIndex>("/data/index.json");
  }
  return indexPromise.current;
}

/** Ringkasan semua pemain (tanpa atribut lengkap). Di-cache selama sesi. */
export function loadPlayersIndex(): Promise<PlayerSummary[]> {
  if (!playersIndexPromise.current) {
    playersIndexPromise.current = fetchJson<PlayersIndexFile>(
      "/data/players-index.json",
    ).then((file) => file.players);
  }
  return playersIndexPromise.current;
}

/** Satu liga lengkap (liga + klub + pemain dengan atribut). Di-cache per liga. */
export function loadLeague(leagueId: string): Promise<LeagueFile> {
  const cached = leaguePromises.get(leagueId);
  if (cached) return cached;
  const promise = fetchJson<LeagueFile>(
    `/data/leagues/${encodeURIComponent(leagueId)}.json`,
  );
  leaguePromises.set(leagueId, promise);
  // Bila fetch gagal, jangan simpan promise yang rusak — izinkan retry.
  promise.catch(() => {
    if (leaguePromises.get(leagueId) === promise) {
      leaguePromises.delete(leagueId);
    }
  });
  return promise;
}

// ---------------------------------------------------------------------------
// API async (kontrak antar-track).
// ---------------------------------------------------------------------------

/** Semua liga, diurutkan berdasarkan nama. */
export async function getLeagues(): Promise<League[]> {
  const index = await loadIndex();
  return [...index.leagues].sort((a, b) => a.name.localeCompare(b.name));
}

/** Semua klub, atau klub dalam satu liga bila leagueId diisi. */
export async function getClubs(leagueId?: string): Promise<Club[]> {
  const index = await loadIndex();
  const list = leagueId
    ? index.clubs.filter((c) => c.leagueId === leagueId)
    : index.clubs;
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

/** Satu klub berdasarkan ID, atau undefined bila tidak ada. */
export async function getClub(id: string): Promise<Club | undefined> {
  const index = await loadIndex();
  return index.clubs.find((c) => c.id === id);
}

/** Semua pemain dalam satu klub, diurutkan berdasarkan nomor punggung. */
export async function getPlayersByClub(clubId: string): Promise<Player[]> {
  const index = await loadIndex();
  const club = index.clubs.find((c) => c.id === clubId);
  if (!club) return [];
  const file = await loadLeague(club.leagueId);
  return [...file.players.filter((p) => p.clubId === clubId)].sort(
    (a, b) => (a.number ?? 999) - (b.number ?? 999),
  );
}

/** Ambil leagueId dari ID pemain `<liga>:<klub>:<slug>`; null bila format tidak cocok. */
function parseLeagueIdFromPlayerId(id: string): string | null {
  const parts = id.split(":");
  if (parts.length < 3 || !parts[0]) return null;
  return parts[0];
}

/** Satu pemain lengkap berdasarkan ID, atau undefined bila tidak ada.
 * Jalur cepat: liga diambil dari prefix ID (`<liga>:<klub>:<slug>`)
 * sehingga profil tidak perlu mengunduh players-index.json (4,6 MB).
 * Bila prefix tidak cocok, file liga gagal dimuat, atau pemain tidak
 * ketemu di liga itu, fallback ke indeks penuh seperti sebelumnya. */
export async function getPlayerById(id: string): Promise<Player | undefined> {
  const leagueId = parseLeagueIdFromPlayerId(id);
  if (leagueId) {
    try {
      const file = await loadLeague(leagueId);
      const found = file.players.find((p) => p.id === id);
      if (found) return found;
    } catch {
      // File liga tidak ada / gagal dimuat — lanjut ke fallback indeks.
    }
  }
  const summaries = await loadPlayersIndex();
  const stub = summaries.find((p) => p.id === id);
  if (!stub || !stub.leagueId) return undefined;
  const file = await loadLeague(stub.leagueId);
  return file.players.find((p) => p.id === id);
}

/**
 * Cari pemain berdasarkan nama di seluruh database. Mengembalikan
 * ringkasan (tanpa atribut lengkap) — cukup untuk daftar hasil; profil
 * detail memuat pemain lengkap lewat getPlayerById().
 */
export async function searchPlayers(
  query: string,
  filters: SearchFilters = {},
): Promise<PlayerSummary[]> {
  const players = filters.clubId
    ? (await getPlayersByClub(filters.clubId)).map(toPlayerSummary)
    : await loadPlayersIndex();
  return searchSummaries(players, query, filters);
}
