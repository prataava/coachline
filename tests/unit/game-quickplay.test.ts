// COACHLINE Phase 3 — Unit test helper Quick Play (QUICKPLAY-WATCH).
import { describe, expect, it } from "vitest";
import {
  applyModeDefaults,
  buildQuickPlayConfig,
  defaultQuickPlayDraft,
  isShootoutDone,
  lineupSlotScore,
  orderLineupForShootout,
  pickLineupBySlotFit,
  pickShootoutTakers,
  quickPlayCanStart,
  quickPlayMode,
  shootoutKicksTaken,
  shootoutWinner,
  QUICKPLAY_MODES,
  type QuickPlayDraft,
  type ShootoutState,
} from "@/lib/game/quickplay";
import type { Player } from "@/lib/data/types";
import type { FormationSlot } from "@/lib/data/types";

const ids11 = (prefix: string): string[] =>
  Array.from({ length: 11 }, (_, i) => `${prefix}-${i + 1}`);

function draft(over: Partial<QuickPlayDraft> = {}): QuickPlayDraft {
  return {
    ...defaultQuickPlayDraft(),
    homeId: "premier-league:arsenal",
    awayId: "premier-league:liverpool",
    stadium: "Emirates Stadium",
    ...over,
  };
}

describe("QUICKPLAY_MODES", () => {
  it("memiliki 6 mode sesuai spec §E.4", () => {
    expect(QUICKPLAY_MODES.map((m) => m.id)).toEqual([
      "friendly",
      "versus-ai",
      "direct",
      "coach",
      "shootout",
      "custom",
    ]);
  });

  it("quickPlayMode fallback ke friendly untuk id tak dikenal", () => {
    expect(
      quickPlayMode("tidak-ada" as never).id,
    ).toBe("friendly");
  });
});

describe("applyModeDefaults", () => {
  it("shootout memaksa durasi 10 menit + knockout", () => {
    const next = applyModeDefaults(defaultQuickPlayDraft(), "shootout");
    expect(next.durationMinutes).toBe(10);
    expect(next.knockout).toBe(true);
  });

  it("versus-ai memakai kesulitan professional", () => {
    const next = applyModeDefaults(defaultQuickPlayDraft(), "versus-ai");
    expect(next.difficulty).toBe("professional");
  });

  it("custom memakai durasi penuh 90 menit", () => {
    const next = applyModeDefaults(defaultQuickPlayDraft(), "custom");
    expect(next.durationMinutes).toBe(90);
  });
});

describe("quickPlayCanStart", () => {
  it("false bila klub/stadion belum dipilih", () => {
    expect(quickPlayCanStart(defaultQuickPlayDraft())).toBe(false);
    expect(
      quickPlayCanStart(draft({ stadium: "" })),
    ).toBe(false);
    expect(
      quickPlayCanStart(draft({ awayId: "premier-league:arsenal" })),
    ).toBe(false);
  });

  it("true bila kedua klub berbeda + stadion terisi", () => {
    expect(quickPlayCanStart(draft())).toBe(true);
  });
});

describe("buildQuickPlayConfig", () => {
  const lineups = {
    homeLineup: ids11("h"),
    homeBench: ["h-b1", "h-b2"],
    homeFormation: "4-4-2",
    awayLineup: ids11("a"),
    awayBench: ["a-b1"],
    awayFormation: "4-3-3",
  };
  const clubs = { homeName: "Arsenal", awayName: "Liverpool" };

  it("membangun MatchConfig engine yang valid (seed deterministik)", () => {
    const cfg = buildQuickPlayConfig(draft(), clubs, lineups, 42);
    expect(cfg.seed).toBe(42);
    expect(cfg.mode).toBe("coach");
    expect(cfg.source).toBe("quick");
    expect(cfg.home.lineup).toHaveLength(11);
    expect(cfg.away.formation).toBe("4-3-3");
    expect(cfg.knockout).toBeUndefined();
  });

  it("direct memetakan mode engine 'direct'", () => {
    const cfg = buildQuickPlayConfig(
      applyModeDefaults(draft(), "direct"),
      clubs,
      lineups,
      7,
    );
    expect(cfg.mode).toBe("direct");
  });

  it("shootout memaksa knockout: true", () => {
    const cfg = buildQuickPlayConfig(
      applyModeDefaults(draft(), "shootout"),
      clubs,
      lineups,
      7,
    );
    expect(cfg.knockout).toBe(true);
    expect(cfg.durationMinutes).toBe(10);
  });

  it("melempar bila line-up tidak 11 pemain atau ada slot kosong", () => {
    expect(() =>
      buildQuickPlayConfig(draft(), clubs, {
        ...lineups,
        homeLineup: ids11("h").slice(0, 10),
      }),
    ).toThrow(/tepat 11/);
    expect(() =>
      buildQuickPlayConfig(draft(), clubs, {
        ...lineups,
        awayLineup: [...ids11("a").slice(0, 10), ""],
      }),
    ).toThrow(/slot kosong/);
  });

  it("melempar bila kedua klub sama", () => {
    expect(() =>
      buildQuickPlayConfig(
        draft({ awayId: "premier-league:arsenal" }),
        clubs,
        lineups,
      ),
    ).toThrow(/berbeda/);
  });
});

