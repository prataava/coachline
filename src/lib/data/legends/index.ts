// COACHLINE — Football Legends Collection: loader + pemetaan ke engine.
//
// - Data terpisah dari database.json (pemain modern). ID memakai prefix
//   `leg-` / `hist-` sehingga tidak pernah bertabrakan dengan ID pemain
//   modern.
// - legendToPlayer / squadToTeamSetup memetakan data historis ke tipe
//   `Player` / `TeamSetup` engine live (src/lib/engine/live) — atribut
//   dihitung lewat estimateAttributes (ESTIMASI GAME, deterministik).
// - buildClassicMatchConfig menghasilkan MatchConfig engine yang siap
//   dipakai createLiveMatch — tanpa mengubah file engine / match shell.

import { estimateAttributes } from "../attributes";
import type { Player } from "../types";
import { FORMATIONS } from "../../engine/tactical-engine";
import type { MatchConfig, TeamSetup } from "../../engine/live/types";
import { defaultTactics } from "../../engine/live/types";
import { LEGENDS } from "./legends";
import { HISTORICAL_SQUADS } from "./squads";
import type {
  HistoricalSquad,
  Legend,
  LegendCategory,
  SquadPlayer,
} from "./types";

export { LEGENDS } from "./legends";
export { HISTORICAL_SQUADS } from "./squads";
export type { Legend, HistoricalSquad } from "./types";

/** Prefix ID pemain legenda (tidak pernah dipakai database modern). */
export const LEGEND_PLAYER_PREFIX = "leg-";
/** Prefix ID pemain skuad historis yang bukan legenda. */
export const HISTORICAL_PLAYER_PREFIX = "hist-";
/** clubId semu untuk semua pemain legenda/historis di Player engine. */
export const LEGENDS_CLUB_ID = "legends";

export function legendPlayerId(legend: Legend | string): string {
  const id = typeof legend === "string" ? legend : legend.id;
  return `${LEGEND_PLAYER_PREFIX}${id}`;
}

function slugName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function squadPlayerId(squad: HistoricalSquad, sp: SquadPlayer): string {
  if (sp.legendId) return legendPlayerId(sp.legendId);
  return `${HISTORICAL_PLAYER_PREFIX}${squad.id}-${slugName(sp.name)}`;
}

export function getLegend(id: string): Legend | undefined {
  return LEGENDS.find((l) => l.id === id);
}

export function getSquad(id: string): HistoricalSquad | undefined {
  return HISTORICAL_SQUADS.find((s) => s.id === id);
}

