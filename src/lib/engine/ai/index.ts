// COACHLINE — AI Opponent: public API (Gelombang 2, agen AI-OPPONENT).
//
// Konsumsi: UI scouting, match shell (Gelombang 3), dan test.
// Modul ini TIDAK menyentuh src/lib/engine/live/* — ia hanya memakai
// tipe + API publik engine.

export { PHILOSOPHIES, listPhilosophies, philosophyTactics, tacticsSignature } from "./philosophies";
export {
  CLUB_PHILOSOPHIES,
  CLUB_PHILOSOPHY_COUNT,
  fallbackPhilosophy,
  getPhilosophy,
} from "./clubs";
export {
  DIFFICULTY_LABELS,
  DIFFICULTY_ORDER,
  difficultyDelta,
  difficultyModifiers,
} from "./difficulty";
export {
  adaptTactics,
  attackDirFor,
  detectWeakness,
  minuteOf,
} from "./adaptation";
export { buildScoutReport, counterTacticsFor, scoutReport } from "./scouting";
export type {
  AIModifiers,
  BenchOption,
  BuildUpStyle,
  ClubPhilosophy,
  CoachCommand,
  Difficulty,
  MatchContext,
  MatchEvent,
  MatchState,
  Philosophy,
  PhilosophyId,
  PhilosophySource,
  PlayerState,
  ScoutKeyPlayer,
  ScoutReport,
  SquadComparison,
  Tactics,
  TeamIndex,
  Weakness,
  WeaknessKind,
} from "./types";
export { PHILOSOPHY_IDS } from "./types";
