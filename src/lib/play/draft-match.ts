// COACHLINE — Draft Arena → Match shell (INTEGRATE-B, Gelombang 3).
//
// Membangun MatchConfig dari skuad draft tersimpan (11 pemain lintas
// klub, tanpa bench) melawan satu klub nyata (lawan AI). Pemain draft
// dibawa sebagai `TeamSetup.players` LENGKAP sehingga match shell
// (src/lib/play/match-squads.ts) memakainya apa adanya — tanpa pemain
// sintetis bernama ID.
//
// Lawan AI: deterministik dari ID skuad (hash sederhana) di antara 4
// klub Premier League berskuad penuh — bukan acak tiap klik, supaya
// satu skuad selalu melawan lawan yang sama dan bisa diuji.
// Formasi lawan: formasi draft dicoba dulu, lalu formasi lain sampai
// XI lawan lengkap (aturan posisi keras autoPickLineupForFormations).

import { FORMATIONS, getFormation } from "@/lib/engine/tactical-engine";
import { defaultTactics } from "@/lib/engine/live/types";
import type { Club, Player } from "@/lib/data/types";
import type { MatchConfig } from "@/app/play/types";
import type { DraftSquadRecord } from "@/components/game/online/draft-logic";
import {
  autoPickBench,
  autoPickLineupForFormations,
} from "./lineup";

/** Klub lawan AI untuk draft (ID stabil di database modern). */
export const DRAFT_OPPONENT_CLUB_IDS = [
  "premier-league:arsenal",
  "premier-league:chelsea",
  "premier-league:liverpool",
  "premier-league:manchester-united",
] as const;

/** Hash string sederhana (FNV-1a 32-bit) — deterministik, tanpa dependensi. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Pilih ID klub lawan untuk sebuah skuad draft (deterministik per skuad). */
export function pickDraftOpponentClubId(record: DraftSquadRecord): string {
  return DRAFT_OPPONENT_CLUB_IDS[
    hashString(record.id) % DRAFT_OPPONENT_CLUB_IDS.length
  ];
}

export interface DraftMatchInput {
  record: DraftSquadRecord;
  /** 11 pemain draft LENGKAP (Player engine), urut slot formasi. */
  homePlayers: Player[];
  /** Klub lawan AI. */
  awayClub: Club;
  /** Skuad lengkap klub lawan (untuk XI + bench + players eksplisit). */
  awaySquad: Player[];
  difficulty?: MatchConfig["difficulty"];
  durationMinutes?: number;
  seed?: number;
}

/**
 * Bangun MatchConfig draft-vs-AI. Melempar Error deskriptif bila input
 * tidak lengkap (bukan konfigurasi setengah jadi yang dikirim ke engine).
 */
export function buildDraftMatchConfig(input: DraftMatchInput): MatchConfig {
  const { record, homePlayers, awayClub, awaySquad } = input;
  if (homePlayers.length !== 11) {
    throw new Error(
      `Skuad draft harus berisi tepat 11 pemain lengkap (dapat ${homePlayers.length}).`,
    );
  }
  const homeIds = homePlayers.map((p) => p.id);
  if (new Set(homeIds).size !== 11) {
    throw new Error("Skuad draft berisi pemain duplikat.");
  }
  // Urutan pemain harus mengikuti slot formasi (picks terurut slotIndex).
  const orderedPicks = [...record.picks].sort((a, b) => a.slotIndex - b.slotIndex);
  if (orderedPicks.length !== 11) {
    throw new Error("Skuad draft harus berisi tepat 11 pick.");
  }
  for (let i = 0; i < 11; i++) {
    if (orderedPicks[i].playerId !== homePlayers[i].id) {
      throw new Error(
        "Urutan pemain draft tidak cocok dengan slot formasi — muat ulang skuad draft.",
      );
    }
  }
  const formation = getFormation(record.formationId) ?? getFormation("4-4-2")!;
  const awayFormations = [
    formation,
    ...FORMATIONS.filter((f) => f.id !== formation.id),
  ];
  const awayPick = autoPickLineupForFormations(
    awaySquad,
    awayFormations.map((f) => f.slots),
  );
  const awayFormation = awayFormations[awayPick.formationIndex];
  const awayLineup = awayFormation.slots.map(
    (_, i) => awayPick.lineup[i] ?? "",
  );
  if (awayLineup.some((id) => !id)) {
    throw new Error(
      `Skuad ${awayClub.name} tidak bisa mengisi Starting XI lengkap — pilih lawan lain.`,
    );
  }
  const awayBench = autoPickBench(awaySquad, awayPick.lineup);
  return {
    home: {
      // clubId semu: bukan klub database — resolver skuad memakai
      // `players` eksplisit, bukan getPlayersByClub, untuk tim ini.
      clubId: `draft:${record.id}`,
      name: record.name,
      lineup: homeIds,
      bench: [],
      formation: formation.id,
      players: homePlayers,
    },
    away: {
      clubId: awayClub.id,
      name: awayClub.name,
      lineup: awayLineup,
      bench: awayBench,
      formation: awayFormation.id,
      // Self-contained: skuad lawan ikut dibawa eksplisit agar replay
      // deterministik memakai pemain yang sama.
      players: awaySquad,
    },
    tactics: defaultTactics(formation.id),
    awayTactics: defaultTactics(awayFormation.id),
    difficulty: input.difficulty ?? "semipro",
    durationMinutes: input.durationMinutes ?? 20,
    stadium: awayClub.stadium ?? "Stadion Utama",
    weather: "clear",
    seed: input.seed ?? hashString(record.id),
    mode: "coach",
    timeScale: 10,
    source: "draft",
  };
}
