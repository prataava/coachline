// COACHLINE Phase 3 — Unit test helper Quick Play (QUICKPLAY-WATCH).
import { describe, expect, it } from "vitest";
import {
  applyModeDefaults,
  buildQuickPlayConfig,
  defaultQuickPlayDraft,
  isShootoutDone,
  quickPlayCanStart,
  quickPlayMode,
  shootoutKicksTaken,
  shootoutWinner,
  QUICKPLAY_MODES,
  type QuickPlayDraft,
  type ShootoutState,
} from "@/lib/game/quickplay";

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
