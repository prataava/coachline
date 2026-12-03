// COACHLINE — Unit test: klasemen hari yang sama (Batch 1 ROOT).
// computeLeagueTable harus menghitung fixture yang tanggalnya SAMA
// dengan currentDate (dulu dikecualikan — hasil hari ini baru tampil
// setelah Continue).
import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  buildSeasonFixtures,
  computeLeagueTable,
  countUnmappedLegacyMatches,
  firstSaturdayOnOrAfter,
  isMatchDay,
  mapLegacyResultsToGameFixtures,
  nextFixture,
  playedGameFixtureIdsFromLegacy,
} from "./fixtures";
import type { StoredMatchResult } from "@/app/play/types";
import {
  addDays,
  advanceDate,
  createCareerGame,
  daysUntil,
  defaultDraft,
  type CareerMatchResult,
} from "./career-store";

const CLUBS = [
  { id: "club-a", name: "Klub A" },
  { id: "club-b", name: "Klub B" },
  { id: "club-c", name: "Klub C" },
  { id: "club-d", name: "Klub D" },
];

/** Replika persis handleAdvance di CareerHubRoute (bukan komponen). */
function advanceOnce(
  currentDate: string,
  fixtures: ReturnType<typeof buildSeasonFixtures>,
  clubId: string,
  game: ReturnType<typeof createCareerGame>,
): ReturnType<typeof createCareerGame> {
  const next = nextFixture(fixtures, clubId, currentDate);
  if (next && next.date > currentDate) {
    const days = daysUntil(currentDate, next.date);
    if (days > 0) {
      return advanceDate(game, days, { addDailyEvents: false });
    }
  }
  return advanceDate(game, 1);
}

function makeGame() {
  const draft = defaultDraft();
  return createCareerGame(
    {
      ...draft,
      manager: { ...draft.manager, name: "Pelatih" },
      nations: ["Inggris"],
      clubId: "club-a",
      clubName: "Klub A",
      leagueIds: ["liga-x"],
    },
    { slot: 1 },
  );
}

describe("tanggal UTC (audit live 3 Des 2026 — Continue macet di WIB)", () => {
  it("addDays tidak mundur sehari (1 Jul + 45 hari = 15 Agu)", () => {
    expect(addDays("2026-07-01", 45)).toBe("2026-08-15");
    expect(addDays("2026-08-15", 1)).toBe("2026-08-16");
    expect(addDaysIso("2026-08-15", 0)).toBe("2026-08-15");
    expect(addDaysIso("2026-08-15", 7)).toBe("2026-08-22");
  });

  it("pekan 1 jatuh Sabtu 15 Agu 2026", () => {
    expect(firstSaturdayOnOrAfter("2026-08-15")).toBe("2026-08-15");
    expect(firstSaturdayOnOrAfter("2026-08-12")).toBe("2026-08-15");
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    expect(fixtures.filter((f) => f.round === 1)[0].date).toBe("2026-08-15");
  });

  it("Continue 4x berturut-turut: tanggal maju tiap klik + sampai hari laga", () => {
    // Audit live: klik #1 1 Jul → 12 Agu lalu STUCK di 12 Agu
    // (klik 2/3/4 tidak berubah, Go To Match tak pernah aktif).
    // Penyebab: addDays/addDaysIso local→UTC mundur sehari di WIB.
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    let game = makeGame();
    expect(game.currentDate).toBe("2026-07-01");
    game = advanceOnce(game.currentDate, fixtures, "club-a", game);
    expect(game.currentDate).toBe("2026-08-15");
    game = advanceOnce(game.currentDate, fixtures, "club-a", game);
    expect(game.currentDate).toBe("2026-08-16");
    game = advanceOnce(game.currentDate, fixtures, "club-a", game);
    expect(game.currentDate).toBe("2026-08-22");
    game = advanceOnce(game.currentDate, fixtures, "club-a", game);
    expect(game.currentDate).toBe("2026-08-23");
  });

  it("hari pertandingan tercapai: isMatchDay true tepat di 15 Agu", () => {
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    let game = makeGame();
    game = advanceOnce(game.currentDate, fixtures, "club-a", game);
    expect(game.currentDate).toBe("2026-08-15");
    expect(isMatchDay(fixtures, "club-a", game.currentDate)).toBe(true);
  });
});

