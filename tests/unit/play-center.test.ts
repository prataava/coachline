// Unit test Play Center (Gelombang 1): penyimpanan hasil (anti
// double-counting), pemilihan line-up otomatis, fixture karier,
// dan format jam pertandingan.
import { afterEach, describe, expect, it } from "vitest";
import {
  autoPickBench,
  autoPickLineup,
  filledSlots,
  isLineupComplete,
} from "../../src/lib/play/lineup";
import {
  deriveFixtures,
} from "../../src/lib/play/fixtures";
import {
  findResultByFixture,
  loadMatchResults,
  saveMatchResult,
} from "../../src/lib/play/match-store";
import { formatClock } from "../../src/app/play/types";
import { FORMATIONS } from "../../src/lib/engine/tactical-engine";
import type { Club, Player } from "../../src/lib/data/types";

afterEach(() => {
  window.localStorage.clear();
});

function makePlayer(
  id: string,
  position: "GK" | "DF" | "MF" | "FW",
  overall: number,
): Player {
  return {
    id,
    name: `Pemain ${id}`,
    clubId: "club-a",
    leagueId: "league-a",
    position,
    detail: position,
    number: null,
    nationality: "Indonesia",
    dob: null,
    age: 25,
    overall,
    potential: overall,
    attributes: {} as Player["attributes"],
    fitness: 90,
    morale: 70,
    sharpness: 70,
    marketValue: 1_000_000,
    salary: 100_000,
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

function makeSquad(): Player[] {
  const squad: Player[] = [];
  squad.push(makePlayer("gk1", "GK", 85), makePlayer("gk2", "GK", 70));
  for (let i = 1; i <= 8; i++) squad.push(makePlayer(`df${i}`, "DF", 80 - i));
  for (let i = 1; i <= 8; i++) squad.push(makePlayer(`mf${i}`, "MF", 82 - i));
  for (let i = 1; i <= 6; i++) squad.push(makePlayer(`fw${i}`, "FW", 84 - i));
  return squad;
}

function makeClub(id: string, leagueId = "league-a"): Club {
  return {
    id,
    name: `Klub ${id}`,
    leagueId,
    country: "Indonesia",
    stadium: `Stadion ${id}`,
    reputation: 70,
    finances: 80,
    facilities: 80,
    boardTarget: "Finis di papan atas",
    rival: "",
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

describe("autoPickLineup", () => {
  it("mengisi 11 slot 4-4-2 dengan 1 GK + pemain posisi yang sesuai", () => {
    const formation = FORMATIONS.find((f) => f.id === "4-4-2")!;
    const lineup = autoPickLineup(makeSquad(), formation.slots);
    expect(isLineupComplete(lineup, formation.slots)).toBe(true);
    expect(filledSlots(lineup, formation.slots)).toBe(11);
    // Slot 0 adalah GK
    expect(lineup[0]).toBe("gk1");
    // Tidak ada pemain yang dipakai dua kali
    const ids = Object.values(lineup).filter(Boolean);
    expect(new Set(ids).size).toBe(11);
  });

  it("cadangan otomatis berisi 7 pemain terbaik di luar XI", () => {
    const formation = FORMATIONS.find((f) => f.id === "4-4-2")!;
    const squad = makeSquad();
    const lineup = autoPickLineup(squad, formation.slots);
    const bench = autoPickBench(squad, lineup);
    expect(bench).toHaveLength(7);
    expect(bench.every((id) => !Object.values(lineup).includes(id))).toBe(true);
    expect(bench[0]).toBe("fw3"); // penyerang tersisa rating tertinggi (81)
  });
});

describe("saveMatchResult (anti double-counting)", () => {
  const base = {
    matchId: "m-1",
    source: "quick" as const,
    homeName: "Klub A",
    awayName: "Klub B",
    score: [2, 1] as [number, number],
    difficulty: "semipro" as const,
    durationMinutes: 20,
    stadium: "Stadion Utama",
    weather: "clear" as const,
    mode: "coach" as const,
    engine: "live" as const,
    playedAt: new Date().toISOString(),
  };

  it("menyimpan sekali; simpan kedua dengan matchId sama ditolak sebagai duplikat", () => {
    expect(saveMatchResult(base)).toEqual({ saved: true, duplicate: false });
    expect(saveMatchResult({ ...base, score: [3, 0] })).toEqual({
      saved: false,
      duplicate: true,
    });
    expect(loadMatchResults()).toHaveLength(1);
    expect(loadMatchResults()[0].score).toEqual([2, 1]);
  });

  it("fixture yang sama ditemukan lewat findResultByFixture", () => {
    saveMatchResult({ ...base, fixtureId: "fix-1" });
    expect(findResultByFixture("fix-1")?.matchId).toBe("m-1");
    expect(findResultByFixture("fix-2")).toBeUndefined();
  });
});

describe("deriveFixtures", () => {
  it("satu pekan per lawan, deterministik, kandang/tandang selang-seling", () => {
    const mine = makeClub("club-a");
    const clubs = [
      mine,
      makeClub("club-b"),
      makeClub("club-c"),
      makeClub("club-d"),
    ];
    const fixtures = deriveFixtures(mine, clubs, 2);
    expect(fixtures).toHaveLength(3);
    expect(fixtures.map((f) => f.week)).toEqual([1, 2, 3]);
    expect(fixtures[1].isCurrentWeek).toBe(true);
    // Pekan 1 kandang, pekan 2 tandang
    expect(fixtures[0].homeClubId).toBe("club-a");
    expect(fixtures[1].awayClubId).toBe("club-a");
    // ID stabil dan unik
    const ids = fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(3);
    expect(deriveFixtures(mine, clubs, 2).map((f) => f.id)).toEqual(ids);
  });
});

describe("formatClock", () => {
  it("memformat detik ke MM:SS", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(2700)).toBe("45:00");
    expect(formatClock(5400)).toBe("90:00");
  });
});
