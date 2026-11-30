// Unit test Manager Career game store (Phase 3).
// localStorage disediakan jsdom; dibersihkan tiap test.
import { afterEach, describe, expect, it } from "vitest";
import {
  GAME_CAREER_ACTIVE_KEY,
  advanceDate,
  applyInboxChoice,
  canProceed,
  createCareerGame,
  defaultDraft,
  deleteGameCareer,
  generateLeagueTable,
  listGameCareerSlots,
  loadActiveGameCareer,
  loadGameCareer,
  saveGameCareer,
  validateDraft,
  type CareerDraft,
} from "../../src/lib/game/career-store";

afterEach(() => {
  window.localStorage.clear();
});

function validDraft(): CareerDraft {
  const d = defaultDraft();
  return {
    ...d,
    careerType: "club",
    teamType: "mens",
    managerGender: "Pria",
    nations: ["Inggris"],
    leagueIds: ["premier-league"],
    clubId: "arsenal",
    clubName: "Arsenal",
    leagueName: "Premier League",
    clubReputation: 88,
    manager: { ...d.manager, name: "Pelatih Uji", age: 40 },
  };
}

describe("validateDraft", () => {
  it("draf kosong tidak valid; draf lengkap valid", () => {
    expect(validateDraft({}).length).toBeGreaterThan(0);
    expect(validateDraft(validDraft())).toEqual([]);
  });

  it("Women's career diblokir jujur (data liga wanita tidak ada)", () => {
    const d = validDraft();
    d.careerType = "womens";
    const errors = validateDraft(d);
    expect(errors.some((e) => e.step === 0)).toBe(true);
    expect(errors[0].message).toMatch(/wanita/i);
    expect(canProceed(d, 0)).toBe(false);
  });

  it("International diblokir jujur (data timnas tidak lengkap)", () => {
    const d = validDraft();
    d.careerType = "international";
    expect(validateDraft(d).some((e) => e.step === 0)).toBe(true);
  });

  it("tim wanita di langkah 2 diblokir; tim pria lolos", () => {
    const d = validDraft();
    d.teamType = "womens";
    expect(validateDraft(d).some((e) => e.step === 1)).toBe(true);
    d.teamType = "mens";
    expect(validateDraft(d).some((e) => e.step === 1)).toBe(false);
  });

  it("nama kosong / umur di luar 25–70 tidak valid", () => {
    const d = validDraft();
    d.manager = { ...d.manager, name: "  " };
    expect(validateDraft(d).some((e) => e.step === 6)).toBe(true);
    d.manager = { ...d.manager, name: "Pelatih Uji", age: 20 };
    expect(validateDraft(d).some((e) => e.step === 6)).toBe(true);
  });

  it("klub wajib kecuali karier menganggur", () => {
    const d = validDraft();
    d.clubId = null;
    d.clubName = null;
    expect(validateDraft(d).some((e) => e.step === 4)).toBe(true);
    d.careerType = "unemployed";
    expect(validateDraft(d).some((e) => e.step === 4)).toBe(false);
  });
});

describe("createCareerGame", () => {
  it("membuat career valid + seed inbox (board, staf, pemain, media, suporter)", () => {
    const game = createCareerGame(validDraft(), {
      slot: 1,
      squadNames: ["Bukayo Saka", "Martin Ødegaard"],
      boardTarget: "Juara liga",
    });
    expect(game.clubName).toBe("Arsenal");
    expect(game.currentDate).toBe("2026-07-01");
    expect(game.boardConfidence).toBe(65); // difficulty normal
    expect(game.inbox.length).toBeGreaterThanOrEqual(5);
    expect(game.inbox.some((m) => m.category === "Direksi")).toBe(true);
    expect(game.inbox.some((m) => m.category === "Pemain")).toBe(true);
    expect(game.inbox.some((m) => m.title.includes("Bukayo Saka"))).toBe(true);
    expect(game.objectives[0].text).toMatch(/Juara liga/);
  });

  it("kesulitan mengubah kepercayaan dewan + anggaran", () => {
    const easy = createCareerGame({ ...validDraft(), difficulty: "mudah" }, { slot: 1 });
    const hard = createCareerGame({ ...validDraft(), difficulty: "legendaris" }, { slot: 1 });
    expect(easy.boardConfidence).toBe(75);
    expect(hard.boardConfidence).toBe(45);
    expect(easy.transferBudget).toBeGreaterThan(hard.transferBudget);
  });

  it("draf tidak valid melempar error; slot di luar 1–5 melempar error", () => {
    expect(() => createCareerGame({}, { slot: 1 })).toThrow();
    expect(() => createCareerGame(validDraft(), { slot: 6 })).toThrow();
  });

  it("karier menganggur: seed tawaran pekerjaan dari klub nyata", () => {
    const d = validDraft();
    d.careerType = "unemployed";
    d.clubId = null;
    d.clubName = null;
    const game = createCareerGame(d, {
      slot: 2,
      jobOffers: [
        { clubId: "arsenal", clubName: "Arsenal", leagueName: "Premier League", boardTarget: "Juara liga" },
      ],
    });
    const offer = game.inbox.find((m) => m.category === "Pekerjaan" && m.choices);
    expect(offer).toBeDefined();
    const accepted = applyInboxChoice(game, offer!.id, "accept");
    expect(accepted.clubName).toBe("Arsenal");
    expect(accepted.clubId).toBe("arsenal");
    expect(accepted.objectives[0].text).toMatch(/Juara liga/);
  });
});

