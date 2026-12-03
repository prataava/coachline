// COACHLINE — Unit test: klasemen hari yang sama (Batch 1 ROOT).
// computeLeagueTable harus menghitung fixture yang tanggalnya SAMA
// dengan currentDate (dulu dikecualikan — hasil hari ini baru tampil
// setelah Continue).
import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  buildSeasonFixtures,
  computeLeagueTable,
  firstSaturdayOnOrAfter,
  isMatchDay,
  nextFixture,
} from "./fixtures";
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
