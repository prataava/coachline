// COACHLINE — Unit test: settlement karier game (Batch 1 ROOT).
//
// Mencakup: skor masuk `game.results` + ledger `settledMatchIds`,
// idempotency per matchId DAN per fixtureId, parse fixtureId game
// (`season|rN|home-vs-away`) vs legacy, dan `trySettleCareerMatch`
// yang menulis ke game dulu + write-back legacy HANYA untuk hasil milik
// karier legacy (guard `careerId` game — tanpa itu laga game membocori
// `legacy.leagueTable`/log/ledger; hasil tanpa careerId/save lama tetap
// memakai write-back lama demi kompatibilitas).
import { beforeEach, describe, expect, it } from "vitest";
import {
  parseFixtureClubsForGame,
  parseGameFixtureId,
  settleGameMatchResult,
  trySettleCareerMatch,
  type SettlementMatchInput,
} from "./match-settlement";
import {
  careerIdForGame,
  createCareerGame,
  defaultDraft,
  loadActiveGameCareer,
  saveGameCareer,
  type CareerGame,
} from "@/lib/game/career-store";
import { CAREER_KEY, loadCareer, saveCareer } from "@/lib/store/career-store";
import type { CareerState, Manager } from "@/lib/data/types";
import type { StoredMatchResult } from "@/app/play/types";

const MANAGER_CLUB = "premier-league:arsenal";
const OPP_CLUB = "premier-league:liverpool";
const GAME_FIXTURE = "2026/27|r1|premier-league:arsenal-vs-premier-league:liverpool";

function makeGame(): CareerGame {
  const draft = defaultDraft();
  return createCareerGame(
    {
      ...draft,
      manager: { ...draft.manager, name: "Pelatih Game" },
      nations: ["Inggris"],
      clubId: MANAGER_CLUB,
      clubName: "Arsenal",
      leagueIds: ["premier-league"],
    },
    { slot: 1 },
  );
}

function makeLegacyCareer(): CareerState {
  const manager: Manager = {
    name: "Pelatih Lama",
    age: 40,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Taktisi",
    philosophy: "possession",
    experience: "Pemula",
    license: "Lisensi B",
    reputation: 50,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "sawo matang",
    hairStyle: "pendek",
    hairColor: "hitam",
    heightCm: 175,
    build: "Atletis",
  };
  const lineup: Record<number, string | null> = {};
  for (let i = 0; i < 11; i++) lineup[i] = `home-p${i}`;
  return {
    manager,
    contract: {
      clubId: MANAGER_CLUB,
      salaryPerYear: 100000,
      durationYears: 2,
      leagueTarget: "Finis 4 besar",
      cupTarget: "Perempat final",
      youthTarget: "1 debutan",
      bonus: "—",
      releaseClause: "—",
    },
    season: "2026/27",
    lineup,
    bench: ["home-b0", "home-b1"],
    tactics: [],
    activeTacticId: null,
    trainingSchedule: {
      Senin: [],
      Selasa: [],
      Rabu: [],
      Kamis: [],
      Jumat: [],
      Sabtu: [],
      Minggu: [],
    },
    playerDevelopment: {},
    week: 7,
    log: [],
    settledMatchIds: [],
    scorerSettledMatchIds: [],
    leagueTable: {},
    playerSeasonStats: {},
    boardConfidence: 70,
  };
}

function makeInput(overrides: Partial<SettlementMatchInput> = {}): SettlementMatchInput {
  return {
    matchId: "m-test-1",
    source: "career",
    fixtureId: GAME_FIXTURE,
    homeName: "Arsenal",
    awayName: "Liverpool",
    score: [2, 1],
    mode: "coach",
    engine: "live",
    durationMinutes: 90,
    date: "2026-08-15",
    ...overrides,
  };
}

