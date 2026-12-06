// ROMBAK TOTAL (Agen TR) — unit test helper murni Pasar Transfer.
// Tidak me-render komponen (loader database async dimock di tempat lain);
// menguji filter/urut/paginasi + bintang pramuka yang diturunkan dari data.
import { describe, expect, it } from "vitest";
import {
  filterScoutResults,
  paginateResults,
  scoutPriority,
  scoutStars,
  sortScoutResults,
  type ScoutFilter,
} from "./RecruitmentHub";
import type { PlayerSummary } from "@/lib/data/types";

function player(overrides: Partial<PlayerSummary> = {}): PlayerSummary {
  return {
    id: "p1",
    name: "Dimas Pratama",
    clubId: "c1",
    leagueId: "liga1",
    position: "MF",
    detail: "CM",
    number: 8,
    nationality: "Indonesia",
    dob: "2004-01-01",
    age: 22,
    overall: 78,
    potential: 86,
    marketValue: 15_200_000,
    salary: 500_000,
    provenance: { source: "test", isSimulated: true },
    ...overrides,
  };
}

function baseFilter(overrides: Partial<ScoutFilter> = {}): ScoutFilter {
  return {
    query: "",
    position: "Semua",
    minOvr: 0,
    maxValue: 0,
    maxAge: 0,
    excludeClubId: null,
    completedIds: new Set<string>(),
    clubNames: { c1: "Persija Jakarta", c2: "Borneo FC" },
    ...overrides,
  };
}

describe("scoutStars", () => {
  it("5 bintang + Sangat Potensial untuk gap potensial besar", () => {
    expect(scoutStars({ overall: 78, potential: 90 })).toEqual({
      stars: 5,
      label: "Sangat Potensial",
    });
  });

  it("label Konsisten untuk overall tinggi dengan gap kecil", () => {
    expect(scoutStars({ overall: 84, potential: 86 })).toEqual({
      stars: 4,
      label: "Konsisten",
    });
  });

  it("1 bintang + Berkembang untuk potential rendah", () => {
    expect(scoutStars({ overall: 62, potential: 65 })).toEqual({
      stars: 1,
      label: "Berkembang",
    });
  });
});

describe("scoutPriority", () => {
  it("5 bintang = Tinggi, 4 = Sedang, sisanya Rendah", () => {
    expect(scoutPriority(5)).toBe("Tinggi");
    expect(scoutPriority(4)).toBe("Sedang");
    expect(scoutPriority(3)).toBe("Rendah");
    expect(scoutPriority(1)).toBe("Rendah");
  });
});

describe("filterScoutResults", () => {
  const pool = [
    player({ id: "a", name: "Dimas Pratama", detail: "CM", age: 22, overall: 78, marketValue: 15_200_000, clubId: "c1" }),
    player({ id: "b", name: "Andika Wijaya", detail: "CB", age: 25, overall: 75, marketValue: 9_800_000, clubId: "c2", nationality: "Indonesia" }),
    player({ id: "c", name: "Kevin Sanjaya", detail: "ST", age: 20, overall: 72, marketValue: 6_500_000, clubId: "c2" }),
  ];

  it("tanpa filter mengembalikan semua", () => {
    expect(filterScoutResults(pool, baseFilter())).toHaveLength(3);
  });

  it("filter posisi memakai kode detail", () => {
    expect(filterScoutResults(pool, baseFilter({ position: "CB" })).map((p) => p.id)).toEqual(["b"]);
  });

  it("query cocok nama, klub, atau kebangsaan", () => {
    expect(filterScoutResults(pool, baseFilter({ query: "borneo" })).map((p) => p.id)).toEqual(["b", "c"]);
    expect(filterScoutResults(pool, baseFilter({ query: "kevin" })).map((p) => p.id)).toEqual(["c"]);
  });

  it("filter lanjutan: rating min, nilai maks, usia maks", () => {
    expect(filterScoutResults(pool, baseFilter({ minOvr: 76 })).map((p) => p.id)).toEqual(["a"]);
    expect(filterScoutResults(pool, baseFilter({ maxValue: 10_000_000 })).map((p) => p.id)).toEqual(["b", "c"]);
    expect(filterScoutResults(pool, baseFilter({ maxAge: 21 })).map((p) => p.id)).toEqual(["c"]);
  });

  it("mengecualikan klub sendiri dan pemain yang sudah direkrut", () => {
    const filtered = filterScoutResults(pool, baseFilter({
      excludeClubId: "c1",
      completedIds: new Set(["b"]),
    }));
    expect(filtered.map((p) => p.id)).toEqual(["c"]);
  });
});

describe("sortScoutResults", () => {
  const pool = [
    player({ id: "a", overall: 78, potential: 86, marketValue: 15_200_000, age: 22 }),
    player({ id: "b", overall: 75, potential: 80, marketValue: 9_800_000, age: 25 }),
    player({ id: "c", overall: 72, potential: 88, marketValue: 6_500_000, age: 20 }),
  ];

  it("rating: overall desc", () => {
    expect(sortScoutResults(pool, "rating").map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("nilai: market value desc", () => {
    expect(sortScoutResults(pool, "nilai").map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("potensial: potential desc", () => {
    expect(sortScoutResults(pool, "potensial").map((p) => p.id)).toEqual(["c", "a", "b"]);
  });

  it("usia: termuda dulu", () => {
    expect(sortScoutResults(pool, "usia").map((p) => p.id)).toEqual(["c", "a", "b"]);
  });
});

describe("paginateResults", () => {
  it("membagi 12 item jadi 3 halaman @5, clamp halaman berlebih", () => {
    const items = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(paginateResults(items, 1, 5)).toEqual({
      pageItems: [1, 2, 3, 4, 5],
      total: 12,
      totalPages: 3,
      start: 1,
      end: 5,
      page: 1,
    });
    expect(paginateResults(items, 3, 5).pageItems).toEqual([11, 12]);
    expect(paginateResults(items, 99, 5).page).toBe(3);
  });

  it("daftar kosong: 1 halaman, start/end 0", () => {
    expect(paginateResults([], 1, 5)).toEqual({
      pageItems: [],
      total: 0,
      totalPages: 1,
      start: 0,
      end: 0,
      page: 1,
    });
  });
});
