// COACHLINE Phase 3 — Unit test Player Career store.
import { describe, expect, it } from "vitest";
import {
  advanceWeek,
  applyTraining,
  clearPendingPlayedMatch,
  computeOverall,
  createPlayerCareer,
  deletePlayerCareer,
  generateTransferOffers,
  listPlayerCareerSlots,
  loadActivePlayerCareer,
  loadPendingPlayedMatch,
  loadPlayerCareer,
  negotiateContract,
  requestTransfer,
  respondToOffer,
  savePendingPlayedMatch,
  savePlayerCareer,
  validateDraft,
  type PlayerCareer,
  type PlayerCareerDraft,
} from "./player-career-store";

function baseDraft(overrides: Partial<PlayerCareerDraft> = {}): PlayerCareerDraft {
  return {
    name: "Pemain Uji",
    age: 18,
    heightCm: 182,
    weightKg: 74,
    nationality: "Indonesia",
    preferredFoot: "Kanan",
    position: "FW",
    detail: "ST",
    academy: "club",
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    build: "Atletis",
    leagueId: "premier-league",
    clubId: "premier-league:arsenal",
    clubName: "Arsenal",
    leagueName: "Premier League",
    agentName: "Agen Uji",
    contractYears: 3,
    shirtNumber: 9,
    ...overrides,
  };
}

function makeCareer(overrides: Partial<PlayerCareerDraft> = {}): PlayerCareer {
  return createPlayerCareer(baseDraft(overrides), {
    slot: 1,
    clubReputation: 85,
    clubFacilities: 85,
  });
}

describe("validateDraft", () => {
  it("menolak nama pendek, umur di luar 16–35, dan tanpa klub", () => {
    const errors = validateDraft({ ...baseDraft(), name: "Ab", age: 40, clubId: undefined });
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });

  it("menerima draf lengkap", () => {
    expect(validateDraft(baseDraft())).toEqual([]);
  });
});

describe("createPlayerCareer", () => {
  it("menghasilkan overall 45–75 dan potential >= overall, deterministik", () => {
    const a = makeCareer();
    const b = makeCareer();
    expect(a.overall).toBeGreaterThanOrEqual(45);
    expect(a.overall).toBeLessThanOrEqual(75);
    expect(a.potential).toBeGreaterThanOrEqual(a.overall);
    expect(a.potential).toBeLessThanOrEqual(94);
    expect(a.attributes).toEqual(b.attributes);
    expect(a.overall).toBe(b.overall);
    expect(computeOverall(a.position, a.attributes)).toBe(a.overall);
  });

  it("pemain muda punya potential lebih tinggi daripada pemain tua", () => {
    const young = makeCareer({ age: 17 });
    const old = makeCareer({ age: 30 });
    expect(young.potential - young.overall).toBeGreaterThan(
      old.potential - old.overall,
    );
  });

  it("striker unggul finishing dibanding tackling (profil posisi)", () => {
    const fw = makeCareer();
    expect((fw.attributes.finishing ?? 0) - (fw.attributes.tackling ?? 0)).toBeGreaterThan(0);
  });

  it("status awal masuk akal dari overall", () => {
    const c = makeCareer();
    expect(["Starter", "Rotasi", "Cadangan", "Akademi"]).toContain(c.squadStatus);
  });

  it("kontrak awal: gaji > 0, sisa tahun = durasi, tidak expired", () => {
    const c = makeCareer({ contractYears: 4 });
    expect(c.contract.salaryPerYear).toBeGreaterThan(0);
    expect(c.contract.yearsLeft).toBe(4);
    expect(c.contract.expired).toBe(false);
  });
});

describe("applyTraining", () => {
  it("menaikkan atribut fokus secara terukur dan menaikkan kelelahan", () => {
    const c = makeCareer();
    const before = c.attributes.finishing ?? 0;
    const { career, gains } = applyTraining(c, "finishing", 3);
    expect((career.attributes.finishing ?? 0)).toBeGreaterThan(before);
    expect(gains.finishing).toBeGreaterThan(0);
    expect(career.fatigue).toBeGreaterThan(c.fatigue);
    expect(career.overall).toBeGreaterThanOrEqual(c.overall);
  });

  it("intensitas 3 memberi kenaikan lebih besar daripada intensitas 1", () => {
    const c = makeCareer();
    const hard = applyTraining(c, "finishing", 3).gains.finishing ?? 0;
    const light = applyTraining(c, "finishing", 1).gains.finishing ?? 0;
    expect(hard).toBeGreaterThan(light);
  });

  it("pemain muda berkembang lebih cepat daripada pemain tua", () => {
    const young = applyTraining(makeCareer({ age: 18 }), "finishing", 2).gains.finishing ?? 0;
    const old = applyTraining(makeCareer({ age: 31 }), "finishing", 2).gains.finishing ?? 0;
    expect(young).toBeGreaterThan(old);
  });

  it("fokus tidak dikenal tidak mengubah karier", () => {
    const c = makeCareer();
    const { career, gains } = applyTraining(c, "tidak-ada", 2);
    expect(career).toBe(c);
    expect(gains).toEqual({});
  });
});

