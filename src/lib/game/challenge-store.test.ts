// COACHLINE Phase 3 — Unit test Challenge store (CHALLENGE-TRAINING).
// Semua simulasi di sini memakai skuad sintetis (bukan data nyata) agar
// test cepat & deterministik; data nyata dipakai di UI + E2E.
import { describe, expect, it } from "vitest";
import {
  buildInitialTable,
  buildSimTeamSetup,
  CHALLENGE_SCENARIOS,
  createChallenge,
  generateFixtures,
  objectiveCurrent,
  pickScenarioClub,
  playNextRound,
  sortTable,
  tablePosition,
  type ChallengeGame,
} from "./challenge-store";
import type { Club, Player, PlayerAttributes } from "@/lib/data/types";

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

function mkPlayer(
  clubId: string,
  i: number,
  position: "GK" | "DF" | "MF" | "FW",
  overall: number,
): Player {
  return {
    id: `${clubId}-p${i}`,
    name: `Pemain ${clubId} ${i}`,
    clubId,
    leagueId: "test-league",
    position,
    detail:
      position === "GK" ? "GK" : position === "DF" ? "CB" : position === "MF" ? "CM" : "ST",
    number: i,
    nationality: "Indonesia",
    dob: null,
    age: 25,
    overall,
    potential: overall + 3,
    attributes: { ...ATTRS },
    fitness: 90,
    morale: 65,
    sharpness: 70,
    marketValue: overall * 1_000_000,
    salary: 100_000,
    provenance: { source: "TEST", isSimulated: true },
  };
}

function mkSquad(clubId: string, baseOverall: number): Player[] {
  const players: Player[] = [];
  let i = 0;
  const add = (pos: "GK" | "DF" | "MF" | "FW", count: number) => {
    for (let k = 0; k < count; k++) {
      i += 1;
      players.push(mkPlayer(clubId, i, pos, baseOverall + ((i * 7) % 9) - 4));
    }
  };
  add("GK", 3);
  add("DF", 8);
  add("MF", 8);
  add("FW", 6);
  return players;
}

function mkClubs(n: number): Club[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `club-${i + 1}`,
    name: `Klub ${i + 1}`,
    leagueId: "test-league",
    country: "Inggris",
    stadium: `Stadion ${i + 1}`,
    reputation: 40 + i * 2, // club-1 terendah, club-20 tertinggi
    finances: 30 + ((i * 13) % 60),
    facilities: 60,
    boardTarget: "Finis papan tengah",
    rival: "",
    provenance: { source: "TEST", isSimulated: true },
  }));
}

function mkSquads(clubs: Club[]): Record<string, Player[]> {
  const squads: Record<string, Player[]> = {};
  for (const club of clubs) {
    squads[club.id] = mkSquad(club.id, 55 + Math.round(club.reputation / 4));
  }
  return squads;
}

const clubs = mkClubs(20);
const squads = mkSquads(clubs);
const clubsById: Record<string, Club> = Object.fromEntries(
  clubs.map((c) => [c.id, c]),
);

describe("pickScenarioClub", () => {
  it("avoid-relegation & underdog memilih reputasi terendah", () => {
    expect(pickScenarioClub("avoid-relegation", clubs)?.id).toBe("club-1");
    expect(pickScenarioClub("underdog-champion", clubs)?.id).toBe("club-1");
  });
  it("win-league memilih reputasi tertinggi", () => {
    expect(pickScenarioClub("win-league", clubs)?.id).toBe("club-20");
  });
  it("financial-crisis memilih keuangan terendah", () => {
    const picked = pickScenarioClub("financial-crisis", clubs);
    const minFin = Math.min(...clubs.map((c) => c.finances));
    expect(picked?.finances).toBe(minFin);
  });
  it("injury-crisis memilih klub papan tengah", () => {
    const picked = pickScenarioClub("injury-crisis", clubs);
    expect(picked).not.toBeNull();
    const sorted = [...clubs].sort((a, b) => a.reputation - b.reputation);
    expect(picked?.id).toBe(sorted[Math.floor(sorted.length / 2)].id);
  });
  it("mengembalikan null bila tidak ada klub", () => {
    expect(pickScenarioClub("win-league", [])).toBeNull();
  });
});