describe("jadwal deterministik (audit live #4)", () => {
  it("buildSeasonFixtures deterministik: input sama → jadwal identik", () => {
    const a = buildSeasonFixtures(CLUBS, "2026/27");
    const b = buildSeasonFixtures(CLUBS, "2026/27");
    expect(b).toEqual(a);
  });

  it("urutan input klub tidak mengubah jadwal (diurutkan by id)", () => {
    const shuffled = [CLUBS[2], CLUBS[0], CLUBS[3], CLUBS[1]];
    expect(buildSeasonFixtures(shuffled, "2026/27")).toEqual(
      buildSeasonFixtures(CLUBS, "2026/27"),
    );
  });

  it("lawan pekan 1 klub A stabil antar build", () => {
    const first = buildSeasonFixtures(CLUBS, "2026/27").find(
      (f) => f.round === 1 && (f.homeClubId === "club-a" || f.awayClubId === "club-a"),
    )!;
    const again = buildSeasonFixtures(CLUBS, "2026/27").find(
      (f) => f.round === 1 && (f.homeClubId === "club-a" || f.awayClubId === "club-a"),
    )!;
    expect(again.id).toBe(first.id);
  });
});

describe("computeLeagueTable — hasil hari yang sama", () => {
  it("hasil laga manajer HARI INI langsung masuk klasemen", () => {
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    // Cari fixture pertama klub A dan pakai tanggalnya sebagai "hari ini".
    const first = fixtures.find(
      (f) => f.homeClubId === "club-a" || f.awayClubId === "club-a",
    )!;
    const results: CareerMatchResult[] = [
      {
        fixtureId: first.id,
        date: first.date,
        homeClubId: first.homeClubId,
        awayClubId: first.awayClubId,
        homeGoals: first.homeClubId === "club-a" ? 2 : 0,
        awayGoals: first.homeClubId === "club-a" ? 0 : 2,
      },
    ];
    const table = computeLeagueTable(
      CLUBS,
      fixtures,
      results,
      first.date,
      "club-a",
    );
    const rowA = table.find((r) => r.clubId === "club-a")!;
    expect(rowA.played).toBe(1);
    expect(rowA.points).toBe(3);
    expect(rowA.goalsFor).toBe(2);
  });

  it("tanpa hasil, laga manajer hari ini belum dihitung (tidak disimulasi)", () => {
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    const first = fixtures.find(
      (f) => f.homeClubId === "club-a" || f.awayClubId === "club-a",
    )!;
    const table = computeLeagueTable(CLUBS, fixtures, [], first.date, "club-a");
    const rowA = table.find((r) => r.clubId === "club-a")!;
    expect(rowA.played).toBe(0);
    expect(rowA.points).toBe(0);
  });

  it("fixture BESOK tetap belum dihitung", () => {
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    const first = fixtures.find(
      (f) => f.homeClubId === "club-a" || f.awayClubId === "club-a",
    )!;
    const tomorrow = first.date;
    // currentDate = hari SEBELUM fixture pertama: semua 0.
    const table = computeLeagueTable(
      CLUBS,
      fixtures,
      [],
      "2026-08-14",
      "club-a",
    );
    expect(table.every((r) => r.played === 0)).toBe(true);
    expect(tomorrow).toBe("2026-08-15");
  });
});

