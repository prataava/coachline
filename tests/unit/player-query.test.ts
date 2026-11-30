// Unit test player-query (Impl-3): filter, sort, atribut efektif,
// atribut terlemah, dan rekomendasi drill.

import { describe, expect, it } from "vitest";
import type { Player, PlayerAttributes } from "../../src/lib/data/types";
import {
  effectiveAttributes,
  filterPlayers,
  formatAge,
  formatDateId,
  formatEuro,
  recommendedDrills,
  sortPlayers,
  weakestAttributes,
} from "../../src/lib/data/player-query";

function makeAttributes(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  const base: PlayerAttributes = {
    passing: 70, shortPassing: 70, longPassing: 70, vision: 70,
    ballControl: 70, dribbling: 70, finishing: 70, firstTouch: 70,
    crossing: 70, heading: 70, tackling: 70, marking: 70,
    positioning: 70, shooting: 70, setPieces: 70,
    pace: 70, acceleration: 70, sprintSpeed: 70, stamina: 70,
    strength: 70, agility: 70, balance: 70, jumping: 70,
    naturalFitness: 70,
    leadership: 70, decisions: 70, concentration: 70, composure: 70,
    anticipation: 70, workRate: 70, teamwork: 70, determination: 70,
    aggression: 70, professionalism: 70,
  };
  return { ...base, ...overrides };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: "test:club:pemain-a",
    name: "Pemain A",
    clubId: "test:club",
    leagueId: "test-league",
    position: "FW",
    detail: "ST",
    number: 9,
    nationality: "Indonesia",
    dob: "2000-01-01",
    age: 26,
    overall: 70,
    potential: 78,
    attributes: makeAttributes(),
    fitness: 85,
    morale: 70,
    sharpness: 60,
    marketValue: 5_000_000,
    salary: 400_000,
    provenance: { source: "Tes", asOf: "2026-11-30", isSimulated: false },
    ...overrides,
  };
}

const PLAYERS: Player[] = [
  makePlayer({ id: "a", name: "Andi Wijaya", position: "FW", detail: "ST", overall: 72, potential: 80, age: 24, marketValue: 8_000_000, salary: 500_000 }),
  makePlayer({ id: "b", name: "Budi Santoso", position: "MF", detail: "CM", overall: 68, potential: 74, age: 19, marketValue: 3_000_000, salary: 200_000 }),
  makePlayer({ id: "c", name: "Cahyo Nugroho", position: "GK", detail: "GK", overall: 75, potential: 76, age: 31, marketValue: 12_000_000, salary: 900_000, attributes: makeAttributes({ reflexes: 80, handling: 78, diving: 79 }) }),
  makePlayer({ id: "d", name: "Dedi Ánderson", position: "DF", detail: "CB", overall: 65, potential: 70, age: null, marketValue: 1_500_000, salary: 120_000 }),
  makePlayer({ id: "e", name: "Eko Prasetyo", position: "FW", detail: "LW", overall: 72, potential: 85, age: 21, marketValue: 8_000_000, salary: 450_000 }),
];

describe("filterPlayers", () => {
  it("tanpa filter mengembalikan semua pemain", () => {
    expect(filterPlayers(PLAYERS)).toHaveLength(5);
    expect(filterPlayers(PLAYERS, {})).toHaveLength(5);
  });

  it("query cocok substring nama tanpa huruf besar/kecil", () => {
    expect(filterPlayers(PLAYERS, { query: "andi" }).map((p) => p.id)).toEqual(["a"]);
    expect(filterPlayers(PLAYERS, { query: "WIJAYA" }).map((p) => p.id)).toEqual(["a"]);
  });

  it("query mengabaikan diakritik", () => {
    expect(filterPlayers(PLAYERS, { query: "anderson" }).map((p) => p.id)).toEqual(["d"]);
  });

  it("query kosong/spasi saja tidak menyaring apa pun", () => {
    expect(filterPlayers(PLAYERS, { query: "   " })).toHaveLength(5);
  });

  it("filter liga, klub, dan posisi bersifat AND", () => {
    expect(filterPlayers(PLAYERS, { leagueId: "lain" })).toHaveLength(0);
    expect(filterPlayers(PLAYERS, { clubId: "test:club", position: "FW" }).map((p) => p.id)).toEqual(["a", "e"]);
    expect(filterPlayers(PLAYERS, { position: "GK" }).map((p) => p.id)).toEqual(["c"]);
  });

  it("filter overall min dan max", () => {
    expect(filterPlayers(PLAYERS, { minOverall: 72 }).map((p) => p.id)).toEqual(["a", "c", "e"]);
    expect(filterPlayers(PLAYERS, { maxOverall: 68 }).map((p) => p.id)).toEqual(["b", "d"]);
    expect(filterPlayers(PLAYERS, { minOverall: 70, maxOverall: 72 }).map((p) => p.id)).toEqual(["a", "e"]);
  });

  it("filter umur: pemain tanpa umur tidak lolos filter umur", () => {
    expect(filterPlayers(PLAYERS, { maxAge: 25 }).map((p) => p.id)).toEqual(["a", "b", "e"]);
    expect(filterPlayers(PLAYERS, { minAge: 30 }).map((p) => p.id)).toEqual(["c"]);
  });

  it("filter potensi dan nilai pasar minimum", () => {
    expect(filterPlayers(PLAYERS, { minPotential: 80 }).map((p) => p.id)).toEqual(["a", "e"]);
    expect(filterPlayers(PLAYERS, { minValue: 8_000_000 }).map((p) => p.id)).toEqual(["a", "c", "e"]);
  });

  it("tidak mengubah array input", () => {
    const before = [...PLAYERS];
    filterPlayers(PLAYERS, { position: "FW" });
    expect(PLAYERS).toEqual(before);
  });
});