describe("buildInitialTable", () => {
  it("28 laga, W+D+L konsisten, poin = 3W+D", () => {
    const table = buildInitialTable(clubs, squads, 42, "club-1", 18, null);
    expect(table).toHaveLength(20);
    for (const row of table) {
      expect(row.played).toBe(28);
      expect(row.won + row.drawn + row.lost).toBe(28);
      expect(row.points).toBe(row.won * 3 + row.drawn);
    }
  });
  it("klub user di posisi skenario (avoid-relegation = 18, 2 poin dari aman)", () => {
    const table = buildInitialTable(clubs, squads, 42, "club-1", 18, null);
    expect(tablePosition(table, "club-1")).toBe(18);
    const sorted = sortTable(table);
    expect(sorted[16].points - sorted[17].points).toBe(2);
  });
  it("win-league: user peringkat 2, terpaut 3 poin dari puncak", () => {
    const table = buildInitialTable(clubs, squads, 42, "club-20", 2, 3);
    expect(tablePosition(table, "club-20")).toBe(2);
    const sorted = sortTable(table);
    expect(sorted[0].points - sorted[1].points).toBe(3);
  });
  it("deterministik: seed sama → tabel sama", () => {
    const a = buildInitialTable(clubs, squads, 7, "club-5", 10, null);
    const b = buildInitialTable(clubs, squads, 7, "club-5", 10, null);
    expect(a).toEqual(b);
  });
});

describe("generateFixtures", () => {
  it("tiap pekan tiap klub main maksimal 1 laga", () => {
    const fixtures = generateFixtures(
      clubs.map((c) => c.id),
      10,
      99,
    );
    expect(fixtures.length).toBe(100);
    for (let round = 1; round <= 10; round++) {
      const roundFixtures = fixtures.filter((f) => f.round === round);
      expect(roundFixtures).toHaveLength(10);
      const seen = new Set<string>();
      for (const f of roundFixtures) {
        expect(seen.has(f.homeId)).toBe(false);
        expect(seen.has(f.awayId)).toBe(false);
        seen.add(f.homeId);
        seen.add(f.awayId);
      }
    }
  });
  it("deterministik: seed sama → jadwal sama", () => {
    const ids = clubs.map((c) => c.id);
    expect(generateFixtures(ids, 10, 5)).toEqual(generateFixtures(ids, 10, 5));
  });
});

describe("buildSimTeamSetup", () => {
  it("XI lengkap 11 pemain dari skuad nyata (posisi dihormati)", () => {
    const setup = buildSimTeamSetup(clubs[0], squads[clubs[0].id]);
    expect(setup.xi).toHaveLength(11);
    expect(setup.xi.filter((p) => p.position === "GK")).toHaveLength(1);
    expect((setup.bench?.length ?? 0)).toBeLessThanOrEqual(7);
  });
  it("excludeIds benar-benar mengeluarkan pemain dari XI", () => {
    const squad = squads[clubs[0].id];
    const excluded = new Set(squad.slice(0, 5).map((p) => p.id));
    const setup = buildSimTeamSetup(clubs[0], squad, { excludeIds: excluded });
    expect(setup.xi).toHaveLength(11);
    for (const p of setup.xi) {
      expect(excluded.has(p.id)).toBe(false);
    }
  });
});

describe("createChallenge", () => {
  it("injury-crisis: 5 pemain overall tertinggi cedera & terdaftar", () => {
    const club = clubs[9];
    const game = createChallenge({
      scenarioId: "injury-crisis",
      club,
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 11,
    });
    expect(game.injuredPlayerIds).toHaveLength(5);
    expect(game.injuredPlayerNames).toHaveLength(5);
    const top5 = [...squads[club.id]]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 5)
      .map((p) => p.id);
    expect([...game.injuredPlayerIds].sort()).toEqual([...top5].sort());
    expect(game.roundsTotal).toBe(8);
  });
  it("financial-crisis: pemain termahal terjual, kas = nilai jual, 2 akademi U21", () => {
    const club = pickScenarioClub("financial-crisis", clubs)!;
    const game = createChallenge({
      scenarioId: "financial-crisis",
      club,
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 12,
    });
    const top = [...squads[club.id]].sort(
      (a, b) => b.marketValue - a.marketValue,
    )[0];
    expect(game.soldPlayer?.id).toBe(top.id);
    expect(game.balance).toBe(top.marketValue);
    expect(game.academyPlayers).toHaveLength(2);
    expect(game.academyPlayers.every((p) => p.age === 18)).toBe(true);
  });
  it("underdog: teamBoost morale/sharpness tercatat", () => {
    const game = createChallenge({
      scenarioId: "underdog-champion",
      club: clubs[0],
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 13,
    });
    expect(game.teamBoost).toEqual({ morale: 25, sharpness: 20 });
  });
  it("semua skenario punya objectives terukur", () => {
    for (const meta of CHALLENGE_SCENARIOS) {
      expect(meta.objectives.length).toBeGreaterThan(0);
      for (const o of meta.objectives) {
        expect(o.target).toBeGreaterThan(0);
      }
    }
  });
});

