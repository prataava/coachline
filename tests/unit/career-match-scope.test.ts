// Unit test: scope hasil pertandingan per karier (perbaikan soft-lock
// lintas slot, Des 2026).
//
// Bug: store global `coachline:match-results` dipakai mentah di halaman
// laga karier — fixtureId game deterministik per klub + musim, jadi
// hasil karier A mengunci fixture yang sama di karier B, sementara
// gate Continue (game.results, per-karier) menolak maju → karier B
// buntu dua arah.
//
// Mencakup:
// - saveMatchResult menstempel careerId karier aktif (game + legacy)
// - hasil karier A tidak terlihat/mengunci fixture di karier B
// - hasil lama tanpa careerId tidak memblokir karier mana pun
// - Continue karier baru tidak terblokir hasil karier lama
// - ledger legacy mengecualikan hasil karier game (write-back settlement)
import { beforeEach, describe, expect, it } from "vitest";
import {
  activeCareerId,
  findResultByFixture,
  loadLegacyCareerResults,
  loadMatchResults,
  loadMatchResultsForCareer,
  playedFixtureIdsForGameCareer,
  playedFixtureIdsForLegacyCareer,
  saveMatchResult,
} from "../../src/lib/play/match-store";
import {
  careerIdForGame,
  createCareerGame,
  defaultDraft,
  loadGameCareer,
  loadUnifiedCareer,
  saveGameCareer,
  setActiveGameCareer,
  type CareerGame,
} from "../../src/lib/game/career-store";
import {
  CAREER_KEY,
  loadCareer,
  saveCareer,
} from "../../src/lib/store/career-store";
import { nextFixture, type SeasonFixture } from "../../src/lib/game/fixtures";
import type { CareerState } from "../../src/lib/data/types";
import type { StoredMatchResult } from "../../src/app/play/types";

beforeEach(() => {
  window.localStorage.clear();
});

function makeGame(slot: number, name = "Pelatih Game"): CareerGame {
  const draft = defaultDraft();
  return createCareerGame(
    {
      ...draft,
      manager: { ...draft.manager, name },
      nations: ["Inggris"],
      clubId: "premier-league:arsenal",
      clubName: "Arsenal",
      leagueIds: ["premier-league"],
    },
    { slot },
  );
}

function makeLegacy(week = 1): CareerState {
  return {
    manager: { name: "Pelatih Lama" },
    contract: { clubId: ARSENAL },
    season: "2026/27",
    week,
    lineup: {},
    bench: [],
    tactics: [],
    activeTacticId: null,
    playerDevelopment: {},
    log: [],
  } as unknown as CareerState;
}

const ARSENAL = "premier-league:arsenal";
const CHELSEA = "premier-league:chelsea";
/** FixtureId game (deterministik per klub + musim — sama di semua karier). */
const GAME_FIXTURE = `2026/27|r1|${ARSENAL}-vs-${CHELSEA}`;
const LEGACY_FIXTURE = `${ARSENAL}-vs-${CHELSEA}-w1`;

