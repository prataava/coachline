// Unit test loader database COACHLINE (lazy, per liga).
//
// Loader TIDAK LAGI mengimpor database.json secara statis — ia fetch
// file-file hasil scripts/split-database.ts dari public/data/. Di test
// (jsdom, tanpa dev server), global fetch di-stub agar membaca file-file
// itu langsung dari disk. pretest di package.json memastikan file split
// sudah di-generate sebelum test jalan.
//
// Catatan: jumlah liga/klub/pemain diuji dengan batas bawah, bukan angka
// pasti — file riset masih terus ditambah agen riset lain, dan merge
// ulang tinggal menjalankan scripts/merge-research-data.ts.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  getClub,
  getClubs,
  getLeagues,
  getPlayerById,
  getPlayersByClub,
  loadIndex,
  loadLeague,
  loadPlayersIndex,
  searchPlayers,
} from "../../src/lib/data/loader";
import { CORE_ATTRIBUTE_KEYS } from "../../src/lib/data/attributes";

const DATA_DIR = join(process.cwd(), "public", "data");

/** Stub fetch: layani /data/*.json dari file split di disk. */
function installFetchStub(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input, "http://test.local");
      const rel = url.pathname.replace(/^\/data\//, "");
      const file = join(DATA_DIR, rel);
      try {
        const body = readFileSync(file, "utf-8");
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      } catch {
        return new Response("not found", { status: 404 });
      }
    }),
  );
}