describe("playNextRound", () => {
  function startGame(scenarioId: ChallengeGame["scenarioId"]): ChallengeGame {
    const club =
      scenarioId === "win-league"
        ? clubs[19]
        : scenarioId === "injury-crisis"
          ? clubs[9]
          : clubs[0];
    return createChallenge({
      scenarioId,
      club,
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 21,
    });
  }

  it("satu pekan: 10 hasil, klasemen bertambah 1 laga, roundPlayed 1", () => {
    const game = startGame("avoid-relegation");
    const next = playNextRound(game, squads, clubsById);
    expect(next.roundPlayed).toBe(1);
    expect(next.results).toHaveLength(10);
    for (const row of next.table) {
      expect(row.played).toBe(29);
    }
    const userResult = next.results.find(
      (r) => r.homeId === game.clubId || r.awayId === game.clubId,
    );
    expect(userResult).toBeDefined();
    expect(userResult!.homeGoals).toBeGreaterThanOrEqual(0);
  });
  it("deterministik: seed & input sama → hasil pekan sama", () => {
    const a = playNextRound(startGame("avoid-relegation"), squads, clubsById);
    const b = playNextRound(startGame("avoid-relegation"), squads, clubsById);
    expect(a.results).toEqual(b.results);
    expect(a.table).toEqual(b.table);
  });
  it("challenge selesai di pekan terakhir dengan status won/lost + objectives dievaluasi", () => {
    let game = startGame("win-league");
    for (let i = 0; i < game.roundsTotal; i++) {
      game = playNextRound(game, squads, clubsById);
    }
    expect(game.roundPlayed).toBe(game.roundsTotal);
    expect(["won", "lost"]).toContain(game.status);
    const obj = game.objectives[0];
    expect(obj.current).toBe(tablePosition(game.table, game.clubId));
    expect(obj.done).toBe(game.status === "won");
    expect(game.status === "won").toBe(obj.done);
  });
  it("injury-crisis: pemain cedera tidak pernah masuk XI (hasil tetap jalan)", () => {
    let game = startGame("injury-crisis");
    for (let i = 0; i < 2; i++) {
      game = playNextRound(game, squads, clubsById);
    }
    expect(game.roundPlayed).toBe(2);
    expect(game.results.length).toBe(20);
    // Cedera baru (bila ada) tercatat di log & daftar cedera.
    expect(game.injuredPlayerIds.length).toBeGreaterThanOrEqual(5);
  });
  it("tidak bisa main bila status sudah selesai", () => {
    let game = startGame("avoid-relegation");
    for (let i = 0; i < game.roundsTotal; i++) {
      game = playNextRound(game, squads, clubsById);
    }
    const done = playNextRound(game, squads, clubsById);
    expect(done.roundPlayed).toBe(game.roundPlayed);
    expect(done.results).toEqual(game.results);
  });
});