export interface LegendFilters {
  category?: LegendCategory | "";
  position?: Legend["position"] | "";
  country?: string;
  query?: string;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function filterLegends(filters: LegendFilters): Legend[] {
  const q = norm((filters.query ?? "").trim());
  return LEGENDS.filter((l) => {
    if (filters.category && !l.categories.includes(filters.category)) return false;
    if (filters.position && l.position !== filters.position) return false;
    if (filters.country && l.country !== filters.country) return false;
    if (q && !norm(`${l.name} ${l.fullName ?? ""} ${l.mainClub} ${l.country}`).includes(q)) return false;
    return true;
  });
}

export function legendCountries(): string[] {
  return [...new Set(LEGENDS.map((l) => l.country))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/**
 * Petakan legenda ke Player engine. Fakta (nama, posisi, negara, klub)
 * dari data legenda; overall + atribut = ESTIMASI GAME (deterministik
 * dari ID + posisi + umur puncak).
 */
export function legendToPlayer(legend: Legend): Player {
  const age = Math.max(16, legend.peakYear - legend.birthYear);
  const est = estimateAttributes({
    id: legendPlayerId(legend),
    position: legend.position,
    detail: legend.detail,
    leagueId: null,
    age,
  });
  return {
    id: legendPlayerId(legend),
    name: legend.name,
    clubId: LEGENDS_CLUB_ID,
    leagueId: null,
    position: legend.position,
    detail: legend.detail,
    number: null,
    nationality: legend.country,
    dob: null,
    age,
    overall: legend.overall,
    potential: legend.overall,
    attributes: est.attributes,
    fitness: 90,
    morale: 85,
    sharpness: 85,
    marketValue: est.marketValue,
    salary: est.salary,
    provenance: {
      source: `Wikipedia — ${legend.name}`,
      sourceUrl: legend.achievements[0]?.sourceUrl,
      asOf: "2026-11-30",
      isSimulated: false,
    },
  };
}

/**
 * Petakan satu pemain skuad historis ke Player engine. Bila merujuk
 * legenda, posisi/detail/nomor mengikuti SUSUNAN SKUAD (bukan posisi
 * default legenda) — mis. Eto'o di Inter 2010 bermain sebagai RM.
 */
export function squadPlayerToPlayer(
  squad: HistoricalSquad,
  sp: SquadPlayer,
): Player {
  const legend = sp.legendId ? getLegend(sp.legendId) : undefined;
  const id = squadPlayerId(squad, sp);
  const age = legend
    ? Math.max(16, legend.peakYear - legend.birthYear)
    : 27;
  const est = estimateAttributes({
    id,
    position: sp.position,
    detail: sp.detail,
    leagueId: null,
    age,
  });
  return {
    id,
    name: sp.name,
    clubId: LEGENDS_CLUB_ID,
    leagueId: null,
    position: sp.position,
    detail: sp.detail,
    number: sp.number,
    nationality: legend?.country ?? squad.team,
    dob: null,
    age,
    overall: legend?.overall ?? est.overall,
    potential: legend?.overall ?? est.potential,
    attributes: est.attributes,
    fitness: 90,
    morale: 85,
    sharpness: 85,
    marketValue: est.marketValue,
    salary: est.salary,
    provenance: {
      source: legend
        ? `Wikipedia — ${legend.name}`
        : `Arsip skuad ${squad.name}`,
      sourceUrl: squad.sources[0]?.url,
      asOf: "2026-11-30",
      isSimulated: false,
    },
  };
}

/** XI (11 pertama) + cadangan sebuah skuad sebagai TeamSetup engine. */
export function squadToTeamSetup(squad: HistoricalSquad): TeamSetup {
  const players = squad.players.map((sp) => squadPlayerToPlayer(squad, sp));
  const lineup = players.slice(0, 11).map((p) => p.id);
  const bench = players.slice(11).map((p) => p.id);
  return {
    clubId: `${HISTORICAL_PLAYER_PREFIX}${squad.id}`,
    name: squad.name,
    lineup,
    bench,
    formation: squad.formation,
    players,
  };
}

export interface ClassicMatchOptions {
  durationMinutes?: number;
  difficulty?: MatchConfig["difficulty"];
  seed?: number;
  stadium?: string;
}

/**
 * Bangun MatchConfig engine untuk Classic Match (skuad historis vs
 * skuad historis). Siap dipakai createLiveMatch — dipakai Classic Match
 * Arena (in-page) dan siap dipakai match shell bila integrasi
 * `config.players` ditambahkan di sana (saat ini match shell me-rebuild
 * pemain dari getPlayersByClub, lihat batasan di README arena).
 */
export function buildClassicMatchConfig(
  home: HistoricalSquad,
  away: HistoricalSquad,
  opts: ClassicMatchOptions = {},
): MatchConfig {
  const homeSetup = squadToTeamSetup(home);
  const awaySetup = squadToTeamSetup(away);
  return {
    home: homeSetup,
    away: awaySetup,
    tactics: defaultTactics(home.formation),
    awayTactics: defaultTactics(away.formation),
    difficulty: opts.difficulty ?? "semipro",
    durationMinutes: opts.durationMinutes ?? 20,
    stadium: opts.stadium ?? "Stadion Klasik",
    weather: "clear",
    seed:
      opts.seed ?? Math.floor(Math.random() * 1_000_000_000),
    mode: "coach",
    timeScale: 10,
  };
}

// ---------------------------------------------------------------------------
// Legends XI — XI terbaik dunia dari koleksi (peringkat 1 & 2), 4-3-3.
// Dipakai Classic Match "Legends XI vs Legends XI".
// ---------------------------------------------------------------------------

export interface LegendsXI {
  name: string;
  formation: string;
  players: Legend[];
}

function pickXI(pool: Legend[]): Legend[] {
  const byPos = (pos: Legend["position"], n: number, skip: Legend[] = []) =>
    pool
      .filter((l) => l.position === pos && !skip.includes(l))
      .sort((a, b) => b.overall - a.overall)
      .slice(0, n);
  const gk = byPos("GK", 1);
  const df = byPos("DF", 4);
  const mf = byPos("MF", 3);
  const fw = byPos("FW", 3);
  return [...gk, ...df, ...mf, ...fw];
}

export function legendsXI(rank: 1 | 2 = 1): LegendsXI {
  const sorted = [...LEGENDS].sort((a, b) => b.overall - a.overall);
  if (rank === 1) {
    return { name: "Legends XI", formation: "4-3-3", players: pickXI(sorted) };
  }
  const first = pickXI(sorted);
  const rest = sorted.filter((l) => !first.includes(l));
  return { name: "Legends XI II", formation: "4-3-3", players: pickXI(rest) };
}

/** TeamSetup engine dari Legends XI (untuk Classic Match). */
export function legendsXIToTeamSetup(xi: LegendsXI): TeamSetup {
  const players = xi.players.map((l) => legendToPlayer(l));
  return {
    clubId: `${LEGENDS_CLUB_ID}-xi`,
    name: xi.name,
    lineup: players.map((p) => p.id),
    bench: [],
    formation: xi.formation,
    players,
  };
}

export function buildLegendsXIClassicConfig(opts: ClassicMatchOptions = {}): MatchConfig {
  const home = legendsXIToTeamSetup(legendsXI(1));
  const away = legendsXIToTeamSetup(legendsXI(2));
  return {
    home,
    away,
    tactics: defaultTactics("4-3-3"),
    awayTactics: defaultTactics("4-3-3"),
    difficulty: opts.difficulty ?? "semipro",
    durationMinutes: opts.durationMinutes ?? 20,
    stadium: opts.stadium ?? "Stadion Klasik",
    weather: "clear",
    seed: opts.seed ?? Math.floor(Math.random() * 1_000_000_000),
    mode: "coach",
    timeScale: 10,
  };
}

// ---------------------------------------------------------------------------
// Validasi data (dipakai unit test + dapat dipakai admin/data dashboard).
// Mengembalikan daftar pesan error; [] = data valid.
// ---------------------------------------------------------------------------

const YEAR_RE = /\b(19|20)\d{2}\b/;

export function validateLegendsData(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const l of LEGENDS) {
    if (!l.id || ids.has(l.id)) errors.push(`Legenda ID duplikat/kosong: ${l.id}`);
    ids.add(l.id);
    if (!l.name) errors.push(`Legenda ${l.id}: nama kosong`);
    if (l.overall < 1 || l.overall > 99) errors.push(`Legenda ${l.id}: overall ${l.overall} di luar 1–99`);
    if (l.achievements.length === 0) errors.push(`Legenda ${l.id}: tanpa prestasi`);
    if (l.categories.length === 0) errors.push(`Legenda ${l.id}: tanpa kategori`);
    for (const ach of l.achievements) {
      if (!ach.title) errors.push(`Legenda ${l.id}: prestasi tanpa judul`);
      if (!YEAR_RE.test(ach.year)) errors.push(`Legenda ${l.id}: prestasi "${ach.title}" tanpa tahun yang benar ("${ach.year}")`);
      if (!ach.source) errors.push(`Legenda ${l.id}: prestasi "${ach.title}" tanpa sumber`);
      if (!ach.sourceUrl || !ach.sourceUrl.startsWith("https://")) errors.push(`Legenda ${l.id}: prestasi "${ach.title}" tanpa sourceUrl https`);
    }
  }
  const formationIds = new Set(FORMATIONS.map((f) => f.id));
  const squadIds = new Set<string>();
  for (const s of HISTORICAL_SQUADS) {
    if (!s.id || squadIds.has(s.id)) errors.push(`Skuad ID duplikat/kosong: ${s.id}`);
    squadIds.add(s.id);
    if (!formationIds.has(s.formation)) errors.push(`Skuad ${s.id}: formasi "${s.formation}" tidak ada di engine`);
    if (s.players.length < 14) errors.push(`Skuad ${s.id}: hanya ${s.players.length} pemain (< 14)`);
    const xi = s.players.slice(0, 11);
    const formation = FORMATIONS.find((f) => f.id === s.formation);
    if (formation) {
      xi.forEach((sp, i) => {
        const slot = formation.slots[i];
        if (slot && sp.position !== slot.position) {
          errors.push(`Skuad ${s.id}: slot ${i + 1} (${sp.name}) posisi ${sp.position} ≠ slot ${slot.position}`);
        }
      });
    }
    const captains = s.players.filter((sp) => sp.captain).length;
    if (captains !== 1) errors.push(`Skuad ${s.id}: kapten = ${captains} (harus 1)`);
    const seen = new Set<string>();
    for (const sp of s.players) {
      const pid = squadPlayerId(s, sp);
      if (seen.has(pid)) errors.push(`Skuad ${s.id}: pemain duplikat ${sp.name}`);
      seen.add(pid);
      if (sp.legendId && !getLegend(sp.legendId)) {
        errors.push(`Skuad ${s.id}: legendId tidak dikenal "${sp.legendId}" (${sp.name})`);
      }
    }
    if (s.honours.length === 0) errors.push(`Skuad ${s.id}: tanpa prestasi`);
    for (const h of s.honours) {
      if (!YEAR_RE.test(h.year)) errors.push(`Skuad ${s.id}: prestasi "${h.title}" tanpa tahun ("${h.year}")`);
      if (!h.source || !h.sourceUrl) errors.push(`Skuad ${s.id}: prestasi "${h.title}" tanpa sumber`);
    }
    if (s.sources.length === 0) errors.push(`Skuad ${s.id}: tanpa sumber arsip`);
  }
  // ID pemain historis tidak boleh bertabrakan dengan ID pemain modern
  // (modern memakai slug tanpa prefix leg-/hist-).
  for (const l of LEGENDS) {
    if (!legendPlayerId(l).startsWith(LEGEND_PLAYER_PREFIX)) {
      errors.push(`Legenda ${l.id}: ID pemain tidak berprefix leg-`);
    }
  }
  return errors;
}
