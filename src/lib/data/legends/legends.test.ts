// COACHLINE — Unit test Legends Collection + Historical Squads.
import { describe, expect, it } from "vitest";
import { createLiveMatch, getState, liveStep } from "@/lib/engine/live";
import {
  HISTORICAL_SQUADS,
  LEGENDS,
  buildClassicMatchConfig,
  buildLegendsXIClassicConfig,
  filterLegends,
  getSquad,
  legendPlayerId,
  legendToPlayer,
  legendsXI,
  squadPlayerToPlayer,
  squadToTeamSetup,
  validateLegendsData,
} from "./index";

const SPEC_LEGENDS = [
  "pele", "maradona", "cruyff", "beckenbauer", "zidane",
  "ronaldo-nazario", "ronaldinho", "kaka", "henry", "beckham",
  "maldini", "baggio", "best", "puskas", "eusebio", "yashin",
  "garrincha", "di-stefano", "gerd-muller", "platini", "messi",
  "cristiano-ronaldo", "iniesta", "xavi", "modric", "ramos",
  "neymar", "suarez", "lewandowski", "benzema", "salah",
  "de-bruyne", "van-dijk", "mbappe", "haaland",
];

describe("Legends Collection", () => {
  it("memuat minimal 40 legenda, termasuk seluruh 35 titik awal spec", () => {
    expect(LEGENDS.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(LEGENDS.map((l) => l.id));
    for (const id of SPEC_LEGENDS) expect(ids.has(id)).toBe(true);
  });

  it("mencakup legenda Indonesia, Jepang, Korea, Arab Saudi, Iran, Australia, Asia Tenggara, Afrika, Amerika Utara", () => {
    const countries = new Set(LEGENDS.map((l) => l.country));
    for (const c of [
      "Indonesia", "Jepang", "Korea Selatan", "Arab Saudi", "Iran",
      "Australia", "Singapura", "Liberia", "Kamerun", "Pantai Gading",
      "Senegal", "Mesir", "Meksiko", "Amerika Serikat",
    ]) {
      expect(countries.has(c)).toBe(true);
    }
  });

  it("setiap legenda punya prestasi dengan tahun + sumber https", () => {
    for (const l of LEGENDS) {
      expect(l.achievements.length).toBeGreaterThan(0);
      for (const a of l.achievements) {
        expect(a.title.length).toBeGreaterThan(0);
        expect(a.year).toMatch(/\b(19|20)\d{2}\b/);
        expect(a.source.length).toBeGreaterThan(0);
        expect(a.sourceUrl.startsWith("https://")).toBe(true);
      }
    }
  });

  it("tidak ada ID legenda duplikat; ID pemain berprefix leg-", () => {
    const ids = LEGENDS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LEGENDS) {
      expect(legendPlayerId(l).startsWith("leg-")).toBe(true);
    }
  });

  it("filter kategori / posisi / negara / pencarian bekerja", () => {
    expect(filterLegends({ category: "ballon-dor" }).length).toBeGreaterThan(10);
    expect(filterLegends({ category: "goalkeeper" }).every((l) => l.position === "GK")).toBe(true);
    expect(filterLegends({ country: "Indonesia" }).map((l) => l.id)).toContain("bambang-pamungkas");
    expect(filterLegends({ query: "pele" }).length).toBeGreaterThanOrEqual(1);
  });

  it("legendToPlayer: atribut estimasi dalam rentang, overall = estimasi legenda", () => {
    const pele = LEGENDS.find((l) => l.id === "pele")!;
    const p = legendToPlayer(pele);
    expect(p.id).toBe("leg-pele");
    expect(p.name).toBe("Pelé");
    expect(p.overall).toBe(99);
    expect(p.attributes.finishing).toBeGreaterThanOrEqual(30);
    expect(p.attributes.finishing).toBeLessThanOrEqual(99);
    expect(p.provenance.isSimulated).toBe(false);
  });
});

describe("Historical Squads", () => {
  it("memuat minimal 8 skuad historis", () => {
    expect(HISTORICAL_SQUADS.length).toBeGreaterThanOrEqual(8);
  });

  it("validasi data penuh lolos (tahun, sumber, slot formasi, kapten, referensi legenda)", () => {
    const errors = validateLegendsData();
    expect(errors).toEqual([]);
  });

  it("setiap skuad punya XI + cadangan dan tepat 1 kapten", () => {
    for (const s of HISTORICAL_SQUADS) {
      expect(s.players.length).toBeGreaterThanOrEqual(14);
      expect(s.players.filter((x) => x.captain).length).toBe(1);
      expect(s.honours.length).toBeGreaterThan(0);
      expect(s.sources.length).toBeGreaterThan(0);
    }
  });

  it("squadToTeamSetup: 11 starter + cadangan, pemain unik", () => {
    for (const s of HISTORICAL_SQUADS) {
      const setup = squadToTeamSetup(s);
      expect(setup.lineup).toHaveLength(11);
      expect(setup.bench.length).toBeGreaterThanOrEqual(3);
      const setupPlayers = setup.players ?? [];
      expect(setupPlayers).toHaveLength(s.players.length);
      expect(new Set(setupPlayers.map((p) => p.id)).size).toBe(setupPlayers.length);
    }
  });

  it("pemain skuad yang merujuk legenda memakai data legenda (nama + overall)", () => {
    const squad = getSquad("brazil-1970")!;
    const peleSlot = squad.players.find((x) => x.legendId === "pele")!;
    const p = squadPlayerToPlayer(squad, peleSlot);
    expect(p.id).toBe("leg-pele");
    expect(p.overall).toBe(99);
    expect(p.position).toBe("FW");
  });
});

describe("Classic Match (engine live)", () => {
  it("buildClassicMatchConfig + createLiveMatch: 22 pemain bernama asli, clock berjalan", () => {
    const home = getSquad("man-utd-1998-99")!;
    const away = getSquad("arsenal-2003-04")!;
    const config = buildClassicMatchConfig(home, away, { seed: 42, durationMinutes: 10 });
    const match = createLiveMatch(config);
    const st0 = getState(match);
    expect(st0.players).toHaveLength(22);
    const names = st0.players.map((p) => p.name);
    expect(names).toContain("David Beckham");
    expect(names).toContain("Thierry Henry");
    expect(names).not.toContain("leg-beckham");
    liveStep(match, 5000);
    const st1 = getState(match);
    expect(st1.clockSeconds).toBeGreaterThan(st0.clockSeconds);
    expect(st1.phase).toBe("playing");
  });

  it("Legends XI vs Legends XI: dua XI berbeda, formasi 4-3-3, bisa kickoff", () => {
    const xi1 = legendsXI(1);
    const xi2 = legendsXI(2);
    expect(xi1.players).toHaveLength(11);
    expect(xi2.players).toHaveLength(11);
    const ids1 = new Set(xi1.players.map((l) => l.id));
    expect(xi2.players.every((l) => !ids1.has(l.id))).toBe(true);
    expect(xi1.players.filter((l) => l.position === "GK")).toHaveLength(1);
    expect(xi1.players.filter((l) => l.position === "DF")).toHaveLength(4);
    expect(xi1.players.filter((l) => l.position === "MF")).toHaveLength(3);
    expect(xi1.players.filter((l) => l.position === "FW")).toHaveLength(3);
    const match = createLiveMatch(buildLegendsXIClassicConfig({ seed: 7, durationMinutes: 10 }));
    liveStep(match, 2000);
    expect(getState(match).clockSeconds).toBeGreaterThan(0);
  });
});
