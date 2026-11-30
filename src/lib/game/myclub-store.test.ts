// COACHLINE Phase 3 — Unit test My Club store.
import { beforeEach, describe, expect, it } from "vitest";
import {
  DIFFICULTY_META,
  FACILITY_META,
  MAX_MYCLUB_SLOTS,
  advanceMatch,
  advanceSeason,
  annualWages,
  canProceed,
  createMyClub,
  defaultDraft,
  deleteMyClub,
  facilityUpgradeCost,
  generatePlayer,
  generateSquad,
  initialsFromName,
  listMyClubSlots,
  loadActiveMyClub,
  loadMyClub,
  saveMyClub,
  squadPlayerFromReal,
  upgradeFacility,
  validateDraft,
  type MyClubDraft,
} from "./myclub-store";

function validDraft(): MyClubDraft {
  return {
    ...defaultDraft(),
    name: "FC Nusantara United",
    shortName: "NSU",
    crest: {
      shape: "shield",
      pattern: "stripes",
      primary: "#15803d",
      secondary: "#f8fafc",
      accent: "#ca8a04",
      initials: "NSU",
    },
    stadiumName: "Stadion Nusantara",
    capacity: 25000,
    leagueId: "premier-league",
    leagueName: "Premier League",
    squad: generateSquad("test-club", 22, 1),
    manager: {
      name: "Pelatih Uji",
      age: 40,
      nationality: "Indonesia",
      license: "Lisensi B",
    },
    difficulty: "normal",
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("initialsFromName", () => {
  it("mengambil huruf awal kata (maks 3, tanpa kata FC)", () => {
    expect(initialsFromName("FC Nusantara United")).toBe("N");
    expect(initialsFromName("Persatuan Sepak Bola Garuda")).toBe("PSB");
    expect(initialsFromName("Garuda")).toBe("G");
  });
});

describe("validateDraft", () => {
  it("draft kosong gagal di banyak langkah", () => {
    const errors = validateDraft(defaultDraft());
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.step === 0)).toBe(true);
    expect(errors.some((e) => e.step === 5)).toBe(true);
    expect(errors.some((e) => e.step === 6)).toBe(true);
    expect(errors.some((e) => e.step === 7)).toBe(true);
  });

  it("draft valid lolos semua langkah", () => {
    expect(validateDraft(validDraft())).toEqual([]);
    for (let step = 0; step <= 9; step++) {
      expect(canProceed(validDraft(), step)).toBe(true);
    }
  });

  it("skuad tanpa kiper ditolak", () => {
    const draft = validDraft();
    draft.squad = (draft.squad ?? []).filter((p) => p.position !== "GK");
    expect(validateDraft(draft).some((e) => e.step === 6)).toBe(true);
  });

  it("skuad di bawah 18 pemain ditolak", () => {
    const draft = validDraft();
    draft.squad = (draft.squad ?? []).slice(0, 10);
    expect(validateDraft(draft).some((e) => e.message.includes("minimal 18"))).toBe(true);
  });
});

describe("generatePlayer / generateSquad", () => {
  it("pemain generated selalu berlabel generated dan deterministik", () => {
    const a = generatePlayer("seed-1|GK", "GK", 1);
    const b = generatePlayer("seed-1|GK", "GK", 1);
    expect(a).toEqual(b);
    expect(a.source).toBe("generated");
    expect(a.overall).toBeGreaterThanOrEqual(40);
    expect(a.overall).toBeLessThanOrEqual(85);
    expect(a.potential).toBeGreaterThanOrEqual(a.overall);
  });

  it("akademi level tinggi menghasilkan OVR lebih tinggi", () => {
    const low = generateSquad("youth-test", 22, 1);
    const high = generateSquad("youth-test", 22, 5);
    const avg = (s: typeof low) =>
      s.reduce((sum, p) => sum + p.overall, 0) / s.length;
    expect(avg(high)).toBeGreaterThan(avg(low));
  });

  it("skuad generated 22 pemain: 3 GK, total 22, nomor 1–22", () => {
    const squad = generateSquad("squad-test", 22, 1);
    expect(squad.length).toBe(22);
    expect(squad.filter((p) => p.position === "GK").length).toBe(3);
    expect(squad.every((p) => p.source === "generated")).toBe(true);
    expect(squad.map((p) => p.number)).toEqual(
      Array.from({ length: 22 }, (_, i) => i + 1),
    );
  });
});

describe("squadPlayerFromReal", () => {
  it("pemain database nyata dipertahankan sebagai source real", () => {
    const p = squadPlayerFromReal({
      id: "p1",
      name: "Pemain Nyata",
      position: "FW",
      detail: "ST",
      number: 9,
      nationality: "Indonesia",
      age: 25,
      overall: 80,
      potential: 85,
      marketValue: 50_000_000,
      salary: 2_000_000,
    });
    expect(p.source).toBe("real");
    expect(p.realPlayerId).toBe("p1");
    expect(p.name).toBe("Pemain Nyata");
  });
});