describe("advanceWeek", () => {
  it("deterministik: minggu yang sama dari state yang sama = hasil sama", () => {
    const base = makeCareer();
    const a = advanceWeek(base, { focusId: "finishing", intensity: 2 });
    const b = advanceWeek(base, { focusId: "finishing", intensity: 2 });
    expect(a.report).toEqual(b.report);
    expect(a.career).toEqual(b.career);
  });

  it("memajukan tanggal 7 hari, minggu +1, dan mencatat log", () => {
    const c = makeCareer();
    const { career, report } = advanceWeek(c, { focusId: "physical", intensity: 2 });
    expect(career.currentDate).toBe("2026-07-08");
    expect(career.week).toBe(2);
    expect(report.week).toBe(1);
    expect(career.log.length).toBeGreaterThan(c.log.length);
  });

  it("latihan di dalam minggu menaikkan atribut fokus", () => {
    const c = makeCareer();
    const before = c.attributes.passing ?? 0;
    const { career, report } = advanceWeek(c, { focusId: "passing", intensity: 3 });
    expect((career.attributes.passing ?? 0)).toBeGreaterThan(before);
    expect(report.trainingGains.passing).toBeGreaterThan(0);
  });

  it("cedera: minggu pemulihan tanpa laga, minggu cedera berkurang", () => {
    const c = makeCareer();
    const injured: PlayerCareer = {
      ...c,
      injuryWeeksLeft: 2,
      injuryDescription: "Cedera otot.",
    };
    const { career, report } = advanceWeek(injured, { focusId: "physical", intensity: 1 });
    expect(report.minutes).toBe(0);
    expect(report.rating).toBeNull();
    expect(career.injuryWeeksLeft).toBe(1);
  });

  it("akhir musim (minggu 52) menutup musim: riwayat + reset statistik musim", () => {
    const c = makeCareer();
    const end: PlayerCareer = { ...c, week: 52 };
    const { career, report } = advanceWeek(end, { focusId: "mental", intensity: 1 });
    expect(report.seasonEnded).toBe(true);
    expect(career.week).toBe(1);
    expect(career.season).toBe("2027/28");
    expect(career.history.length).toBe(1);
    expect(career.seasonStats.appearances).toBe(0);
    expect(career.contract.yearsLeft).toBe(2);
  });
});

describe("transfer & kontrak", () => {
  it("generateTransferOffers: 1–3 tawaran, bukan dari klub sendiri", () => {
    const c = makeCareer();
    const clubs = [
      { id: "premier-league:chelsea", name: "Chelsea", leagueName: "Premier League", reputation: 86 },
      { id: "premier-league:arsenal", name: "Arsenal", leagueName: "Premier League", reputation: 85 },
      { id: "la-liga:real-madrid", name: "Real Madrid", leagueName: "La Liga", reputation: 95 },
      { id: "serie-a:inter", name: "Inter", leagueName: "Serie A", reputation: 84 },
    ];
    const offers = generateTransferOffers(c, clubs);
    expect(offers.length).toBeGreaterThanOrEqual(1);
    expect(offers.length).toBeLessThanOrEqual(3);
    expect(offers.every((o) => o.clubId !== c.clubId)).toBe(true);
    expect(offers.every((o) => o.salaryPerYear > 0)).toBe(true);
  });

  it("requestTransfer menurunkan hubungan pelatih", () => {
    const c = makeCareer();
    const next = requestTransfer(c);
    expect(next.transferRequested).toBe(true);
    expect(next.coachRelationship).toBeLessThan(c.coachRelationship);
  });

  it("respondToOffer terima → pindah klub + kontrak baru; tolak → klub tetap", () => {
    const c = makeCareer();
    const offers = generateTransferOffers(c, [
      { id: "premier-league:chelsea", name: "Chelsea", leagueName: "Premier League", reputation: 86 },
      { id: "serie-a:inter", name: "Inter", leagueName: "Serie A", reputation: 84 },
    ]);
    const moved = respondToOffer(c, offers[0], true);
    expect(moved.clubName).toBe(offers[0].clubName);
    expect(moved.contract.salaryPerYear).toBe(offers[0].salaryPerYear);
    expect(moved.squadStatus).toBe("Rotasi");
    const stayed = respondToOffer(c, offers[0], false);
    expect(stayed.clubName).toBe(c.clubName);
  });

  it("negotiateContract: gaji di bawah batas diterima, di atas batas ditolak + counter", () => {
    const c = makeCareer();
    const ok = negotiateContract(c, { salaryPerYear: 100000, durationYears: 3 });
    expect(ok.accepted).toBe(true);
    expect(ok.career.contract.salaryPerYear).toBe(100000);
    expect(ok.career.contract.expired).toBe(false);
    const no = negotiateContract(c, { salaryPerYear: 99999999, durationYears: 3 });
    expect(no.accepted).toBe(false);
    expect(no.counterSalary).not.toBeNull();
    expect((no.counterSalary ?? 0)).toBeLessThan(99999999);
  });
});

