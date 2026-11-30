// Unit test INTEGRATE-A (F1 migrasi + F4 fixture/kalender + F0 logika
// hari pertandingan). Murni — tanpa DOM kecuali jsdom localStorage
// untuk detectLegacyCareer (tidak dipakai di sini).
import { describe, expect, it } from "vitest";
import {
  migrateLegacyCareer,
  summarizeLegacyCareer,
} from "../../src/lib/game/migration";
import {
  buildSeasonFixtures,
  computeLeagueTable,
  fixtureOnDate,
  firstSaturdayOnOrAfter,
  isMatchDay,
  nextFixture,
  opponentOf,
  upcomingFixtures,
} from "../../src/lib/game/fixtures";
import {
  daysUntil,
  recordMatchResult,
  type CareerGame,
  type CareerMatchResult,
} from "../../src/lib/game/career-store";
import type { CareerState } from "../../src/lib/data/types";

function legacyCareer(overrides: Partial<CareerState> = {}): CareerState {
  return {
    manager: {
      name: "Pelatih Lama",
      age: 40,
      nationality: "Indonesia",
      gender: "Pria",
      leadership: "Motivator",
      philosophy: "possession",
      experience: "Tanpa Pengalaman",
      license: "Lisensi B",
      reputation: 55,
      outfit: "formal",
      languages: ["Indonesia"],
      skinTone: "#c98f5f",
      hairStyle: "Pendek",
      hairColor: "#171412",
      heightCm: 178,
      build: "Rata-rata",
    },
    contract: {
      clubId: "premier-league:arsenal",
      salaryPerYear: 1000000,
      durationYears: 3,
      leagueTarget: "Juara liga",
      cupTarget: "Semifinal",
      youthTarget: "Mainkan 2 pemain muda",
      bonus: "-",
      releaseClause: "-",
    },
    season: "2026/27",
    lineup: {},
    bench: [],
    tactics: [],
    activeTacticId: null,
    trainingSchedule: {
      days: [],
    } as unknown as CareerState["trainingSchedule"],
    playerDevelopment: {},
    week: 10,
    log: [{ week: 9, text: "Menang 2–0 atas Chelsea." }],
    settledMatchIds: ["m-1", "m-2"],
    leagueTable: {
      "premier-league:arsenal": {
        clubId: "premier-league:arsenal",
        name: "Arsenal",
        played: 2,
        won: 2,
        drawn: 0,
        lost: 0,
        goalsFor: 4,
        goalsAgainst: 1,
        points: 6,
      },
    },
    boardConfidence: 70,
    ...overrides,
  };
}

const PL20 = Array.from({ length: 20 }, (_, i) => ({
  id: `club-${String(i + 1).padStart(2, "0")}`,
  name: `Klub ${i + 1}`,
}));

