// COACHLINE — unit test konverter karier game → karier legacy (FIX-4).
import { describe, expect, it } from "vitest";
import { createCareerGame, defaultDraft } from "./career-store";
import {
  gameCareerToLegacyCareer,
  weekFromGameDate,
} from "./game-career-legacy";

function makeGame(overrides: Record<string, unknown> = {}) {
  const draft = defaultDraft();
  const game = createCareerGame(
    {
      ...draft,
      manager: { ...draft.manager, name: "Pelatih Game" },
      nations: ["Inggris"],
      clubId: "premier-league:arsenal",
      clubName: "Arsenal",
      leagueIds: ["premier-league"],
    },
    { slot: 1 },
  );
  return { ...game, ...overrides };
}

describe("weekFromGameDate", () => {
  it("awal musim → minggu 1", () => {
    expect(weekFromGameDate("2026/27", "2026-07-01")).toBe(1);
    expect(weekFromGameDate("2026/27", "2026-07-07")).toBe(1);
  });

  it("45 hari setelah awal musim → minggu 7", () => {
    expect(weekFromGameDate("2026/27", "2026-08-15")).toBe(7);
  });

  it("dibatasi 1–52, tanggal tidak valid → 1", () => {
    expect(weekFromGameDate("2026/27", "2027-08-01")).toBe(52);
    expect(weekFromGameDate("2026/27", "bukan-tanggal")).toBe(1);
  });
});

describe("gameCareerToLegacyCareer", () => {
  it("null / tanpa klub → null (pemanggil tetap tampilkan empty state)", () => {
    expect(gameCareerToLegacyCareer(null)).toBe(null);
    expect(gameCareerToLegacyCareer(undefined)).toBe(null);
    expect(gameCareerToLegacyCareer(makeGame({ clubId: null }))).toBe(null);
  });

  it("membawa manajer, klub, musim, minggu, dan log", () => {
    const converted = gameCareerToLegacyCareer(
      makeGame({
        currentDate: "2026-08-15",
        boardConfidence: 71,
        log: [{ date: "2026-08-15", text: "Menang 2–0." }],
      }),
    );
    expect(converted).not.toBe(null);
    expect(converted!.manager.name).toBe("Pelatih Game");
    expect(converted!.contract.clubId).toBe("premier-league:arsenal");
    expect(converted!.season).toBe("2026/27");
    expect(converted!.week).toBe(7);
    expect(converted!.boardConfidence).toBe(71);
    expect(converted!.log).toEqual([{ week: 7, text: "Menang 2–0." }]);
    // Karier game tidak punya lineup/taktik — mulai kosong.
    expect(converted!.lineup).toEqual({});
    expect(converted!.bench).toEqual([]);
    expect(converted!.tactics).toEqual([]);
    expect(converted!.activeTacticId).toBe(null);
  });

  it("membawa klasemen parsial + ledger settlement bawaan migrasi", () => {
    const converted = gameCareerToLegacyCareer(
      makeGame({
        legacyLeagueTable: {
          "premier-league:arsenal": {
            played: 2, won: 2, drawn: 0, lost: 0,
            goalsFor: 4, goalsAgainst: 1, points: 6,
          },
        },
        legacySettledMatchIds: ["m-1", "m-2"],
      }),
    );
    expect(converted!.settledMatchIds).toEqual(["m-1", "m-2"]);
    expect(converted!.leagueTable?.["premier-league:arsenal"]).toEqual({
      clubId: "premier-league:arsenal",
      name: "premier-league:arsenal",
      played: 2, won: 2, drawn: 0, lost: 0,
      goalsFor: 4, goalsAgainst: 1, points: 6,
    });
  });

  it("Batch 1 ROOT: lineup/taktik dari karier game dibawa kembali (tidak lagi kosong)", () => {
    const converted = gameCareerToLegacyCareer(
      makeGame({
        lineup: { 0: "p-1", 1: "p-2" },
        bench: ["p-9"],
        tactics: [{ id: "t-1" }] as never,
        activeTacticId: "t-1",
      }),
    );
    expect(converted!.lineup).toEqual({ 0: "p-1", 1: "p-2" });
    expect(converted!.bench).toEqual(["p-9"]);
    expect(converted!.activeTacticId).toBe("t-1");
    expect(converted!.tactics).toHaveLength(1);
  });

  it("Batch 1 ROOT: hasil laga game diterapkan ke klasemen + ledger game digabung", () => {
    const converted = gameCareerToLegacyCareer(
      makeGame({
        legacySettledMatchIds: ["m-1"],
        settledMatchIds: ["m-9"],
        results: [
          {
            fixtureId: "2026/27|r1|premier-league:arsenal-vs-premier-league:liverpool",
            date: "2026-08-15",
            homeClubId: "premier-league:arsenal",
            awayClubId: "premier-league:liverpool",
            homeGoals: 2,
            awayGoals: 0,
          },
        ],
      }),
    );
    expect(converted!.settledMatchIds).toEqual(["m-1", "m-9"]);
    expect(converted!.leagueTable?.["premier-league:arsenal"]).toMatchObject({
      played: 1, won: 1, points: 3, goalsFor: 2, goalsAgainst: 0,
    });
    expect(converted!.leagueTable?.["premier-league:liverpool"]).toMatchObject({
      played: 1, lost: 1, points: 0, goalsFor: 0, goalsAgainst: 2,
    });
  });
});