describe("applyInboxChoice", () => {
  it("pilihan respons mengubah state secara nyata dan terukur", () => {
    const game = createCareerGame(validDraft(), {
      slot: 1,
      squadNames: ["Bukayo Saka"],
    });
    const msg = game.inbox.find((m) => m.category === "Pemain" && m.choices)!;
    const before = game.squadMorale;
    const after = applyInboxChoice(game, msg.id, "promise");
    expect(after.squadMorale).toBe(before + 5);
    expect(after.boardConfidence).toBe(game.boardConfidence - 2);
    const resolved = after.inbox.find((m) => m.id === msg.id)!;
    expect(resolved.resolvedChoiceId).toBe("promise");
    expect(resolved.resolvedText).toBeTruthy();
  });

  it("pilihan yang sudah dijawab tidak bisa diulang (idempotent)", () => {
    const game = createCareerGame(validDraft(), {
      slot: 1,
      squadNames: ["Bukayo Saka"],
    });
    const msg = game.inbox.find((m) => m.category === "Pemain" && m.choices)!;
    const once = applyInboxChoice(game, msg.id, "promise");
    const twice = applyInboxChoice(once, msg.id, "refuse");
    expect(twice.squadMorale).toBe(once.squadMorale);
    expect(twice.inbox.find((m) => m.id === msg.id)!.resolvedChoiceId).toBe("promise");
  });

  it("efek dijepit 0–100 (clamp)", () => {
    const game = createCareerGame(validDraft(), { slot: 1 });
    const low = { ...game, squadMorale: 2 };
    const msg = low.inbox.find((m) => m.choices?.some((c) => (c.effects.squadMorale ?? 0) < 0))!;
    const choice = msg.choices!.find((c) => (c.effects.squadMorale ?? 0) < 0)!;
    const after = applyInboxChoice(low, msg.id, choice.id);
    expect(after.squadMorale).toBeGreaterThanOrEqual(0);
  });
});

describe("advanceDate", () => {
  it("memajukan tanggal + menghasilkan 1 event inbox per hari (deterministik)", () => {
    const game = createCareerGame(validDraft(), { slot: 1 });
    const next = advanceDate(game, 3);
    expect(next.currentDate).toBe("2026-07-04");
    expect(next.inbox.length).toBe(game.inbox.length + 3);
    expect(next.inbox[0].source).toBe("simulated");
    // Deterministik: run kedua menghasilkan judul yang sama.
    const again = advanceDate(game, 3);
    expect(again.inbox.map((m) => m.title)).toEqual(next.inbox.map((m) => m.title));
  });
});

describe("save/load slot (key BARU)", () => {
  it("round-trip 5 slot; key lama coachline:career tidak disentuh", () => {
    const game = createCareerGame(validDraft(), { slot: 3 });
    saveGameCareer(game);
    expect(loadGameCareer(3)?.clubName).toBe("Arsenal");
    expect(loadActiveGameCareer()?.slot).toBe(3);
    expect(listGameCareerSlots()).toHaveLength(1);
    expect(listGameCareerSlots()[0].slot).toBe(3);
    expect(window.localStorage.getItem("coachline:career")).toBeNull();
    expect(window.localStorage.getItem(GAME_CAREER_ACTIVE_KEY)).toBe("3");
    deleteGameCareer(3);
    expect(loadGameCareer(3)).toBeNull();
    expect(listGameCareerSlots()).toHaveLength(0);
    expect(loadActiveGameCareer()).toBeNull();
  });

  it("slot 1–5 bisa terisi semua", () => {
    for (let s = 1; s <= 5; s++) {
      saveGameCareer(createCareerGame(validDraft(), { slot: s }));
    }
    expect(listGameCareerSlots()).toHaveLength(5);
  });
});

describe("generateLeagueTable", () => {
  it("deterministik, lengkap, poin konsisten (3 menang / 1 seri)", () => {
    const clubs = [
      { id: "arsenal", name: "Arsenal" },
      { id: "chelsea", name: "Chelsea" },
      { id: "liverpool", name: "Liverpool" },
    ];
    const a = generateLeagueTable("arsenal", clubs, 5);
    const b = generateLeagueTable("arsenal", clubs, 5);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    for (const row of a) {
      expect(row.played).toBe(5);
      expect(row.won + row.drawn + row.lost).toBe(5);
      expect(row.points).toBe(row.won * 3 + row.drawn);
    }
    expect(a[0].points).toBeGreaterThanOrEqual(a[2].points);
  });
});