describe("sortPlayers", () => {
  it("overall: tertinggi dulu, seri dipecah nama", () => {
    expect(sortPlayers(PLAYERS, "overall").map((p) => p.id)).toEqual(["c", "a", "e", "b", "d"]);
  });

  it("potensi: tertinggi dulu", () => {
    expect(sortPlayers(PLAYERS, "potensi").map((p) => p.id)).toEqual(["e", "a", "c", "b", "d"]);
  });

  it("nama: A–Z", () => {
    expect(sortPlayers(PLAYERS, "nama").map((p) => p.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("umur: termuda dulu, umur null di akhir", () => {
    expect(sortPlayers(PLAYERS, "umur").map((p) => p.id)).toEqual(["b", "e", "a", "c", "d"]);
  });

  it("nilai pasar: tertinggi dulu, seri dipecah nama", () => {
    expect(sortPlayers(PLAYERS, "nilai").map((p) => p.id)).toEqual(["c", "a", "e", "b", "d"]);
  });

  it("gaji: tertinggi dulu", () => {
    expect(sortPlayers(PLAYERS, "gaji").map((p) => p.id)).toEqual(["c", "a", "e", "b", "d"]);
  });

  it("tidak mengubah array input", () => {
    const before = [...PLAYERS];
    sortPlayers(PLAYERS, "overall");
    expect(PLAYERS).toEqual(before);
  });
});

describe("effectiveAttributes", () => {
  it("tanpa development mengembalikan salinan atribut dasar", () => {
    const p = makePlayer();
    const eff = effectiveAttributes(p);
    expect(eff).toEqual(p.attributes);
    expect(eff).not.toBe(p.attributes);
  });

  it("menambah gains dan menjepit ke 1–99", () => {
    const p = makePlayer({
      attributes: makeAttributes({ passing: 98, tackling: 32 }),
    });
    const eff = effectiveAttributes(p, {
      fitness: 80, morale: 70, sharpness: 60,
      attributeGains: { passing: 5, tackling: -40 },
    });
    expect(eff.passing).toBe(99);
    expect(eff.tackling).toBe(1);
    expect(eff.finishing).toBe(70);
  });
});

describe("weakestAttributes & recommendedDrills", () => {
  it("atribut terlemah diurutkan dari yang terendah", () => {
    const p = makePlayer({
      attributes: makeAttributes({ finishing: 40, shooting: 45, tackling: 50 }),
    });
    expect(weakestAttributes(p, 2)).toEqual(["finishing", "shooting"]);
  });

  it("drill finishing disarankan untuk penyerang dengan finishing lemah", () => {
    const p = makePlayer({
      attributes: makeAttributes({ finishing: 40, shooting: 45, composure: 50 }),
    });
    const drills = recommendedDrills(p);
    expect(drills).toHaveLength(3);
    expect(drills[0].id).toBe("finishing");
    expect(drills[0].coversWeakest).toContain("finishing");
  });

  it("kiper mendapat drill kiper; pemain lapangan tidak", () => {
    const gk = makePlayer({
      position: "GK", detail: "GK",
      attributes: makeAttributes({ reflexes: 40, handling: 45, diving: 50 }),
    });
    const gkDrills = recommendedDrills(gk);
    expect(gkDrills.some((d) => d.id === "goalkeeping")).toBe(true);
    const fwDrills = recommendedDrills(makePlayer());
    expect(fwDrills.some((d) => d.id === "goalkeeping")).toBe(false);
  });
});

describe("format helpers", () => {
  it("formatEuro memakai jutaan/ribuan Rupiah-style", () => {
    expect(formatEuro(38_080_000)).toBe("€38,08 jt");
    expect(formatEuro(950_000)).toBe("€950 rb");
    expect(formatEuro(500)).toBe("€500");
  });

  it("formatAge: null tidak dikarang", () => {
    expect(formatAge(null)).toBe("Tidak tersedia");
    expect(formatAge(24)).toBe("24 thn");
  });

  it("formatDateId mengubah ISO ke Indonesia", () => {
    expect(formatDateId("2026-11-30")).toBe("30 Nov 2026");
    expect(formatDateId(undefined)).toBe("Tanggal tidak tercatat");
  });
});
