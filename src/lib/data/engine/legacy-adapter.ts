// COACHLINE — Adapter database lama → Global Football Data Engine.
//
// READ-ONLY terhadap database lama: fungsi-fungsi di sini adalah
// transformasi murni atas record legacy (tipe Player/Club/League dari
// src/lib/data/types.ts). File ini TIDAK mengimpor database.json dan
// TIDAK mengubah file apa pun di src/lib/data/ — pemanggil menyuplai
// record (mis. hasil loader / split JSON).
//
// Pemetaan status (jujur, tidak melebih-lebihkan):
//  - provenance.isSimulated = true  → "Estimated" (atribut game / sampel).
//  - isSimulated = false, sumber tercatat → "Provider verified"
//    (sumber riset tercatat, BUKAN "Official source confirmed" —
//    konfirmasi resmi butuh cek ke sumber resmi per record).
//  - sumber kosong → "Missing data" (lihat validation.coerceStatus...).

import { LegacyIdMap, stableId } from "./ids";
import { coerceStatusForMissingSource } from "./validation";
import type {
  Club,
  League,
  Player,
} from "../types";
import type {
  DataSource,
  GlobalClub,
  GlobalCompetition,
  GlobalPlayer,
  RecordProvenance,
} from "./types";

function legacyProvenance(
  source: string,
  sourceUrl: string | undefined,
  asOf: string | undefined,
  isSimulated: boolean,
): RecordProvenance {
  const base: RecordProvenance = {
    source: {
      kind: "manual-research",
      name: source.trim() === "" ? "" : source,
      url: sourceUrl,
    },
    dateRetrieved: asOf ?? null,
    lastUpdated: asOf ?? null,
    verificationStatus: isSimulated ? "Estimated" : "Provider verified",
    confidence: isSimulated ? null : 70,
    licenseStatus: "not-applicable",
  };
  return coerceStatusForMissingSource(base);
}

export function legacyPlayerToGlobal(
  player: Player,
  idMap?: LegacyIdMap,
): GlobalPlayer {
  const stable = idMap?.player(player.id) ?? stableId("player", player.id);
  const clubStable = player.clubId
    ? (idMap?.club(player.clubId) ?? stableId("club", player.clubId))
    : null;
  return {
    id: stable,
    kind: "player",
    fullName: player.name,
    externalIds: {},
    category: "active",
    activityStatus: player.clubId ? "active" : "no-club",
    currentClubId: clubStable,
    nationality: player.nationality,
    dateOfBirth: player.dob,
    primaryPosition: player.detail,
    provenance: legacyProvenance(
      player.provenance.source,
      player.provenance.sourceUrl,
      player.provenance.asOf,
      player.provenance.isSimulated,
    ),
    changeHistory: [],
  };
}

export function legacyClubToGlobal(
  club: Club,
  idMap?: LegacyIdMap,
): GlobalClub {
  const stable = idMap?.club(club.id) ?? stableId("club", club.id);
  const leagueStable = idMap?.competition(club.leagueId) ??
    stableId("competition", club.leagueId);
  return {
    id: stable,
    kind: "club",
    officialName: club.name,
    country: club.country,
    leagueId: leagueStable,
    stadium: club.stadium,
    foundedYear: null,
    provenance: legacyProvenance(
      club.provenance.source,
      club.provenance.sourceUrl,
      club.provenance.asOf,
      club.provenance.isSimulated,
    ),
    changeHistory: [],
  };
}

export function legacyLeagueToGlobal(
  league: League,
  idMap?: LegacyIdMap,
): GlobalCompetition {
  const stable =
    idMap?.competition(league.id) ?? stableId("competition", league.id);
  return {
    id: stable,
    kind: "competition",
    officialName: league.name,
    country: league.country,
    confederation: null,
    type: "league",
    currentSeason: league.season,
    tier: league.tier,
    provenance: legacyProvenance(
      league.provenance.source,
      league.provenance.sourceUrl,
      league.provenance.asOf,
      league.provenance.isSimulated,
    ),
    changeHistory: [],
  };
}

/** Bangun LegacyIdMap dari array record legacy (sekali, lalu dipakai ulang). */
export function buildLegacyIdMap(input: {
  players: readonly Player[];
  clubs: readonly Club[];
  leagues: readonly League[];
}): LegacyIdMap {
  return new LegacyIdMap({
    playerLegacyIds: input.players.map((p) => p.id),
    clubLegacyIds: input.clubs.map((c) => c.id),
    competitionLegacyIds: input.leagues.map((l) => l.id),
  });
}

/** Sumber data manual COACHLINE sebagai DataSource (untuk record baru). */
export const COACHLINE_MANUAL_SOURCE: DataSource = {
  kind: "manual-research",
  name: "Riset manual COACHLINE",
  note: "Riset manual dari sumber web resmi/terbuka; verifikasi per record di provenance masing-masing.",
};