describe("B5 — pemetaan legacy → game (read-time, konvensi A1)", () => {
  /** Hasil legacy minimal yang valid (field wajib StoredMatchResult). */
  function makeLegacyResult(
    overrides: Partial<StoredMatchResult> = {},
  ): StoredMatchResult {
    return {
      matchId: `m-${Math.random().toString(36).slice(2)}`,
      source: "career",
      homeName: "Klub A",
      awayName: "Klub B",
      score: [2, 1],
      difficulty: "beginner",
      durationMinutes: 90,
      stadium: "Stadion Utama",
      weather: "clear",
      mode: "coach",
      engine: "live",
      playedAt: "2026-09-01T10:00:00",
      ...overrides,
    };
  }

  /** Fixture game klub A vs klub B di kedua orientasi (double RR). */
  function homeAndAwayVsB() {
    const fixtures = buildSeasonFixtures(CLUBS, "2026/27");
    const home = fixtures.find(
      (f) => f.homeClubId === "club-a" && f.awayClubId === "club-b",
    )!;
    const away = fixtures.find(
      (f) => f.homeClubId === "club-b" && f.awayClubId === "club-a",
    )!;
    expect(home).toBeDefined();
    expect(away).toBeDefined();
    return { fixtures, home, away };
  }

  it("lawan sama + orientasi sama → ditandai", () => {
    const { fixtures, home } = homeAndAwayVsB();
    const legacy = [
      makeLegacyResult({ homeClubId: "club-a", awayClubId: "club-b" }),
    ];
    expect(playedGameFixtureIdsFromLegacy(fixtures, legacy, "club-a")).toEqual(
      new Set([home.id]),
    );
  });

  it("orientasi beda → leg sebaliknya TIDAK ditandai (tetap bisa dimainkan)", () => {
    const { fixtures, home, away } = homeAndAwayVsB();
    const legacy = [
      makeLegacyResult({ homeClubId: "club-a", awayClubId: "club-b" }),
    ];
    const played = playedGameFixtureIdsFromLegacy(fixtures, legacy, "club-a");
    expect(played.has(home.id)).toBe(true);
    expect(played.has(away.id)).toBe(false);
    // Kebalikannya: legacy tandang hanya menandai leg tandang.
    const legacyAway = [
      makeLegacyResult({ homeClubId: "club-b", awayClubId: "club-a" }),
    ];
    const playedAway = playedGameFixtureIdsFromLegacy(
      fixtures,
      legacyAway,
      "club-a",
    );
    expect(playedAway).toEqual(new Set([away.id]));
  });

  it("lawan beda → fixture lawan lain TIDAK ditandai", () => {
    const { fixtures, home } = homeAndAwayVsB();
    const vsC = fixtures.find(
      (f) => f.homeClubId === "club-a" && f.awayClubId === "club-c",
    )!;
    const legacy = [
      makeLegacyResult({ homeClubId: "club-a", awayClubId: "club-b" }),
    ];
    const played = playedGameFixtureIdsFromLegacy(fixtures, legacy, "club-a");
    expect(played.has(home.id)).toBe(true);
    expect(played.has(vsC.id)).toBe(false);
  });

  it("hasil tanpa fixtureId dan tanpa field klub → dihitung tidak terpeta", () => {
    const { fixtures } = homeAndAwayVsB();
    const legacy = [makeLegacyResult({})];
    const mapping = mapLegacyResultsToGameFixtures(fixtures, legacy, "club-a");
    expect(mapping.playedFixtureIds.size).toBe(0);
    expect(mapping.unmappedCount).toBe(1);
  });

  it("hasil tanpa field klub tapi fixtureId legacy ter-parse → terpeta (fallback parse)", () => {
    const { fixtures, home, away } = homeAndAwayVsB();
    // deriveFixtures: pekan ganjil = manajer kandang, genap = tandang.
    const odd = makeLegacyResult({ fixtureId: "club-a-vs-club-b-w1" });
    const even = makeLegacyResult({ fixtureId: "club-a-vs-club-b-w2" });
    expect(
      playedGameFixtureIdsFromLegacy(fixtures, [odd], "club-a"),
    ).toEqual(new Set([home.id]));
    expect(
      playedGameFixtureIdsFromLegacy(fixtures, [even], "club-a"),
    ).toEqual(new Set([away.id]));
    // Tanpa managerClubId, fixtureId legacy tidak bisa di-parse.
    const mapping = mapLegacyResultsToGameFixtures(fixtures, [odd], null);
    expect(mapping.playedFixtureIds.size).toBe(0);
    expect(mapping.unmappedCount).toBe(1);
  });

  it("hasil berstempel game dikecualikan (bukan laga legacy)", () => {
    const { fixtures } = homeAndAwayVsB();
    const legacy = [
      makeLegacyResult({
        homeClubId: "club-a",
        awayClubId: "club-b",
        careerId: "coachline:game:career:1",
      }),
    ];
    const mapping = mapLegacyResultsToGameFixtures(fixtures, legacy, "club-a");
    expect(mapping.playedFixtureIds.size).toBe(0);
    // Bukan laga lama — jangan dihitung sebagai "tidak bisa dipetakan".
    expect(mapping.unmappedCount).toBe(0);
  });

  it("lawan di luar liga → tidak terpeta", () => {
    const { fixtures } = homeAndAwayVsB();
    const legacy = [
      makeLegacyResult({ homeClubId: "club-a", awayClubId: "club-asing" }),
    ];
    const mapping = mapLegacyResultsToGameFixtures(fixtures, legacy, "club-a");
    expect(mapping.playedFixtureIds.size).toBe(0);
    expect(mapping.unmappedCount).toBe(1);
  });

  it("countUnmappedLegacyMatches: settled tanpa hasil + hasil tak-terpeta dijumlah", () => {
    const { fixtures } = homeAndAwayVsB();
    const settled = ["m-1", "m-2", "m-3"];
    // m-3 tidak punya pasangan di store → hanya 2 hasil sampai ke fungsi.
    const legacy = [
      makeLegacyResult({
        matchId: "m-1",
        homeClubId: "club-a",
        awayClubId: "club-b",
      }),
      makeLegacyResult({ matchId: "m-2" }), // tanpa klub/fixtureId
    ];
    const mapping = mapLegacyResultsToGameFixtures(fixtures, legacy, "club-a");
    expect(countUnmappedLegacyMatches(settled, legacy, mapping)).toBe(2);
    expect(countUnmappedLegacyMatches([], [], mapping)).toBe(
      mapping.unmappedCount,
    );
  });
});