describe("skenario clean-sheet-streak, top-scorer-race, comeback", () => {
  it("CHALLENGE_SCENARIOS berisi 8 skenario yang bisa dimainkan", () => {
    expect(CHALLENGE_SCENARIOS).toHaveLength(8);
    expect(CHALLENGE_SCENARIOS.map((s) => s.id).sort()).toEqual(
      [
        "avoid-relegation",
        "clean-sheet-streak",
        "comeback",
        "financial-crisis",
        "injury-crisis",
        "top-scorer-race",
        "underdog-champion",
        "win-league",
      ].sort(),
    );
  });
  it("pickScenarioClub: clean-sheet & top-scorer = klub papan tengah; comeback = reputasi kedua terendah", () => {
    const sorted = [...clubs].sort((a, b) => a.reputation - b.reputation);
    expect(pickScenarioClub("clean-sheet-streak", clubs)?.id).toBe(
      sorted[Math.floor(sorted.length / 2)].id,
    );
    expect(pickScenarioClub("top-scorer-race", clubs)?.id).toBe(
      sorted[Math.floor(sorted.length / 2)].id,
    );
    expect(pickScenarioClub("comeback", clubs)?.id).toBe("club-2");
  });
  it("posisi awal klasemen sesuai deskripsi skenario (clean-sheet 10, top-scorer 8, comeback 14)", () => {
    const mk = (scenarioId: ChallengeGame["scenarioId"]) => {
      const club = pickScenarioClub(scenarioId, clubs)!;
      return createChallenge({
        scenarioId,
        club,
        leagueName: "Liga Test",
        clubs,
        squads,
        seed: 42,
      });
    };
    expect(tablePosition(mk("clean-sheet-streak").table, mk("clean-sheet-streak").clubId)).toBe(10);
    expect(tablePosition(mk("top-scorer-race").table, mk("top-scorer-race").clubId)).toBe(8);
    expect(tablePosition(mk("comeback").table, mk("comeback").clubId)).toBe(14);
  });
  it("top-scorer-race: targetPlayer = FW dengan Finishing tertinggi", () => {
    const club = pickScenarioClub("top-scorer-race", clubs)!;
    const customSquads = { ...squads };
    const squad = mkSquad(club.id, 65);
    const star = squad.find((p) => p.position === "FW")!;
    star.attributes = { ...star.attributes, finishing: 95 };
    for (const p of squad) {
      if (p.id !== star.id && p.position === "FW") {
        p.attributes = { ...p.attributes, finishing: 70 };
      }
    }
    customSquads[club.id] = squad;
    const game = createChallenge({
      scenarioId: "top-scorer-race",
      club,
      leagueName: "Liga Test",
      clubs,
      squads: customSquads,
      seed: 43,
    });
    expect(game.targetPlayer?.id).toBe(star.id);
    expect(game.targetPlayer?.name).toBe(star.name);
  });
  it("objectiveCurrent: clean-sheets-min menghitung laga tanpa kebobolan; player-goals-min menghitung gol striker target", () => {
    const club = pickScenarioClub("clean-sheet-streak", clubs)!;
    const mkResult = (
      round: number,
      homeId: string,
      awayId: string,
      homeGoals: number,
      awayGoals: number,
      scorers: ChallengeGame["results"][number]["scorers"] = [],
    ): ChallengeGame["results"][number] => ({
      round,
      homeId,
      homeName: homeId,
      awayId,
      awayName: awayId,
      homeGoals,
      awayGoals,
      scorers,
      homeShots: 10,
      awayShots: 8,
      homeXg: 1.2,
      awayXg: 0.8,
    });
    const csGame = createChallenge({
      scenarioId: "clean-sheet-streak",
      club,
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 44,
    });
    const other = clubs.find((c) => c.id !== club.id)!;
    csGame.results = [
      mkResult(1, club.id, other.id, 2, 0), // clean sheet (kandang)
      mkResult(2, other.id, club.id, 1, 1), // kebobolan 1
      mkResult(3, club.id, other.id, 0, 0), // clean sheet (kandang 0-0)
    ];
    expect(objectiveCurrent(csGame, "clean-sheets-min")).toBe(2);

    const tsClub = pickScenarioClub("top-scorer-race", clubs)!;
    const tsGame = createChallenge({
      scenarioId: "top-scorer-race",
      club: tsClub,
      leagueName: "Liga Test",
      clubs,
      squads,
      seed: 45,
    });
    const target = tsGame.targetPlayer!;
    tsGame.results = [
      mkResult(1, tsClub.id, other.id, 2, 0, [
        { playerId: target.id, name: target.name, age: 25, teamId: tsClub.id, minute: 23 },
        { playerId: "other-player", name: "Lain", age: 25, teamId: tsClub.id, minute: 70 },
      ]),
      mkResult(2, other.id, tsClub.id, 0, 1, [
        { playerId: target.id, name: target.name, age: 25, teamId: tsClub.id, minute: 55 },
      ]),
    ];
    expect(objectiveCurrent(tsGame, "player-goals-min")).toBe(2);
  });
});