function makeCareerResult(
  matchId: string,
  fixtureId: string,
  overrides: Partial<StoredMatchResult> = {},
): StoredMatchResult {
  return {
    matchId,
    source: "career",
    fixtureId,
    homeClubId: ARSENAL,
    awayClubId: CHELSEA,
    homeName: "Arsenal",
    awayName: "Chelsea",
    score: [2, 1],
    difficulty: "professional",
    durationMinutes: 90,
    stadium: "Stadion Utama",
    weather: "clear",
    mode: "coach",
    engine: "simulated",
    playedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("activeCareerId", () => {
  it("tanpa karier → null; hanya legacy → key legacy; karier game → key slot", () => {
    expect(activeCareerId()).toBe(null);
    saveCareer(makeLegacy());
    expect(activeCareerId()).toBe(CAREER_KEY);
    saveGameCareer(makeGame(2));
    expect(activeCareerId()).toBe("coachline:game:career:2");
  });
});

describe("saveMatchResult menstempel careerId", () => {
  it("hasil career karier game aktif distempel key slot-nya", () => {
    saveGameCareer(makeGame(1));
    const out = saveMatchResult(makeCareerResult("m-a1", GAME_FIXTURE));
    expect(out.settlement).toBe("settled");
    const stored = loadMatchResults().find((r) => r.matchId === "m-a1");
    expect(stored?.careerId).toBe("coachline:game:career:1");
    // Settlement masuk ke game.results karier itu (sumber kebenaran).
    expect(loadGameCareer(1)?.results.map((r) => r.fixtureId)).toContain(
      GAME_FIXTURE,
    );
  });

  it("hasil career karier legacy distempel key legacy", () => {
    saveCareer(makeLegacy());
    const out = saveMatchResult(makeCareerResult("m-leg1", LEGACY_FIXTURE));
    expect(out.settlement).toBe("settled");
    expect(
      loadMatchResults().find((r) => r.matchId === "m-leg1")?.careerId,
    ).toBe(CAREER_KEY);
    expect(loadMatchResultsForCareer(CAREER_KEY).map((r) => r.matchId)).toEqual([
      "m-leg1",
    ]);
    // Settlement masuk ke ledger karier legacy (bukti per-karier
    // untuk gate mayAdvanceWeek di /training).
    expect(loadCareer()?.settledMatchIds).toContain("m-leg1");
  });

  it("careerId eksplisit pemanggil tidak ditimpa", () => {
    saveGameCareer(makeGame(1));
    saveMatchResult(
      makeCareerResult("m-exp", GAME_FIXTURE, {
        careerId: "coachline:game:career:9",
      }),
    );
    expect(
      loadMatchResults().find((r) => r.matchId === "m-exp")?.careerId,
    ).toBe("coachline:game:career:9");
  });

  it("hasil quick/classic tidak distempel", () => {
    saveGameCareer(makeGame(1));
    saveMatchResult({
      ...makeCareerResult("m-q1", GAME_FIXTURE),
      source: "quick",
      fixtureId: undefined,
    });
    expect(
      loadMatchResults().find((r) => r.matchId === "m-q1")?.careerId,
    ).toBeUndefined();
  });
});

describe("soft-lock lintas slot: dua karier, fixture sama", () => {
  it("hasil karier A tidak muncul/mengunci fixture di karier B", () => {
    // Karier A (slot 1) memainkan Pekan 1.
    const gameA = makeGame(1, "Pelatih A");
    saveGameCareer(gameA);
    saveMatchResult(makeCareerResult("m-a1", GAME_FIXTURE));

    // Karier B (slot 2), klub + musim SAMA → fixtureId identik.
    const gameB = makeGame(2, "Pelatih B");
    saveGameCareer(gameB);
    setActiveGameCareer(2);
    expect(loadUnifiedCareer().game?.slot).toBe(2);

    const idB = careerIdForGame(gameB);
    // B tidak punya hasil apa pun untuk fixture ini.
    expect(loadGameCareer(2)?.results).toEqual([]);
    expect(findResultByFixture(GAME_FIXTURE, idB)).toBeUndefined();
    expect(loadMatchResultsForCareer(idB)).toEqual([]);
    expect(
      playedFixtureIdsForGameCareer(loadGameCareer(2)?.results, idB).has(
        GAME_FIXTURE,
      ),
    ).toBe(false);
    // Pembaca tanpa scope (tampilan non-karier) tetap melihat hasil lama.
    expect(findResultByFixture(GAME_FIXTURE)?.matchId).toBe("m-a1");
  });

  it("Continue karier baru tidak terblokir hasil karier lama", () => {
    const gameA = makeGame(1, "Pelatih A");
    saveGameCareer(gameA);
    saveMatchResult(makeCareerResult("m-a1", GAME_FIXTURE));

    const gameB = makeGame(2, "Pelatih B");
    saveGameCareer(gameB);
    setActiveGameCareer(2);
    const fresh = loadGameCareer(2)!;
    // Fixture B hari ini (tanggal mulai karier) — persis yang dicek
    // gate Continue di CareerHubRoute (game.results, per-karier).
    const fixtures: SeasonFixture[] = [
      {
        id: GAME_FIXTURE,
        round: 1,
        date: fresh.currentDate,
        homeClubId: ARSENAL,
        awayClubId: CHELSEA,
        homeName: "Arsenal",
        awayName: "Chelsea",
        season: "2026/27",
      },
    ];
    const next = nextFixture(fixtures, ARSENAL, fresh.currentDate);
    expect(next?.id).toBe(GAME_FIXTURE);
    // Gate: laga hari ini belum dimainkan karier B → Continue berhenti
    // dengan ajakan mainkan laga (bukan "sudah dimainkan", bukan lompat).
    const playedByGate = fresh.results.some((r) => r.fixtureId === next?.id);
    expect(playedByGate).toBe(false);
    // Dan halaman laga karier B mengizinkan memainkan fixture itu.
    expect(
      playedFixtureIdsForGameCareer(
        fresh.results,
        careerIdForGame(fresh),
      ).has(GAME_FIXTURE),
    ).toBe(false);
  });
});

describe("hasil lama tanpa careerId (legacy tak ber-scope)", () => {
  it("tidak memblokir fixture karier game mana pun", () => {
    // Hasil lama: tersimpan saat tidak ada karier aktif → tanpa stempel.
    saveMatchResult(makeCareerResult("m-old", GAME_FIXTURE));
    expect(
      loadMatchResults().find((r) => r.matchId === "m-old")?.careerId,
    ).toBeUndefined();

    const gameA = makeGame(1, "Pelatih A");
    saveGameCareer(gameA);
    const idA = careerIdForGame(gameA);
    expect(findResultByFixture(GAME_FIXTURE, idA)).toBeUndefined();
    expect(loadMatchResultsForCareer(idA)).toEqual([]);
    expect(
      playedFixtureIdsForGameCareer(
        loadGameCareer(1)?.results,
        idA,
      ).has(GAME_FIXTURE),
    ).toBe(false);
  });

  it("tetap dihitung untuk karier legacy lewat ledger-nya (kompatibilitas save lama)", () => {
    saveMatchResult(makeCareerResult("m-old-leg", LEGACY_FIXTURE));
    const found = loadLegacyCareerResults(["m-old-leg"]);
    expect(found.map((r) => r.matchId)).toEqual(["m-old-leg"]);
    expect(playedFixtureIdsForLegacyCareer(["m-old-leg"]).has(LEGACY_FIXTURE)).toBe(
      true,
    );
  });
});

describe("ledger karier legacy", () => {
  it("hasil karier game yang ikut ter-settlement ke legacy dikecualikan", () => {
    // Hasil legacy (tanpa stempel) + hasil karier game (berstempel),
    // keduanya tercatat di ledger legacy (write-back settlement).
    saveMatchResult(makeCareerResult("m-old-leg", LEGACY_FIXTURE));
    const gameA = makeGame(1, "Pelatih A");
    saveGameCareer(gameA);
    saveMatchResult(makeCareerResult("m-game", GAME_FIXTURE));

    const ledger = ["m-old-leg", "m-game"];
    expect(loadLegacyCareerResults(ledger).map((r) => r.matchId)).toEqual([
      "m-old-leg",
    ]);
    const played = playedFixtureIdsForLegacyCareer(ledger);
    expect(played.has(LEGACY_FIXTURE)).toBe(true);
    expect(played.has(GAME_FIXTURE)).toBe(false);
  });

  it("gate mayAdvanceWeek legacy memakai ledger, bukan store global", () => {
    // Karier legacy sendiri memainkan pekan 1 (hasil lama tanpa
    // stempel, tercatat di ledger-nya) → pekan boleh maju.
    saveMatchResult(makeCareerResult("m-leg", LEGACY_FIXTURE));
    expect(playedFixtureIdsForLegacyCareer(["m-leg"]).has(LEGACY_FIXTURE)).toBe(
      true,
    );
    // Karier game memainkan fixture format game; walau matchId-nya
    // tercatat di ledger legacy (write-back settlement), pekan legacy
    // TIDAK BOLEH maju karena itu.
    const gameA = makeGame(1, "Pelatih A");
    saveGameCareer(gameA);
    saveMatchResult(makeCareerResult("m-game", GAME_FIXTURE));
    expect(playedFixtureIdsForLegacyCareer(["m-game"]).has(GAME_FIXTURE)).toBe(
      false,
    );
    expect(playedFixtureIdsForLegacyCareer(["m-game"]).has(LEGACY_FIXTURE)).toBe(
      false,
    );
    expect(
      playedFixtureIdsForLegacyCareer(["m-leg", "m-game"]).has(LEGACY_FIXTURE),
    ).toBe(true);
  });
});