beforeAll(() => {
  installFetchStub();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** Seluruh pemain lengkap: gabungan semua file liga. */
async function loadAllPlayers() {
  const index = await loadIndex();
  const files = await Promise.all(
    index.leagues.map((l) => loadLeague(l.id)),
  );
  return {
    index,
    players: files.flatMap((f) => f.players),
    clubs: files.flatMap((f) => f.clubs),
  };
}

describe("loadIndex / loadLeague / loadPlayersIndex", () => {
  it("index berisi liga + klub tanpa pemain, dengan hitungan yang benar", async () => {
    const index = await loadIndex();
    expect(index.leagues.length).toBeGreaterThanOrEqual(13);
    expect(index.clubs.length).toBeGreaterThanOrEqual(240);
    expect(index.counts.leagues).toBe(index.leagues.length);
    expect(index.counts.clubs).toBe(index.clubs.length);
    expect(index.counts.players).toBeGreaterThanOrEqual(7500);
    expect(
      (index as unknown as Record<string, unknown>).players,
    ).toBeUndefined();
  });

  it("setiap file liga berisi liga + klub + pemain liga itu saja", async () => {
    const file = await loadLeague("la-liga");
    expect(file.league.id).toBe("la-liga");
    expect(file.clubs.length).toBe(20);
    expect(file.clubs.every((c) => c.leagueId === "la-liga")).toBe(true);
    expect(file.players.length).toBeGreaterThan(500);
    expect(file.players.every((p) => p.leagueId === "la-liga")).toBe(true);
  });

  it("players-index berisi ringkasan semua pemain (tanpa atribut)", async () => {
    const summaries = await loadPlayersIndex();
    const index = await loadIndex();
    expect(summaries.length).toBe(index.counts.players);
    expect(summaries.length).toBeGreaterThanOrEqual(7500);
    for (const s of summaries.slice(0, 50)) {
      expect(s.id).toBeTruthy();
      expect(s.name).toBeTruthy();
      expect(s.overall).toBeGreaterThanOrEqual(45);
      expect(
        (s as unknown as Record<string, unknown>).attributes,
      ).toBeUndefined();
    }
  });
});

describe("isi database (gabungan semua liga)", () => {
  it("mengembalikan liga, klub, dan pemain yang valid", async () => {
    const { index, players, clubs } = await loadAllPlayers();
    expect(index.leagues.length).toBeGreaterThanOrEqual(13);
    expect(clubs.length).toBeGreaterThanOrEqual(240);
    expect(players.length).toBeGreaterThanOrEqual(7500);
  });

  it("setiap liga punya provenance terverifikasi (bukan simulasi)", async () => {
    const { index } = await loadAllPlayers();
    for (const league of index.leagues) {
      expect(league.id).toBeTruthy();
      expect(league.name).toBeTruthy();
      expect(league.country).toBeTruthy();
      expect(league.season).toBeTruthy();
      expect(league.tier).toBe(1);
      expect(league.provenance.source).toBeTruthy();
      expect(league.provenance.isSimulated).toBe(false);
    }
  });

  it("setiap klub merujuk ke liga yang ada dan punya nilai game yang wajar", async () => {
    const { index, clubs } = await loadAllPlayers();
    const leagueIds = new Set(index.leagues.map((l) => l.id));
    for (const club of clubs) {
      expect(leagueIds.has(club.leagueId)).toBe(true);
      expect(club.name).toBeTruthy();
      expect(club.country).toBeTruthy();
      expect(club.reputation).toBeGreaterThanOrEqual(30);
      expect(club.reputation).toBeLessThanOrEqual(97);
      expect(club.finances).toBeGreaterThanOrEqual(25);
      expect(club.finances).toBeLessThanOrEqual(95);
      expect(club.facilities).toBeGreaterThanOrEqual(25);
      expect(club.facilities).toBeLessThanOrEqual(95);
      expect(club.boardTarget).toBeTruthy();
      expect(club.provenance.source).toBeTruthy();
      expect(club.provenance.isSimulated).toBe(false);
    }
  });

  it("setiap pemain punya provenance dan nilai estimasi yang wajar", async () => {
    const { index, players, clubs } = await loadAllPlayers();
    const clubIds = new Set(clubs.map((c) => c.id));
    const leagueIds = new Set(index.leagues.map((l) => l.id));
    for (const player of players) {
      expect(player.name.trim()).toBeTruthy();
      expect(["GK", "DF", "MF", "FW"]).toContain(player.position);
      expect(player.detail.trim()).toBeTruthy();
      // Tidak ada pemain terverifikasi tanpa klub.
      expect(player.clubId).not.toBeNull();
      expect(clubIds.has(player.clubId as string)).toBe(true);
      expect(player.leagueId).not.toBeNull();
      expect(leagueIds.has(player.leagueId as string)).toBe(true);
      expect(player.provenance.source).toBeTruthy();
      expect(player.provenance.isSimulated).toBe(false);
      expect(player.overall).toBeGreaterThanOrEqual(45);
      // Batas atas 91, bukan 90: estimator hash dijepit maks. 90
      // (attributes.ts), tapi 61 bintang kurasi di rating-overrides.ts
      // boleh mencapai 91 sebagai estimasi game.
      expect(player.overall).toBeLessThanOrEqual(91);
      expect(player.potential).toBeGreaterThanOrEqual(player.overall);
      expect(player.potential).toBeLessThanOrEqual(94);
      expect(player.marketValue).toBeGreaterThan(0);
      expect(player.salary).toBeGreaterThan(0);
      expect(player.salary).toBeLessThan(player.marketValue);
      for (const key of CORE_ATTRIBUTE_KEYS) {
        const value = player.attributes[key];
        expect(value).toBeGreaterThanOrEqual(30);
        expect(value).toBeLessThanOrEqual(99);
      }
      if (player.position === "GK") {
        expect(player.attributes.reflexes).toBeDefined();
        expect(player.attributes.handling).toBeDefined();
        expect(player.attributes.diving).toBeDefined();
      } else {
        expect(player.attributes.reflexes).toBeUndefined();
      }
    }
    // Load + validasi penuh 7.977 pemain: ~40 dtk di VM shared 1,5 CPU.
  }, 120_000);

  it("tidak ada ID pemain yang duplikat", async () => {
    const { players } = await loadAllPlayers();
    const ids = players.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("getLeagues / getClubs / getClub / getPlayersByClub", () => {
  it("getLeagues mengembalikan semua liga termasuk La Liga dan Premier League", async () => {
    const ids = (await getLeagues()).map((l) => l.id);
    expect(ids).toContain("la-liga");
    expect(ids).toContain("premier-league");
    expect(ids).toContain("ligue-1");
    expect(ids).toContain("liga-1-indonesia");
  });

  it("getClubs(leagueId) hanya mengembalikan klub liga itu", async () => {
    const clubs = await getClubs("la-liga");
    expect(clubs.length).toBe(20);
    expect(clubs.every((c) => c.leagueId === "la-liga")).toBe(true);
    expect((await getClubs()).length).toBeGreaterThan(clubs.length);
  });

  it("getClub menemukan klub berdasarkan ID dan undefined bila tidak ada", async () => {
    const club = await getClub("la-liga:real-madrid");
    expect(club?.name).toBe("Real Madrid");
    expect(await getClub("tidak-ada")).toBeUndefined();
  });

  it("getPlayersByClub mengembalikan skuad klub dan kosong untuk klub tak dikenal", async () => {
    const players = await getPlayersByClub("la-liga:real-madrid");
    expect(players.length).toBeGreaterThan(20);
    expect(players.every((p) => p.clubId === "la-liga:real-madrid")).toBe(
      true,
    );
    expect(await getPlayersByClub("tidak-ada")).toEqual([]);
  });

  it("getPlayerById mengembalikan pemain lengkap dan undefined bila tidak ada", async () => {
    const squad = await getPlayersByClub("la-liga:real-madrid");
    const first = squad[0];
    const found = await getPlayerById(first.id);
    expect(found?.id).toBe(first.id);
    expect(found?.attributes).toBeDefined();
    expect(await getPlayerById("tidak-ada")).toBeUndefined();
  });
});

describe("searchPlayers", () => {
  it("menemukan pemain berdasarkan substring nama (tanpa diakritik/huruf besar)", async () => {
    const summaries = await loadPlayersIndex();
    const sample = summaries.find((p) => p.name.length > 5);
    expect(sample).toBeDefined();
    const firstWord = sample!.name.split(" ")[0];
    const results = await searchPlayers(firstWord.toLowerCase());
    expect(results.some((p) => p.id === sample!.id)).toBe(true);
  });

  it("query kosong + filter liga mengembalikan semua pemain liga itu", async () => {
    const results = await searchPlayers("", { leagueId: "la-liga" });
    expect(results.length).toBeGreaterThan(500);
    expect(results.every((p) => p.leagueId === "la-liga")).toBe(true);
  });

  it("filter posisi hanya mengembalikan posisi itu", async () => {
    const results = await searchPlayers("", {
      leagueId: "la-liga",
      position: "GK",
    });
    expect(results.length).toBeGreaterThan(40);
    expect(results.every((p) => p.position === "GK")).toBe(true);
  });

  it("filter minOverall membatasi hasil ke pemain dengan overall cukup", async () => {
    const results = await searchPlayers("", { minOverall: 80 });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((p) => p.overall >= 80)).toBe(true);
  });

  it("filter maxAge membatasi hasil ke pemain yang cukup muda", async () => {
    const results = await searchPlayers("", { maxAge: 20 });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every((p) => p.age !== null && p.age <= 20),
    ).toBe(true);
  });

  it("filter clubId hanya mengembalikan pemain klub itu", async () => {
    const results = await searchPlayers("", { clubId: "premier-league:arsenal" });
    expect(results.length).toBeGreaterThan(20);
    expect(
      results.every((p) => p.clubId === "premier-league:arsenal"),
    ).toBe(true);
  });

  it("query yang tidak cocok mengembalikan daftar kosong", async () => {
    expect(await searchPlayers("zzzz-tidak-ada-pemain-ini")).toEqual([]);
  });
});
