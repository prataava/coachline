// COACHLINE — Play Center: jembatan ke match engine live (kontrak v1).
//
// INTEGRASI SELESAI (30 Nov 2026): engine live (src/lib/engine/live/)
// sudah mendarat, jadi bridge ini mengimpor API asli secara statis.
// `registerLiveEngine` dipertahankan untuk kompatibilitas (override,
// mis. untuk test) dan memancarkan event `coachline:live-engine-ready`
// yang didengarkan match shell.
//
// API engine: createLiveMatch(config) / liveStep(match, dtMs, input?) /
// getState(match) / applyCoachCommand / applyDirectInput — sesuai
// kontrak bersama v1 di ~/workspace/coachline-phase2/COORDINATOR.md.

import {
  applyCoachCommand,
  applyDirectInput,
  applyOpponentCommand,
  createLiveMatch,
  getState,
  liveStep,
  stepSubsteps,
} from "@/lib/engine/live";
import type {
  CoachCommand,
  DirectInput,
  LiveInput,
  LiveMatch,
  MatchConfig,
  MatchState,
} from "@/lib/engine/live";

export type {
  CoachCommand,
  DirectInput,
  LiveInput,
  LiveMatch,
  MatchConfig,
  MatchState,
};

export interface LiveEngineApi {
  createLiveMatch(config: MatchConfig): LiveMatch;
  liveStep(match: LiveMatch, dtMs: number, input?: LiveInput): void;
  /**
   * Majukan engine tepat n substep (tanpa akumulator) — dipakai replay
   * deterministik agar perintah diterapkan pada substep yang sama persis
   * seperti di laga live (lihat stepSubsteps di engine).
   */
  stepSubsteps(match: LiveMatch, n: number): number;
  getState(match: LiveMatch): MatchState;
  applyCoachCommand(match: LiveMatch, cmd: CoachCommand): void;
  /** Perintah pelatih lawan / AI tim away (Gelombang 3, INTEGRASI-B). */
  applyOpponentCommand(match: LiveMatch, cmd: CoachCommand): void;
  applyDirectInput(match: LiveMatch, input: DirectInput): void;
}

const READY_EVENT = "coachline:live-engine-ready";

const realEngine: LiveEngineApi = {
  createLiveMatch,
  liveStep,
  stepSubsteps,
  getState,
  applyCoachCommand,
  applyOpponentCommand,
  applyDirectInput,
};

let override: LiveEngineApi | null = null;

/** Override engine (mis. untuk test). Memancarkan event ready. */
export function registerLiveEngine(api: LiveEngineApi): void {
  override = api;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(READY_EVENT));
  }
}

/** Engine live: override bila ada, jika tidak engine asli. */
export function getLiveEngine(): LiveEngineApi | null {
  return override ?? realEngine;
}

/** Nama event yang dipancarkan saat engine (override) terdaftar. */
export function liveEngineReadyEvent(): string {
  return READY_EVENT;
}

/** Apakah engine live sudah tersedia di sesi ini. */
export function isLiveEngineAvailable(): boolean {
  return getLiveEngine() !== null;
}
