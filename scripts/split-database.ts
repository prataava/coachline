// COACHLINE — Belah database.json menjadi file JSON per liga.
//
// Cara pakai (dari ~/workspace/coachline):
//   npm run data:split
//
// Script ini dijalankan OTOMATIS sebelum dev/build/test (lihat
// "predev" / "prebuild" / "pretest" di package.json), jadi build Vercel
// tidak butuh langkah manual.
//
// Sumber kebenaran TETAP src/lib/data/database.json (hasil merge riset
// manual — lihat scripts/merge-research-data.ts). File ini TIDAK
// mengubah database.json; ia hanya menurunkan file-file turunan ke
// public/data/ agar browser memuat data secara lazy (fetch per liga)
// dan database 13,5 MB tidak lagi masuk ke JS bundle:
//
//   public/data/index.json            — metadata: liga + klub (tanpa pemain)
//   public/data/players-index.json    — ringkasan SEMUA pemain (tanpa
//                                       atribut lengkap) untuk pencarian /
//                                       filter / sort global di /players
//   public/data/leagues/<id>.json     — satu liga: liga + klub + pemain
//                                       lengkap (dengan atribut)
//
// File-file hasil split adalah ARTIFAK BUILD (regenerable): jangan
// di-commit ke repo (lihat .gitignore). Bila database.json berubah,
// jalankan ulang script ini — atau biarkan predev/prebuild yang
// melakukannya.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  League,
  Club,
  Player,
  PlayerDatabase,
  PlayerSummary,
} from "../src/lib/data/types";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = join(root, "src", "lib", "data", "database.json");
const outDir = join(root, "public", "data");
const leaguesDir = join(outDir, "leagues");

export interface DatabaseIndex {
  generatedAt: string;
  source: string;
  counts: { leagues: number; clubs: number; players: number };
  leagues: League[];
  clubs: Club[];
}

export interface LeagueFile {
  league: League;
  clubs: Club[];
  players: Player[];
}

function toPlayerSummary(p: Player): PlayerSummary {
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

function main(): void {
  const db = JSON.parse(
    readFileSync(sourcePath, "utf-8"),
  ) as PlayerDatabase;

  if (!Array.isArray(db.leagues) || !Array.isArray(db.clubs) || !Array.isArray(db.players)) {
    throw new Error(
      `Format database.json tidak valid (bukan { leagues, clubs, players }): ${sourcePath}`,
    );
  }

  mkdirSync(leaguesDir, { recursive: true });
  const generatedAt = new Date().toISOString();

  // 1. index.json — liga + klub saja (tanpa pemain).
  const index: DatabaseIndex = {
    generatedAt,
    source: "src/lib/data/database.json",
    counts: {
      leagues: db.leagues.length,
      clubs: db.clubs.length,
      players: db.players.length,
    },
    leagues: db.leagues,
    clubs: db.clubs,
  };
  writeFileSync(join(outDir, "index.json"), JSON.stringify(index));

  // 2. players-index.json — ringkasan semua pemain (tanpa atribut).
  const summaries = db.players.map(toPlayerSummary);
  writeFileSync(
    join(outDir, "players-index.json"),
    JSON.stringify({ generatedAt, count: summaries.length, players: summaries }),
  );

  // 3. Satu file per liga.
  const leagueIds = new Set(db.leagues.map((l) => l.id));
  let writtenPlayers = 0;
  for (const league of db.leagues) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(league.id)) {
      throw new Error(`ID liga tidak aman untuk nama file: ${league.id}`);
    }
    const clubs = db.clubs.filter((c) => c.leagueId === league.id);
    const players = db.players.filter((p) => p.leagueId === league.id);
    const file: LeagueFile = { league, clubs, players };
    writeFileSync(
      join(leaguesDir, `${league.id}.json`),
      JSON.stringify(file),
    );
    writtenPlayers += players.length;
  }

  // Validasi: tidak ada pemain/klub yang tercecer.
  const orphanClubs = db.clubs.filter((c) => !leagueIds.has(c.leagueId));
  const orphanPlayers = db.players.filter(
    (p) => p.leagueId === null || !leagueIds.has(p.leagueId),
  );
  if (orphanClubs.length > 0 || orphanPlayers.length > 0) {
    throw new Error(
      `Data yatim: ${orphanClubs.length} klub dan ${orphanPlayers.length} pemain tanpa liga — perbaiki database.json dulu.`,
    );
  }
  if (writtenPlayers !== db.players.length) {
    throw new Error(
      `Jumlah pemain hasil split (${writtenPlayers}) != database.json (${db.players.length}).`,
    );
  }

  console.log(
    `split-database: ${db.leagues.length} liga, ${db.clubs.length} klub, ${db.players.length} pemain → public/data/ (index.json + players-index.json + ${db.leagues.length} file liga)`,
  );
}

main();
