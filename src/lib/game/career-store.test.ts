// COACHLINE — Unit test: unifikasi karier game (Batch 1 ROOT).
//
// Mencakup: loadUnifiedCareer (aktif → slot mana pun → legacy),
// repairGameCareerIndex (orphan dibuang, data per-slot TIDAK dihapus,
// slot rusak dilaporkan), event coachline:career-changed, dan jaring
// pengaman silang validateDraft (clubId harus ∈ klub terfilter).
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAREER_CHANGED_EVENT,
  createCareerGame,
  defaultDraft,
  deleteGameCareer,
  getGameCareerLoadError,
  listGameCareerSlots,
  loadGameCareer,
  loadUnifiedCareer,
  repairGameCareerIndex,
  saveGameCareer,
  setActiveGameCareer,
  validateDraft,
  GAME_CAREER_ACTIVE_KEY,
  GAME_CAREER_PREFIX,
  GAME_CAREER_SLOTS_KEY,
  type CareerGame,
} from "./career-store";
import { saveCareer } from "@/lib/store/career-store";
import type { CareerState } from "@/lib/data/types";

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

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("loadUnifiedCareer", () => {
  it("tanpa data apa pun → none + legacy null", () => {
    const u = loadUnifiedCareer();
    expect(u.game).toBe(null);
    expect(u.source).toBe("none");
    expect(u.legacy).toBe(null);
  });

  it("pointer :active hilang tapi slot berisi data → slot ditemukan + pointer diperbaiki", () => {
    saveGameCareer(makeGame(2));
    window.localStorage.removeItem(GAME_CAREER_ACTIVE_KEY);
    const u = loadUnifiedCareer();
    expect(u.game?.slot).toBe(2);
    expect(u.source).toBe("slot");
    expect(window.localStorage.getItem(GAME_CAREER_ACTIVE_KEY)).toBe("2");
  });

  it("pointer menunjuk slot kosong → fallback ke slot lain yang berisi data", () => {
    saveGameCareer(makeGame(3));
    window.localStorage.setItem(GAME_CAREER_ACTIVE_KEY, "1");
    const u = loadUnifiedCareer();
    expect(u.game?.slot).toBe(3);
    expect(u.source).toBe("slot");
  });

  it("tanpa karier game tapi ada legacy → source legacy (legacy tidak diubah)", () => {
    const legacy = {
      manager: { name: "Pelatih Lama" },
      contract: { clubId: "premier-league:arsenal" },
      season: "2026/27",
      week: 7,
    } as unknown as CareerState;
    saveCareer(legacy);
    const u = loadUnifiedCareer();
    expect(u.game).toBe(null);
    expect(u.source).toBe("legacy");
    expect(u.legacy?.manager.name).toBe("Pelatih Lama");
  });
});

describe("repairGameCareerIndex", () => {
  it("entri index orphan dibuang, data per-slot tetap utuh", () => {
    saveGameCareer(makeGame(1));
    // Entri orphan: index menunjuk slot 4 yang tidak punya data.
    const idx = listGameCareerSlots();
    window.localStorage.setItem(
      GAME_CAREER_SLOTS_KEY,
      JSON.stringify([
        ...idx,
        {
          slot: 4,
          label: "Hantu — Klub (2026/27)",
          updatedAt: new Date().toISOString(),
          clubName: "Klub",
          managerName: "Hantu",
          careerType: "club",
        },
      ]),
    );
    const repair = repairGameCareerIndex();
    expect(repair.orphansRemoved).toBe(1);
    expect(listGameCareerSlots().map((s) => s.slot)).toEqual([1]);
    // Data slot 1 tidak tersentuh.
    expect(loadGameCareer(1)?.manager.name).toBe("Pelatih Game");
  });

  it("slot rusak dilaporkan + dikeluarkan dari index, datanya TIDAK dihapus", () => {
    saveGameCareer(makeGame(1));
    window.localStorage.setItem(
      `${GAME_CAREER_PREFIX}2`,
      "{json rusak",
    );
    const repair = repairGameCareerIndex();
    expect(repair.corrupt.map((c) => c.slot)).toEqual([2]);
    expect(getGameCareerLoadError(2)).toMatch(/JSON rusak/);
    // Data mentah slot 2 masih ada (bisa diperbaiki manual).
    expect(window.localStorage.getItem(`${GAME_CAREER_PREFIX}2`)).toBe(
      "{json rusak",
    );
    expect(listGameCareerSlots().map((s) => s.slot)).toEqual([1]);
  });

  it("slot dengan nama manajer hilang → corrupt, bukan null diam-diam", () => {
    const game = makeGame(1);
    const broken = { ...game, manager: { ...game.manager, name: "" } };
    window.localStorage.setItem(
      `${GAME_CAREER_PREFIX}1`,
      JSON.stringify(broken),
    );
    expect(loadGameCareer(1)).toBe(null);
    expect(getGameCareerLoadError(1)).toMatch(/nama manajer/);
    expect(loadUnifiedCareer().corruptSlots.map((c) => c.slot)).toEqual([1]);
  });
});