function makeStoredResult(overrides: Partial<StoredMatchResult> = {}): StoredMatchResult {
  return {
    matchId: "m-test-1",
    source: "career",
    fixtureId: GAME_FIXTURE,
    homeName: "Arsenal",
    awayName: "Liverpool",
    score: [2, 1],
    difficulty: "professional",
    durationMinutes: 90,
    stadium: "Emirates",
    weather: "clear",
    mode: "coach",
    engine: "live",
    playedAt: "2026-08-15T17:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("parseGameFixtureId", () => {
  it("parse format game season|rN|home-vs-away", () => {
    expect(parseGameFixtureId(GAME_FIXTURE)).toEqual({
      season: "2026/27",
      round: 1,
      homeClubId: MANAGER_CLUB,
      awayClubId: OPP_CLUB,
    });
  });

  it("format legacy / sembarang → null", () => {
    expect(parseGameFixtureId("premier-league:arsenal-vs-premier-league:liverpool-w7")).toBe(null);
    expect(parseGameFixtureId("bukan-fixture")).toBe(null);
  });
});

describe("parseFixtureClubsForGame", () => {
  it("membaca format game dan legacy ke pasangan klub yang sama", () => {
    const fromGame = parseFixtureClubsForGame(GAME_FIXTURE, MANAGER_CLUB);
    expect(fromGame?.homeClubId).toBe(MANAGER_CLUB);
    expect(fromGame?.awayClubId).toBe(OPP_CLUB);
    const fromLegacy = parseFixtureClubsForGame(
      `${MANAGER_CLUB}-vs-${OPP_CLUB}-w7`,
      MANAGER_CLUB,
    );
    expect(fromLegacy?.homeClubId).toBe(MANAGER_CLUB);
    expect(fromLegacy?.awayClubId).toBe(OPP_CLUB);
  });
});

describe("settleGameMatchResult", () => {
  it("skor masuk game.results + settledMatchIds bertambah", () => {
    const game = makeGame();
    const out = settleGameMatchResult(game, makeInput());
    expect(out.status).toBe("settled");
    expect(out.game.results).toHaveLength(1);
    expect(out.game.results[0]).toMatchObject({
      fixtureId: GAME_FIXTURE,
      date: "2026-08-15",
      homeClubId: MANAGER_CLUB,
      awayClubId: OPP_CLUB,
      homeGoals: 2,
      awayGoals: 1,
    });
    expect(out.game.settledMatchIds).toEqual(["m-test-1"]);
    expect(out.game.matchesPlayed).toBe(1);
    expect(out.summary?.resultForManager).toBe("win");
    // Menang kandang: reputasi +2, board +3, moral +6.
    expect(out.game.manager.reputation).toBe(game.manager.reputation + 2);
    expect(out.game.boardConfidence).toBe(game.boardConfidence + 3);
  });

  it("idempotent: matchId sama 2× → already-settled, game tidak berubah", () => {
    const game = makeGame();
    const once = settleGameMatchResult(game, makeInput());
    const twice = settleGameMatchResult(once.game, makeInput());
    expect(twice.status).toBe("already-settled");
    expect(twice.game).toBe(once.game);
    expect(twice.game.results).toHaveLength(1);
  });

  it("idempotent per fixtureId: matchId beda, fixture sama → already-settled", () => {
    const game = makeGame();
    const once = settleGameMatchResult(game, makeInput());
    const twice = settleGameMatchResult(
      once.game,
      makeInput({ matchId: "m-test-2" }),
    );
    expect(twice.status).toBe("already-settled");
    expect(twice.game.results).toHaveLength(1);
    expect(twice.game.settledMatchIds).toEqual(["m-test-1"]);
  });

  it("quick match tidak masuk career", () => {
    const out = settleGameMatchResult(
      makeGame(),
      makeInput({ source: "quick" }),
    );
    expect(out.status).toBe("not-career");
    expect(out.game.results).toHaveLength(0);
  });

  it("fixtureId tidak bisa di-parse + tanpa clubId → invalid, tidak mencatat ledger", () => {
    const out = settleGameMatchResult(
      makeGame(),
      makeInput({ fixtureId: "tidak-valid" }),
    );
    expect(out.status).toBe("invalid");
    expect(out.game.settledMatchIds ?? []).toHaveLength(0);
  });

  it("clubId eksplisit dipakai bila fixtureId tidak ada", () => {
    const out = settleGameMatchResult(
      makeGame(),
      makeInput({
        fixtureId: undefined,
        homeClubId: MANAGER_CLUB,
        awayClubId: OPP_CLUB,
      }),
    );
    expect(out.status).toBe("settled");
    expect(out.game.results[0].homeClubId).toBe(MANAGER_CLUB);
  });
});

