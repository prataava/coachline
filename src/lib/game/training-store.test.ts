// COACHLINE Phase 3 — Unit test Training store (CHALLENGE-TRAINING).
// Memakai pemain sintetis (bukan data nyata) agar test cepat &
// deterministik; data nyata dipakai di UI + E2E.
import { describe, expect, it } from "vitest";
import {
  applySingleSessionToState,
  effectiveAttributes,
  newTrainingState,
  practiceScore,
  runSingleSession,
  saveTrainingState,
  loadTrainingState,
} from "./training-store";
import type { Club, League, Player, PlayerAttributes } from "@/lib/data/types";

const ATTRS: PlayerAttributes = {
  passing: 70, shortPassing: 70, longPassing: 70, vision: 70,
  ballControl: 70, dribbling: 70, finishing: 70, firstTouch: 70,
  crossing: 70, heading: 70, tackling: 70, marking: 70, positioning: 70,
  shooting: 70, setPieces: 70, pace: 70, acceleration: 70, sprintSpeed: 70,
  stamina: 70, strength: 70, agility: 70, balance: 70, jumping: 70,
  naturalFitness: 70, leadership: 70, decisions: 70, concentration: 70,
  composure: 70, anticipation: 70, workRate: 70, teamwork: 70,
  determination: 70, aggression: 70, professionalism: 70,
};

function mkPlayer(overall = 75): Player {
  return {
    id: "test-striker",
    name: "Striker Tes",
    clubId: "test-club",
    leagueId: "test-league",
    position: "FW",
    detail: "ST",
    number: 9,
    nationality: "Indonesia",
    dob: null,
    age: 24,
    overall,
    potential: 82,
    attributes: { ...ATTRS },
    fitness: 90,
    morale: 65,
    sharpness: 70,
    marketValue: 10_000_000,
    salary: 100_000,
    provenance: { source: "TEST", isSimulated: true },
  };
}

const CLUB: Club = {
  id: "test-club",
  name: "Klub Tes",
  leagueId: "test-league",
  country: "Indonesia",
  stadium: "Stadion Tes",
  reputation: 60,
  finances: 60,
  facilities: 60,
  boardTarget: "Papan tengah",
  rival: "",
  provenance: { source: "TEST", isSimulated: true },
};

const LEAGUE: League = {
  id: "test-league",
  name: "Liga Tes",
  country: "Indonesia",
  season: "2026/27",
  tier: 1,
  provenance: { source: "TEST", isSimulated: true },
};

describe("runSingleSession", () => {
  it("sesi Finishing intensitas berat menaikkan finishing striker secara terukur", () => {
    const player = mkPlayer();
    const result = runSingleSession(player, "finishing", 3, 90, undefined, 12345);
    expect(result.attributeGains.finishing ?? 0).toBeGreaterThan(0.01);
    expect(result.playerId).toBe(player.id);
  });

  it("atribut efektif = dasar + kenaikan kumulatif setelah sesi diterapkan", () => {
    const player = mkPlayer();
    const state = newTrainingState(CLUB, LEAGUE);
    const result = runSingleSession(player, "finishing", 3, 90, undefined, 12345);
    const before = effectiveAttributes(player, state.dev[player.id]).finishing;
    const { state: next } = applySingleSessionToState(state, player, result, {
      kind: "individual",
      drillId: "finishing",
      drillName: "Finishing",
      intensity: 3,
      durationMin: 90,
    });
    const after = effectiveAttributes(player, next.dev[player.id]).finishing;
    expect(before).toBe(70);
    expect(after).toBeGreaterThan(before ?? 0);
    expect(next.sessions).toHaveLength(1);
    expect(next.sessionCount).toBe(1);
  });

  it("dua sesi menumpuk kenaikan (kumulatif, bukan timpa)", () => {
    const player = mkPlayer();
    let state = newTrainingState(CLUB, LEAGUE);
    for (const seed of [111, 222]) {
      const result = runSingleSession(
        player,
        "finishing",
        3,
        90,
        state.dev[player.id],
        seed,
      );
      state = applySingleSessionToState(state, player, result, {
        kind: "individual",
        drillId: "finishing",
        drillName: "Finishing",
        intensity: 3,
        durationMin: 90,
      }).state;
    }
    const gain = state.dev[player.id]?.attributeGains?.finishing ?? 0;
    expect(gain).toBeGreaterThan(0.05);
    expect(state.sessions).toHaveLength(2);
  });
});

describe("practiceScore", () => {
  it("deterministik untuk seed sama dan dalam 0..10", () => {
    const a = practiceScore(80, 999);
    const b = practiceScore(80, 999);
    expect(a).toEqual(b);
    expect(a.made).toBeGreaterThanOrEqual(0);
    expect(a.made).toBeLessThanOrEqual(10);
    expect(a.attempts).toBe(10);
  });

  it("atribut lebih tinggi cenderung lebih banyak berhasil (rata-rata 20 seed)", () => {
    let hi = 0;
    let lo = 0;
    for (let s = 0; s < 20; s++) {
      hi += practiceScore(90, s).made;
      lo += practiceScore(40, s).made;
    }
    expect(hi).toBeGreaterThan(lo);
  });
});

describe("persistensi training state", () => {
  it("save + load roundtrip per klub", () => {
    const state = newTrainingState(CLUB, LEAGUE);
    saveTrainingState({ ...state, sessionCount: 3 });
    const loaded = loadTrainingState("test-club");
    expect(loaded?.sessionCount).toBe(3);
    expect(loaded?.clubName).toBe("Klub Tes");
    expect(loadTrainingState("klub-tidak-ada")).toBeNull();
  });
});
