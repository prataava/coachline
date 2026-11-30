// COACHLINE — Live match engine: public API.
//
// Satu-satunya entry point yang dipakai Wave 2 (Coach Mode, Direct Play,
// Play Center, Analysis, Multiplayer). Jangan impor file internal
// simulation.ts langsung dari UI — pakai ekspor ini.

export {
  applyCoachCommand,
  applyDirectInput,
  applyOpponentCommand,
  createLiveMatch,
  getState,
  liveStep,
  stepSubsteps,
  LIVE_SUBSTEP_SECONDS,
  __debug,
} from "./simulation";
export type {
  CoachCommand,
  CoachCommandType,
  DeadBall,
  DeadBallKind,
  Difficulty,
  DirectInput,
  LiveInput,
  LiveMatch,
  MatchConfig,
  MatchEvent,
  MatchEventType,
  MatchPhase,
  MatchState,
  MatchStats,
  PlayerState,
  BallState,
  SimPlayer,
  RecordedOpponentCommand,
  Tactics,
  TeamIndex,
  TeamSetup,
  Weather,
} from "./types";
export { defaultTactics } from "./types";
export { difficultyParams, type DifficultyParams } from "./ai-teammate";
export { expectedGoals, shotContext, type ShotContext } from "./xg";
export {
  FIELD_LENGTH,
  FIELD_WIDTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_Y_CENTER,
} from "./physics";
export { createRng, type Rng } from "./rng";