describe("storage (localStorage key BARU)", () => {
  it("save → load → active → delete round-trip; key lama tidak tersentuh", () => {
    window.localStorage.clear();
    const c = makeCareer();
    savePlayerCareer(c);
    expect(window.localStorage.getItem("coachline:game:player-career:1")).not.toBeNull();
    expect(window.localStorage.getItem("coachline:game:career:1")).toBeNull();
    const loaded = loadPlayerCareer(1);
    expect(loaded?.name).toBe("Pemain Uji");
    expect(loaded?.overall).toBe(c.overall);
    expect(loadActivePlayerCareer()?.name).toBe("Pemain Uji");
    expect(listPlayerCareerSlots().length).toBe(1);
    deletePlayerCareer(1);
    expect(loadPlayerCareer(1)).toBeNull();
    expect(loadActivePlayerCareer()).toBeNull();
    expect(listPlayerCareerSlots()).toEqual([]);
  });
});

describe("advanceWeek dengan laga DIMAINKAN (Direct Play, skor nyata)", () => {
  const playedInput = {
    focusId: "finishing",
    intensity: 2 as const,
    opponentName: "Chelsea",
    opponentStrength: 80,
  };

  it("menang 3-0 → menit = durasi laga, rating tinggi, playedMatch=true, gol individu tetap 0 (jujur)", () => {
    const c = makeCareer();
    const { career: next, report } = advanceWeek(c, {
      ...playedInput,
      playedMatch: { homeScore: 3, awayScore: 0, isHome: true, durationMinutes: 20 },
    });
    expect(report.playedMatch).toBe(true);
    expect(report.playedScore).toEqual([3, 0]);
    expect(report.minutes).toBe(20);
    expect(report.rating).not.toBeNull();
    expect((report.rating ?? 0)).toBeGreaterThanOrEqual(6.5);
    expect(report.goals).toBe(0);
    expect(report.assists).toBe(0);
    expect(next.week).toBe(2);
    expect(next.seasonStats.appearances).toBe(1);
    expect(next.seasonStats.minutes).toBe(20);
  });

  it("kalah 0-3 → rating lebih rendah daripada menang 3-0 (skor nyata memengaruhi rating)", () => {
    const c = makeCareer();
    const win = advanceWeek(c, {
      ...playedInput,
      playedMatch: { homeScore: 3, awayScore: 0, isHome: true, durationMinutes: 20 },
    });
    const loss = advanceWeek(c, {
      ...playedInput,
      playedMatch: { homeScore: 0, awayScore: 3, isHome: true, durationMinutes: 20 },
    });
    expect((loss.report.rating ?? 99)).toBeLessThan(win.report.rating ?? 0);
    expect(loss.report.playedMatch).toBe(true);
  });

  it("tanpa playedMatch → laga simulasi (playedMatch=false)", () => {
    const c = makeCareer();
    const { report } = advanceWeek(c, playedInput);
    expect(report.playedMatch).toBe(false);
    expect(report.playedScore).toBeUndefined();
  });
});

describe("pending played match (localStorage)", () => {
  it("save → load → clear round-trip", () => {
    window.localStorage.clear();
    expect(loadPendingPlayedMatch()).toBeNull();
    savePendingPlayedMatch({
      matchId: "m-test-1",
      careerId: "pc-test",
      week: 3,
      season: "2026/27",
      opponentName: "Chelsea",
      opponentStrength: 80,
      opponentClubId: "premier-league:chelsea",
      isHome: true,
      durationMinutes: 20,
      focusId: "finishing",
      intensity: 2,
      createdAt: "2026-11-30T00:00:00.000Z",
    });
    const loaded = loadPendingPlayedMatch();
    expect(loaded?.matchId).toBe("m-test-1");
    expect(loaded?.opponentClubId).toBe("premier-league:chelsea");
    clearPendingPlayedMatch();
    expect(loadPendingPlayedMatch()).toBeNull();
  });
});