describe("createMyClub", () => {
  it("membuat klub lengkap dari draft valid", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    expect(club.name).toBe("FC Nusantara United");
    expect(club.shortName).toBe("NSU");
    expect(club.balance).toBe(DIFFICULTY_META.normal.startingBalance);
    expect(club.transferBudget).toBe(
      Math.round(DIFFICULTY_META.normal.startingBalance * 0.5),
    );
    expect(club.wageBudget).toBe(
      Math.round(annualWages(club.squad) * 1.15),
    );
    expect(club.facilities).toEqual({
      training: 1,
      youth: 1,
      medical: 1,
      scouting: 1,
      stadium: 1,
    });
    expect(club.squad.length).toBe(22);
    expect(club.season).toBe("2026/27");
    expect(club.objectives.length).toBe(3);
  });

  it("melempar bila draft tidak valid", () => {
    expect(() => createMyClub(defaultDraft(), { slot: 1 })).toThrow();
  });

  it("melempar bila slot di luar 1–5", () => {
    expect(() => createMyClub(validDraft(), { slot: 0 })).toThrow();
    expect(() => createMyClub(validDraft(), { slot: MAX_MYCLUB_SLOTS + 1 })).toThrow();
  });
});

describe("upgradeFacility", () => {
  it("mengurangi kas tepat sebesar biaya dan menaikkan level + efek moral", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const cost = facilityUpgradeCost("training", 1);
    expect(cost).toBe(FACILITY_META.find((f) => f.id === "training")!.baseCost);
    const before = club.balance;
    const moraleBefore = club.morale;
    const result = upgradeFacility(club, "training");
    expect(result.ok).toBe(true);
    expect(result.cost).toBe(cost);
    expect(result.club.balance).toBe(before - cost);
    expect(result.club.facilities.training).toBe(2);
    expect(result.club.morale).toBe(moraleBefore + 2);
    expect(result.club.objectives.find((o) => o.id === "obj-facility")!.done).toBe(true);
  });

  it("upgrade stadion menambah kapasitas 5.000", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const result = upgradeFacility(club, "stadium");
    expect(result.ok).toBe(true);
    expect(result.club.capacity).toBe(club.capacity + 5000);
    expect(result.cost).toBe(2_000_000);
  });

  it("gagal tanpa mengubah state bila kas tidak cukup", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const poor = { ...club, balance: 100 };
    const result = upgradeFacility(poor, "training");
    expect(result.ok).toBe(false);
    expect(result.club.balance).toBe(100);
    expect(result.club.facilities.training).toBe(1);
  });

  it("gagal di level maksimal", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const maxed = {
      ...club,
      facilities: { ...club.facilities, medical: 5 },
    };
    const result = upgradeFacility(maxed, "medical");
    expect(result.ok).toBe(false);
    expect(result.club.facilities.medical).toBe(5);
  });
});

describe("advanceMatch / advanceSeason", () => {
  it("kemenangan menambah poin 3, moral naik, dan mengubah kas", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const next = advanceMatch(club, "win");
    expect(next.matchesPlayed).toBe(1);
    expect(next.wins).toBe(1);
    expect(next.points).toBe(3);
    expect(next.morale).toBe(club.morale + 3);
    expect(next.balance).not.toBe(club.balance);
    expect(next.currentDate).not.toBe(club.currentDate);
    expect(next.log.length).toBe(club.log.length + 1);
  });

  it("kekalahan mengurangi moral dan menambah kolom kalah", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const next = advanceMatch(club, "loss");
    expect(next.losses).toBe(1);
    expect(next.points).toBe(0);
    expect(next.morale).toBe(club.morale - 3);
  });

  it("hasil tanpa argumen deterministik untuk klub + nomor laga yang sama", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const a = advanceMatch(club);
    const b = advanceMatch(club);
    expect(a).toEqual(b);
  });

  it("advanceSeason menerapkan daftar hasil berurutan", () => {
    const club = createMyClub(validDraft(), { slot: 1 });
    const next = advanceSeason(club, ["win", "draw", "loss"]);
    expect(next.matchesPlayed).toBe(3);
    expect(next.wins).toBe(1);
    expect(next.draws).toBe(1);
    expect(next.losses).toBe(1);
    expect(next.points).toBe(4);
  });
});

describe("storage (localStorage key BARU coachline:game:myclub:*)", () => {
  it("save → load → active round-trip, lalu delete", () => {
    const club = createMyClub(validDraft(), { slot: 2 });
    saveMyClub(club);
    expect(loadMyClub(2)?.name).toBe("FC Nusantara United");
    expect(loadActiveMyClub()?.slot).toBe(2);
    expect(listMyClubSlots().map((s) => s.slot)).toEqual([2]);
    // Key lama tidak tersentuh.
    expect(window.localStorage.getItem("coachline:game:career:active")).toBeNull();
    deleteMyClub(2);
    expect(loadMyClub(2)).toBeNull();
    expect(listMyClubSlots()).toEqual([]);
    expect(loadActiveMyClub()).toBeNull();
  });
});