describe("line-up berbasis kecocokan slot (B2-F)", () => {
  const baseAttrs = (): Player["attributes"] => ({
    passing: 75, shortPassing: 75, longPassing: 75, vision: 75,
    ballControl: 80, dribbling: 80, finishing: 80, firstTouch: 80,
    crossing: 75, heading: 75, tackling: 70, marking: 70,
    positioning: 80, shooting: 80, setPieces: 75, pace: 80,
    acceleration: 80, sprintSpeed: 80, stamina: 80, strength: 75,
    agility: 80, balance: 80, jumping: 75, naturalFitness: 80,
    leadership: 75, decisions: 80, concentration: 80, composure: 80,
    anticipation: 80, workRate: 75, teamwork: 80, determination: 80,
    aggression: 75, professionalism: 75,
  });
  const mkPlayer = (over: Partial<Player> & { name: string }): Player => ({
    id: `p-${over.name.replace(/\s/g, "-").toLowerCase()}`,
    clubId: "premier-league:arsenal",
    leagueId: "premier-league",
    position: "FW",
    detail: "FW",
    number: null,
    nationality: "Inggris",
    dob: null,
    age: 25,
    overall: 77,
    potential: 80,
    attributes: baseAttrs(),
    fitness: 85,
    morale: 70,
    sharpness: 60,
    marketValue: 0,
    salary: 0,
    provenance: { source: "test", isSimulated: true },
    ...over,
  });
  // Cermin data DB Arsenal: Madueke overall tertinggi tapi profil sayap,
  // Gyökeres striker murni, Saka finisher kuat.
  const gyokeres = mkPlayer({
    name: "Viktor Gyokeres", overall: 77,
    attributes: { ...baseAttrs(), finishing: 89, shooting: 87, heading: 78, strength: 79, composure: 90, anticipation: 89, positioning: 87, pace: 88, dribbling: 79, crossing: 81 },
  });
  const madueke = mkPlayer({
    name: "Noni Madueke", overall: 79,
    attributes: { ...baseAttrs(), finishing: 86, shooting: 84, heading: 85, strength: 79, composure: 84, anticipation: 86, positioning: 85, pace: 90, dribbling: 89, crossing: 77 },
  });
  const saka = mkPlayer({
    name: "Bukayo Saka", overall: 78,
    attributes: { ...baseAttrs(), finishing: 90, shooting: 87, heading: 82, strength: 78, composure: 89, anticipation: 86, positioning: 82, pace: 81, dribbling: 80, crossing: 76 },
  });
  const stSlot = (i: number): FormationSlot => ({
    x: 38 + i * 24, y: 85, position: "FW", detail: "ST",
  });

  it("Gyökeres mengalahkan Madueke untuk slot ST (bukan overall murni)", () => {
    expect(lineupSlotScore(gyokeres, stSlot(0))).toBeGreaterThan(
      lineupSlotScore(madueke, stSlot(0)),
    );
  });

  it("pickLineupBySlotFit: Gyökeres ST pertama, Madueke tidak di slot ST", () => {
    const lineup = pickLineupBySlotFit(
      [madueke, saka, gyokeres],
      [stSlot(0), stSlot(1)],
    );
    expect(lineup[0]).toBe(gyokeres.id);
    expect(Object.values(lineup)).not.toContain(madueke.id);
  });

  it("pickLineupBySlotFit tidak pernah lintas posisi", () => {
    const gk = mkPlayer({ name: "Kiper", position: "GK", detail: "GK", overall: 90 });
    const lineup = pickLineupBySlotFit([gk], [stSlot(0)]);
    expect(lineup[0]).toBeNull();
  });

  it("pickShootoutTakers + orderLineupForShootout menempatkan penendang di slot 1–5", () => {
    const gk = mkPlayer({ name: "Kiper", position: "GK", detail: "GK", overall: 77 });
    const xi = [gk, madueke, saka, gyokeres];
    const takers = pickShootoutTakers(xi);
    expect(takers[0].id).toBe(saka.id);
    const ordered = orderLineupForShootout(xi, takers.map((p) => p.id));
    expect(ordered[0]).toBe(gk.id);
    expect(ordered.slice(1, 4)).toEqual(takers.map((p) => p.id));
  });
});

describe("helper ShootoutState (baca saja)", () => {

  const state = (over: Partial<ShootoutState>): ShootoutState => ({
    kicks: [],
    score: [0, 0],
    currentTeam: 0,
    currentShooterId: null,
    stage: "setup",
    timer: 0,
    round: 1,
    ...over,
  });

  it("shootoutWinner null bila belum done / seri", () => {
    expect(shootoutWinner(state({}))).toBeNull();
    expect(
      shootoutWinner(state({ stage: "done", score: [3, 3] })),
    ).toBeNull();
  });

  it("shootoutWinner mengembalikan tim pemenang saat done", () => {
    expect(
      shootoutWinner(state({ stage: "done", score: [4, 3] })),
    ).toBe(0);
    expect(
      shootoutWinner(state({ stage: "done", score: [2, 4] })),
    ).toBe(1);
  });

  it("isShootoutDone + shootoutKicksTaken", () => {
    expect(isShootoutDone(state({ stage: "done" }))).toBe(true);
    expect(isShootoutDone(state({ stage: "kick" }))).toBe(false);
    expect(
      shootoutKicksTaken(
        state({
          kicks: [
            { team: 0, shooterId: "x", result: "goal" },
            { team: 1, shooterId: "y", result: "save" },
            { team: 0, shooterId: "z", result: "miss" },
          ],
        }),
      ),
    ).toEqual([2, 1]);
  });
});