describe("coachline:career-changed", () => {
  it("save / setActive / delete memancarkan event", () => {
    const seen: number[] = [];
    const onChange = (e: Event) => {
      seen.push((e as CustomEvent).detail.slot);
    };
    window.addEventListener(CAREER_CHANGED_EVENT, onChange);
    saveGameCareer(makeGame(1));
    setActiveGameCareer(1);
    deleteGameCareer(1);
    window.removeEventListener(CAREER_CHANGED_EVENT, onChange);
    expect(seen).toEqual([1, 1, 1]);
  });
});

describe("validateDraft — jaring pengaman silang klub", () => {
  it("clubId di luar liga terpilih → error langkah 4", () => {
    const draft = defaultDraft();
    draft.nations = ["Inggris"];
    draft.leagueIds = ["premier-league"];
    draft.clubId = "la-liga:real-madrid";
    draft.manager = { ...draft.manager, name: "Pelatih" };
    const errors = validateDraft(draft, {
      validClubIds: ["premier-league:arsenal", "premier-league:liverpool"],
    });
    expect(errors.some((e) => e.step === 4)).toBe(true);
  });

  it("clubId di dalam liga terpilih → tidak ada error langkah 4", () => {
    const draft = defaultDraft();
    draft.nations = ["Inggris"];
    draft.leagueIds = ["premier-league"];
    draft.clubId = "premier-league:arsenal";
    draft.manager = { ...draft.manager, name: "Pelatih" };
    const errors = validateDraft(draft, {
      validClubIds: ["premier-league:arsenal", "premier-league:liverpool"],
    });
    expect(errors.some((e) => e.step === 4)).toBe(false);
  });

  it("tanpa daftar validClubIds → perilaku lama (tidak ada error silang)", () => {
    const draft = defaultDraft();
    draft.nations = ["Inggris"];
    draft.leagueIds = ["premier-league"];
    draft.clubId = "la-liga:real-madrid";
    draft.manager = { ...draft.manager, name: "Pelatih" };
    expect(validateDraft(draft).some((e) => e.step === 4)).toBe(false);
  });
});

describe("validateDraft — Batch 6 (F-W8, F-W5)", () => {
  function baseDraft() {
    const draft = defaultDraft();
    draft.nations = ["Inggris"];
    draft.leagueIds = ["premier-league"];
    draft.clubId = "premier-league:arsenal";
    draft.manager = { ...draft.manager, name: "Pelatih", age: 35 };
    return draft;
  }

  it("F-W8: umur NaN → error langkah 6 (tidak lolos)", () => {
    const draft = baseDraft();
    draft.manager = { ...draft.manager, age: NaN };
    expect(validateDraft(draft).some((e) => e.step === 6)).toBe(true);
  });

  it("F-W8: umur Infinity / bukan angka → error langkah 6", () => {
    const draft = baseDraft();
    draft.manager = { ...draft.manager, age: Infinity };
    expect(validateDraft(draft).some((e) => e.step === 6)).toBe(true);
  });

  it("F-W8: umur valid 25–70 tetap lolos", () => {
    expect(validateDraft(baseDraft()).some((e) => e.step === 6)).toBe(false);
  });

  it("F-W5: kedua toggle pemain OFF → error langkah 5", () => {
    const draft = baseDraft();
    draft.worldConfig = {
      ...draft.worldConfig,
      useRealPlayers: false,
      useGeneratedPlayers: false,
    };
    const errors = validateDraft(draft);
    expect(errors.some((e) => e.step === 5)).toBe(true);
    expect(
      errors.find((e) => e.step === 5)?.message,
    ).toMatch(/minimal satu jenis pemain/);
  });

  it("F-W5: satu toggle ON → tidak ada error langkah 5", () => {
    const draft = baseDraft();
    draft.worldConfig = {
      ...draft.worldConfig,
      useRealPlayers: false,
      useGeneratedPlayers: true,
    };
    expect(validateDraft(draft).some((e) => e.step === 5)).toBe(false);
    const draft2 = baseDraft();
    draft2.worldConfig = {
      ...draft2.worldConfig,
      useRealPlayers: true,
      useGeneratedPlayers: false,
    };
    expect(validateDraft(draft2).some((e) => e.step === 5)).toBe(false);
  });

  it("F-W5: worldConfig tidak diisi → tidak ada error langkah 5 (default aman)", () => {
    const draft = baseDraft();
    draft.worldConfig = undefined;
    expect(validateDraft(draft).some((e) => e.step === 5)).toBe(false);
  });

  it("F-W1: createCareerGame meneruskan validClubIds — klub di luar daftar ditolak", () => {
    const draft = baseDraft();
    draft.clubId = "la-liga:real-madrid";
    expect(() =>
      createCareerGame(draft, {
        slot: 1,
        validClubIds: ["premier-league:arsenal"],
      }),
    ).toThrow(/tidak ada di liga/);
  });
});
