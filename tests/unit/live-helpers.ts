// Helper bersama untuk unit test engine live (BUKAN file test — tidak
// bernama *.test.ts agar vitest tidak mengeksekusinya sendiri).

import { estimateAttributes } from "../../src/lib/data/attributes";
import type { Player, PlayerAttributes, PositionCode } from "../../src/lib/data/types";
import { liveStep } from "../../src/lib/engine/live";
import { defaultTactics } from "../../src/lib/engine/live/types";
import type { LiveMatch, MatchConfig } from "../../src/lib/engine/live";

/** Satu pemain uji deterministik (atribut estimasi + override). */
export function makePlayer(
  id: string,
  position: PositionCode,
  detail: string,
  overrides: Partial<PlayerAttributes> = {},
): Player {
  const est = estimateAttributes({ id, position, detail, leagueId: null, age: 25 });
  return {
    id,
    name: `Test ${id}`,
    clubId: "test-club",
    leagueId: null,
    position,
    detail,
    number: null,
    nationality: "Indonesia",
    dob: null,
    age: 25,
    overall: est.overall,
    potential: est.potential,
    attributes: { ...est.attributes, ...overrides },
    fitness: 90,
    morale: 80,
    sharpness: 80,
    marketValue: est.marketValue,
    salary: est.salary,
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

const SLOTS: [PositionCode, string][] = [
  ["GK", "GK"],
  ["DF", "LB"],
  ["DF", "CB"],
  ["DF", "CB"],
  ["DF", "RB"],
  ["MF", "LM"],
  ["MF", "LCM"],
  ["MF", "RCM"],
  ["MF", "RM"],
  ["FW", "ST"],
  ["FW", "ST"],
];

export function makeSquad(
  prefix: string,
  overrides: Partial<PlayerAttributes> = {},
): Player[] {
  return SLOTS.map(([pos, detail], i) =>
    makePlayer(`${prefix}-p${i}`, pos, detail, overrides),
  );
}

export function makeBench(prefix: string): Player[] {
  return [
    makePlayer(`${prefix}-b0`, "DF", "CB"),
    makePlayer(`${prefix}-b1`, "MF", "CM"),
    makePlayer(`${prefix}-b2`, "FW", "ST"),
  ];
}

export function testConfig(over: Partial<MatchConfig> = {}): MatchConfig {
  const home = makeSquad("home");
  const away = makeSquad("away");
  return {
    home: {
      clubId: "home-club",
      name: "Home FC",
      lineup: home.map((p) => p.id),
      bench: makeBench("home").map((p) => p.id),
      formation: "4-4-2",
      players: [...home, ...makeBench("home")],
    },
    away: {
      clubId: "away-club",
      name: "Away FC",
      lineup: away.map((p) => p.id),
      bench: makeBench("away").map((p) => p.id),
      formation: "4-4-2",
      players: [...away, ...makeBench("away")],
    },
    tactics: defaultTactics("4-4-2"),
    difficulty: "professional",
    durationMinutes: 4,
    stadium: "Test Stadium",
    weather: "clear",
    seed: 7,
    ...over,
  };
}

/** Majukan pertandingan n detik sim (chunk 100 ms). */
export function stepSeconds(m: LiveMatch, seconds: number): void {
  const steps = Math.ceil((seconds * 1000) / 100);
  for (let i = 0; i < steps; i++) liveStep(m, 100);
}