describe("trySettleCareerMatch", () => {
  it("game-only: skor masuk game, key legacy TIDAK dibuat", () => {
    saveGameCareer(makeGame());
    const out = trySettleCareerMatch(makeStoredResult());
    expect(out).not.toBe(null);
    expect(out!.game?.status).toBe("settled");
    expect(out!.legacy).toBe(null);
    const saved = loadActiveGameCareer();
    expect(saved?.results).toHaveLength(1);
    expect(saved?.settledMatchIds).toEqual(["m-test-1"]);
    expect(loadCareer()).toBe(null);
  });

  it("tanpa careerId (save lama): write-back legacy tetap jalan (kompatibilitas)", () => {
    saveGameCareer(makeGame());
    saveCareer(makeLegacyCareer());
    const out = trySettleCareerMatch(makeStoredResult());
    expect(out!.game?.status).toBe("settled");
    expect(out!.legacy?.status).toBe("settled");
    const legacy = loadCareer();
    expect(legacy?.settledMatchIds).toEqual(["m-test-1"]);
    expect(legacy?.leagueTable?.[MANAGER_CLUB]?.points).toBe(3);
  });

  it("hasil berstempel karier game TIDAK menyentuh legacy (guard write-back)", () => {
    const game = makeGame();
    saveGameCareer(game);
    saveCareer(makeLegacyCareer());
    const out = trySettleCareerMatch(
      makeStoredResult({ careerId: careerIdForGame(game) }),
    );
    expect(out!.game?.status).toBe("settled");
    expect(out!.legacy).toBe(null);
    const legacy = loadCareer();
    expect(legacy?.settledMatchIds).toEqual([]);
    expect(legacy?.leagueTable).toEqual({});
    expect(legacy?.log).toEqual([]);
    expect(legacy?.playerSeasonStats).toEqual({});
  });

  it("hasil berstempel karier legacy tetap settle ke legacy", () => {
    const game = makeGame();
    saveGameCareer(game);
    saveCareer(makeLegacyCareer());
    const out = trySettleCareerMatch(
      makeStoredResult({
        careerId: CAREER_KEY,
        fixtureId: `${MANAGER_CLUB}-vs-${OPP_CLUB}-w7`,
      }),
    );
    expect(out!.legacy?.status).toBe("settled");
    expect(loadCareer()?.leagueTable?.[MANAGER_CLUB]?.points).toBe(3);
    expect(loadCareer()?.settledMatchIds).toEqual(["m-test-1"]);
  });

  it("legacy-only (tanpa karier game): legacy tetap settle seperti dulu", () => {
    saveCareer(makeLegacyCareer());
    const out = trySettleCareerMatch(makeStoredResult());
    expect(out!.game).toBe(null);
    expect(out!.legacy?.status).toBe("settled");
    expect(loadCareer()?.leagueTable?.[MANAGER_CLUB]?.points).toBe(3);
  });

  it("quick match → null (tidak menyentuh karier)", () => {
    saveGameCareer(makeGame());
    expect(
      trySettleCareerMatch(makeStoredResult({ source: "quick" })),
    ).toBe(null);
    expect(loadActiveGameCareer()?.results).toHaveLength(0);
  });
});