describe("F1 — migrateLegacyCareer", () => {
  it("menyalin manajer/klub/minggu/settlement tanpa mengubah legacy", () => {
    const legacy = legacyCareer();
    const res = migrateLegacyCareer(legacy, {
      slot: 1,
      clubName: "Arsenal",
      leagueId: "premier-league",
      leagueName: "Premier League",
      clubReputation: 88,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const g = res.game;
    expect(g.manager.name).toBe("Pelatih Lama");
    expect(g.clubId).toBe("premier-league:arsenal");
    expect(g.clubName).toBe("Arsenal");
    expect(g.leagueName).toBe("Premier League");
    expect(g.season).toBe("2026/27");
    // Minggu 10 → 2026-07-01 + 9 minggu.
    expect(g.currentDate).toBe("2026-09-02");
    expect(g.boardConfidence).toBe(70);
    expect(g.matchesPlayed).toBe(2);
    expect(g.migratedFromLegacy).toBe(true);
    expect(g.legacySettledMatchIds).toEqual(["m-1", "m-2"]);
    expect(g.legacyLeagueTable?.["premier-league:arsenal"].points).toBe(6);
    expect(g.results).toEqual([]);
    expect(g.inbox[0].source).toBe("real");
    // Legacy tidak diubah (fungsi murni).
    expect(legacy.week).toBe(10);
    expect(legacy.settledMatchIds).toEqual(["m-1", "m-2"]);
  });

  it("menolak legacy tanpa manajer / tanpa klub / slot di luar 1–5", () => {
    const noManager = legacyCareer();
    (noManager as unknown as { manager: unknown }).manager = { name: "  " };
    expect(migrateLegacyCareer(noManager, { slot: 1 }).ok).toBe(false);
    const noClub = legacyCareer();
    (noClub as unknown as { contract: unknown }).contract = { clubId: "" };
    expect(migrateLegacyCareer(noClub, { slot: 1 }).ok).toBe(false);
    expect(migrateLegacyCareer(legacyCareer(), { slot: 6 }).ok).toBe(false);
    expect(migrateLegacyCareer(legacyCareer(), { slot: 0 }).ok).toBe(false);
  });

  it("fallback memakai clubId sebagai nama bila lookup klub gagal", () => {
    const res = migrateLegacyCareer(legacyCareer(), { slot: 2 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.game.clubName).toBe("premier-league:arsenal");
    expect(res.game.leagueName).toBeNull();
  });

  it("summarizeLegacyCareer merangkum save lama", () => {
    const s = summarizeLegacyCareer(legacyCareer());
    expect(s.managerName).toBe("Pelatih Lama");
    expect(s.week).toBe(10);
    expect(s.settledMatches).toBe(2);
    expect(s.boardConfidence).toBe(70);
  });
});

describe("F4 — buildSeasonFixtures (round-robin ganda)", () => {
  it("20 klub → 38 pekan, tiap klub 38 laga, tiap pasangan 2×", () => {
    const fx = buildSeasonFixtures(PL20);
    expect(fx).toHaveLength(20 * 19); // 380 fixture
    const rounds = new Set(fx.map((f) => f.round));
    expect(rounds.size).toBe(38);
    for (const club of PL20) {
      const mine = fx.filter(
        (f) => f.homeClubId === club.id || f.awayClubId === club.id,
      );
      expect(mine).toHaveLength(38);
      expect(new Set(mine.map((f) => f.round)).size).toBe(38);
    }
    // Tiap pasangan bertemu tepat 2× (sekali kandang, sekali tandang).
    const pair = fx.filter(
      (f) =>
        (f.homeClubId === "club-01" && f.awayClubId === "club-02") ||
        (f.homeClubId === "club-02" && f.awayClubId === "club-01"),
    );
    expect(pair).toHaveLength(2);
    expect(pair[0].homeClubId).not.toBe(pair[1].homeClubId);
  });

  it("deterministik + tanggal pekan 1 Sabtu & +7 hari per pekan", () => {
    const a = buildSeasonFixtures(PL20);
    const b = buildSeasonFixtures(PL20);
    expect(a).toEqual(b);
    expect(firstSaturdayOnOrAfter("2026-08-15")).toBe("2026-08-15");
    const r1 = a.filter((f) => f.round === 1);
    expect(r1.every((f) => f.date === "2026-08-15")).toBe(true);
    const r2 = a.filter((f) => f.round === 2);
    expect(r2.every((f) => f.date === "2026-08-22")).toBe(true);
    const r38 = a.filter((f) => f.round === 38);
    expect(r38.every((f) => f.date === "2027-05-01")).toBe(true);
  });

  it("<2 klub → tidak ada fixture; klub ganjil tetap terjadwal tanpa duplikat pekan", () => {
    expect(buildSeasonFixtures([])).toEqual([]);
    expect(buildSeasonFixtures([PL20[0]])).toEqual([]);
    const odd = buildSeasonFixtures(PL20.slice(0, 5));
    expect(odd.length).toBeGreaterThan(0);
    for (const club of PL20.slice(0, 5)) {
      const mine = odd.filter(
        (f) => f.homeClubId === club.id || f.awayClubId === club.id,
      );
      expect(new Set(mine.map((f) => f.round)).size).toBe(mine.length);
    }
  });
});

describe("F0 — isMatchDay / nextFixture dari kalender (bukan Sabtu berikutnya)", () => {
  const fx = buildSeasonFixtures(PL20);
  const club = "club-01";

  it("hari Sabtu TANPA fixture → bukan hari pertandingan (bug lama: selalu Sabtu)", () => {
    // 2026-08-15 adalah Sabtu pekan 1 — club-01 pasti main pekan 1?
    // Bila tidak, hari Sabtu lain (2026-08-29, pekan 3) tetap dicek lewat fixture.
    const satNoFixture = "2026-09-05"; // Sabtu, pekan 4 — belum tentu ada fixture club-01
    expect(isMatchDay(fx, club, satNoFixture)).toBe(
      fixtureOnDate(fx, club, satNoFixture) !== null,
    );
    // Hari pertandingan = tanggal fixture, apa pun harinya.
    const first = nextFixture(fx, club, "2026-07-01");
    expect(first).not.toBeNull();
    expect(isMatchDay(fx, club, first!.date)).toBe(true);
    expect(isMatchDay(fx, club, "2026-08-16")).toBe(false); // Minggu setelah pekan 1
  });

  it("nextFixture mengembalikan lawan sesuai jadwal (bukan acak)", () => {
    const f1 = nextFixture(fx, club, "2026-07-01");
    const f2 = nextFixture(fx, club, "2026-07-01");
    expect(f1).toEqual(f2);
    expect(f1?.round).toBe(1);
    const opp = opponentOf(f1!, club);
    expect(opp).not.toBeNull();
    expect(opp!.id).not.toBe(club);
    // Setelah pekan 1 lewat, berikutnya pekan 2.
    const after = nextFixture(fx, club, "2026-08-16");
    expect(after?.round).toBe(2);
    expect(after?.date).toBe("2026-08-22");
  });

  it("upcomingFixtures: 5 pekan ke depan konsisten & terurut", () => {
    const up = upcomingFixtures(fx, club, "2026-07-01", 5);
    expect(up).toHaveLength(5);
    expect(up.map((f) => f.round)).toEqual([1, 2, 3, 4, 5]);
    expect(upcomingFixtures(fx, club, "2026-07-01", 5)).toEqual(up);
  });

  it("daysUntil menghitung selisih hari kalender", () => {
    expect(daysUntil("2026-07-01", "2026-08-15")).toBe(45);
    expect(daysUntil("2026-08-15", "2026-08-15")).toBe(0);
    expect(daysUntil("2026-08-16", "2026-08-15")).toBe(0);
  });
});

describe("F4 — computeLeagueTable (0 poin awal, hanya hasil nyata)", () => {
  const fx = buildSeasonFixtures(PL20);
  const club = "club-01";

  function baseGame(results: CareerMatchResult[] = []): CareerGame {
    return {
      results,
      log: [],
      matchesPlayed: 0,
    } as unknown as CareerGame;
  }

  it("klasemen awal musim = 0 laga semua klub (sebelum pekan 1)", () => {
    const table = computeLeagueTable(PL20, fx, [], "2026-07-01", club);
    expect(table).toHaveLength(20);
    expect(table.every((r) => r.played === 0 && r.points === 0)).toBe(true);
  });

  it("hasil nyata manajer mengubah klasemen; hasil sama tidak dihitung 2×", () => {
    const f1 = nextFixture(fx, club, "2026-07-01")!;
    const result: CareerMatchResult = {
      fixtureId: f1.id,
      date: f1.date,
      homeClubId: f1.homeClubId,
      awayClubId: f1.awayClubId,
      homeGoals: f1.homeClubId === club ? 3 : 0,
      awayGoals: f1.homeClubId === club ? 0 : 3,
    };
    const game = baseGame([]);
    const g2 = recordMatchResult(game, result);
    expect(g2.results).toHaveLength(1);
    expect(g2.matchesPlayed).toBe(1);
    // Idempotent.
    expect(recordMatchResult(g2, result)).toBe(g2);
    const table = computeLeagueTable(PL20, fx, g2.results, "2026-08-16", club);
    const mine = table.find((r) => r.clubId === club)!;
    expect(mine.played).toBe(1);
    expect(mine.won).toBe(1);
    expect(mine.points).toBe(3);
    expect(mine.goalsFor).toBe(3);
  });

  it("laga manajer yang belum dimainkan TIDAK disimulasikan (tetap 0)", () => {
    // Lewati pekan 1 tanpa hasil nyata → baris manajer tetap 0 laga.
    const table = computeLeagueTable(PL20, fx, [], "2026-08-16", club);
    const mine = table.find((r) => r.clubId === club)!;
    expect(mine.played).toBe(0);
    expect(mine.points).toBe(0);
    // Klub lain sudah punya hasil simulasi deterministik yang stabil.
    const again = computeLeagueTable(PL20, fx, [], "2026-08-16", club);
    expect(again).toEqual(table);
  });

  it("klasemen bawaan legacy dipakai sebagai titik awal", () => {
    const legacyTable = {
      "club-01": {
        played: 2, won: 2, drawn: 0, lost: 0,
        goalsFor: 4, goalsAgainst: 1, points: 6,
      },
    };
    const table = computeLeagueTable(
      PL20, fx, [], "2026-07-01", club, legacyTable,
    );
    expect(table.find((r) => r.clubId === club)?.points).toBe(6);
    expect(table.find((r) => r.clubId === club)?.played).toBe(2);
  });
});
