// COACHLINE — Unit test: match analysis + career settlement (Phase 2).
//
// Mencakup: idempotency settlement (matchId sama 2× → diterapkan sekali),
// agregasi statistik dari event log sintetis, rating pemain dalam rentang
// valid, rekomendasi Data Hub, dan determinisme replay engine live.
import { describe, expect, it } from "vitest";
import {
  parseFixtureClubs,
  resultForManager,
  settleMatchResult,
  settleMatchScorers,
} from "@/lib/career/match-settlement";
import type { SettlementMatchInput } from "@/lib/career/match-settlement";
import {
  averageStats,
  buildActionZones,
  buildHeatmap,
  buildPassingNetwork,
  computePlayerRatings,
  crossCheckStats,
  extractGoals,
  extractHighlights,
  extractScorers,
  parseShotXg,
} from "@/lib/analysis/aggregate";
import {
  aggregateHub,
  buildRecommendations,
} from "@/lib/analysis/hub";
import { replayMatchSync, verifyReplay } from "@/lib/analysis/replay";
import { createLiveMatch, getState, liveStep } from "@/lib/engine/live";
import { makePlayer, testConfig } from "./live-helpers";
import type { CareerState, Manager, Player } from "@/lib/data/types";
import type { MatchState } from "@/lib/engine/live/types";
import type { StoredMatchResult } from "@/app/play/types";

const MANAGER_CLUB = "premier-league:arsenal";
const OPP_CLUB = "premier-league:liverpool";

function makeCareer(): CareerState {
  const manager: Manager = {
    name: "Test Manager",
    age: 40,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Taktisi",
    philosophy: "possession",
    experience: "Pemula",
    license: "Lisensi B",
    reputation: 50,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "sawo matang",
    hairStyle: "pendek",
    hairColor: "hitam",
    heightCm: 175,
    build: "Atletis",
  };
  const lineup: Record<number, string | null> = {};
  for (let i = 0; i < 11; i++) lineup[i] = `home-p${i}`;
  return {
    manager,
    contract: {
      clubId: MANAGER_CLUB,
      salaryPerYear: 100000,
      durationYears: 2,
      leagueTarget: "Finis 4 besar",
      cupTarget: "Perempat final",
      youthTarget: "1 debutan",
      bonus: "—",
      releaseClause: "—",
    },
    season: "2026/27",
    lineup,
    bench: ["home-b0", "home-b1"],
    tactics: [],
    activeTacticId: null,
    trainingSchedule: {
      Senin: [],
      Selasa: [],
      Rabu: [],
      Kamis: [],
      Jumat: [],
      Sabtu: [],
      Minggu: [],
    },
    playerDevelopment: {},
    week: 1,
    log: [],
  };
}

function makeInput(over: Partial<SettlementMatchInput> = {}): SettlementMatchInput {
  return {
    matchId: "m-test-1",
    source: "career",
    fixtureId: `${MANAGER_CLUB}-vs-${OPP_CLUB}-w1`,
    homeName: "Arsenal",
    awayName: "Liverpool",
    score: [2, 1],
    mode: "coach",
    engine: "live",
    durationMinutes: 90,
    ...over,
  };
}

// --- Settlement: idempotency & kebenaran agregasi ---

describe("settlement: idempotency per matchId", () => {
  it("matchId sama 2× → diterapkan sekali (klasemen, reputasi, ledger)", () => {
    const career = makeCareer();
    const first = settleMatchResult(career, makeInput());
    expect(first.status).toBe("settled");
    expect(first.career.leagueTable?.[MANAGER_CLUB]?.points).toBe(3);
    expect(first.career.leagueTable?.[MANAGER_CLUB]?.played).toBe(1);
    expect(first.career.leagueTable?.[OPP_CLUB]?.points).toBe(0);
    expect(first.career.leagueTable?.[MANAGER_CLUB]?.goalsFor).toBe(2);
    expect(first.career.leagueTable?.[MANAGER_CLUB]?.goalsAgainst).toBe(1);
    expect(first.career.manager.reputation).toBe(52);
    expect(first.career.settledMatchIds).toEqual(["m-test-1"]);
    // Argumen career TIDAK diubah (fungsi murni).
    expect(career.settledMatchIds).toBeUndefined();
    expect(career.leagueTable).toBeUndefined();

    const second = settleMatchResult(first.career, makeInput());
    expect(second.status).toBe("already-settled");
    // Objek yang sama dikembalikan — tidak ada perubahan apa pun.
    expect(second.career).toBe(first.career);
    expect(second.career.leagueTable?.[MANAGER_CLUB]?.played).toBe(1);
    expect(second.career.manager.reputation).toBe(52);

    const third = settleMatchResult(second.career, makeInput());
    expect(third.status).toBe("already-settled");
    expect(third.career.leagueTable?.[MANAGER_CLUB]?.played).toBe(1);
  });

  it("dua matchId berbeda → masing-masing tercatat (tidak saling blokir)", () => {
    const c0 = makeCareer();
    const r1 = settleMatchResult(c0, makeInput({ matchId: "m-a" }));
    const r2 = settleMatchResult(
      r1.career,
      makeInput({
        matchId: "m-b",
        fixtureId: `${MANAGER_CLUB}-vs-${OPP_CLUB}-w2`,
        score: [1, 1],
      }),
    );
    expect(r2.status).toBe("settled");
    expect(r2.career.leagueTable?.[MANAGER_CLUB]?.played).toBe(2);
    expect(r2.career.leagueTable?.[MANAGER_CLUB]?.points).toBe(4); // 3 + 1
    expect(r2.career.settledMatchIds).toEqual(["m-a", "m-b"]);
  });

  it("quick match tidak menyentuh career", () => {
    const career = makeCareer();
    const out = settleMatchResult(
      career,
      makeInput({ source: "quick", fixtureId: undefined }),
    );
    expect(out.status).toBe("not-career");
    expect(out.career).toBe(career);
    expect(out.career.leagueTable).toBeUndefined();
  });

  it("fixtureId tak dikenal + tanpa clubId → invalid, ledger tidak tercatat", () => {
    const career = makeCareer();
    const out = settleMatchResult(
      career,
      makeInput({ fixtureId: "format-aneh" }),
    );
    expect(out.status).toBe("invalid");
    expect(out.career.settledMatchIds ?? []).toEqual([]);
    // Retry dengan data lengkap masih mungkin.
    const retry = settleMatchResult(
      career,
      makeInput({ fixtureId: `${MANAGER_CLUB}-vs-${OPP_CLUB}-w1` }),
    );
    expect(retry.status).toBe("settled");
  });

  it("pekan genap = klub manajer tandang; hasil dihitung dari sudut manajer", () => {
    expect(
      parseFixtureClubs(`${MANAGER_CLUB}-vs-${OPP_CLUB}-w2`, MANAGER_CLUB),
    ).toEqual({
      homeClubId: OPP_CLUB,
      awayClubId: MANAGER_CLUB,
      opponentClubId: OPP_CLUB,
      week: 2,
    });
    expect(resultForManager([0, 2], false)).toBe("win");
    expect(resultForManager([2, 0], false)).toBe("loss");
    const out = settleMatchResult(
      makeCareer(),
      makeInput({
        fixtureId: `${MANAGER_CLUB}-vs-${OPP_CLUB}-w2`,
        score: [0, 2], // manajer tandang menang 2-0
      }),
    );
    expect(out.status).toBe("settled");
    expect(out.summary?.resultForManager).toBe("win");
    expect(out.career.leagueTable?.[MANAGER_CLUB]?.points).toBe(3);
    expect(out.career.leagueTable?.[OPP_CLUB]?.goalsAgainst).toBe(2);
  });

  it("fitness/moral starter berubah sesuai hasil; starter = lineup career", () => {
    const out = settleMatchResult(makeCareer(), makeInput());
    expect(out.summary?.playersUpdated).toBe(11);
    expect(out.summary?.playersSeeded).toBe(11);
    const dev = out.career.playerDevelopment["home-p0"];
    expect(dev.fitness).toBe(79); // 85 default − 6 (90 menit)
    expect(dev.morale).toBe(76); // 70 + 6 (menang)
    expect(dev.sharpness).toBe(72); // 70 + 2
    const season = out.career.playerSeasonStats?.["home-p0"];
    expect(season?.appearances).toBe(1);
    expect(season?.minutes).toBe(90);
  });

  it("gol/assist diterapkan bila scorers tersedia — dan idempotent", () => {
    const scorers = [
      { playerId: "home-p9", team: 0 as const, minute: 23 },
      {
        playerId: "home-p10",
        team: 0 as const,
        minute: 67,
        assistPlayerId: "home-p7",
      },
      { playerId: "away-p9", team: 1 as const, minute: 55 },
    ];
    const first = settleMatchResult(
      makeCareer(),
      makeInput({ scorers }),
    );
    expect(first.goalsApplied).toBe(true);
    expect(first.career.playerSeasonStats?.["home-p9"]?.goals).toBe(1);
    expect(first.career.playerSeasonStats?.["home-p10"]?.goals).toBe(1);
    expect(first.career.playerSeasonStats?.["home-p7"]?.assists).toBe(1);
    expect(first.career.playerSeasonStats?.["away-p9"]?.goals).toBe(1);

    // Lengkapi ulang via settleMatchScorers → sudah tercatat, tidak dobel.
    const again = settleMatchScorers(first.career, "m-test-1", scorers);
    expect(again.status).toBe("already-settled");
    expect(again.career.playerSeasonStats?.["home-p9"]?.goals).toBe(1);
  });

  it("settleMatchScorers menolak match yang belum settled", () => {
    const out = settleMatchScorers(makeCareer(), "m-belum-ada", [
      { playerId: "home-p9", team: 0, minute: 10 },
    ]);
    expect(out.status).toBe("not-career");
    expect(out.career.playerSeasonStats?.["home-p9"]?.goals).toBeUndefined();
  });
});

// --- Agregasi dari event log sintetis ---

function makeSyntheticState(): MatchState {
  const players = [
    ...Array.from({ length: 11 }, (_, i) => ({
      id: `home-p${i}`,
      team: 0 as const,
      name: `Home ${i}`,
      position: i === 0 ? "GK" : i < 5 ? "DF" : i < 9 ? "MF" : "FW",
      x: 20 + i * 5,
      y: 10 + i * 4,
      vx: 0,
      vy: 0,
      speed: 0,
      stamina: 90,
      hasBall: false,
    })),
    ...Array.from({ length: 11 }, (_, i) => ({
      id: `away-p${i}`,
      team: 1 as const,
      name: `Away ${i}`,
      position: i === 0 ? "GK" : i < 5 ? "DF" : i < 9 ? "MF" : "FW",
      x: 85 - i * 5,
      y: 58 - i * 4,
      vx: 0,
      vy: 0,
      speed: 0,
      stamina: 90,
      hasBall: false,
    })),
  ];
  return {
    clockSeconds: 600,
    phase: "ended",
    score: [2, 1],
    possession: 0,
    ball: { x: 52, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null },
    players,
    events: [
      { id: "ev-1", minute: 0, second: 0, type: "kickoff", description: "Kick-off" },
      { id: "ev-2", minute: 12, second: 30, type: "shot", team: 0, playerId: "home-p9", description: "Home 9 menembak (xG 0.42)", x: 88, y: 34 },
      { id: "ev-3", minute: 12, second: 31, type: "save", team: 1, playerId: "away-p0", description: "Away 0 menyelamatkan tembakan", x: 103, y: 34 },
      { id: "ev-4", minute: 23, second: 5, type: "shot", team: 0, playerId: "home-p10", description: "Home 10 menembak (xG 0.62)", x: 90, y: 30 },
      { id: "ev-5", minute: 23, second: 6, type: "goal", team: 0, playerId: "home-p10", description: "GOL Home — Home 10 (1-0)", x: 105, y: 34 },
      { id: "ev-6", minute: 31, second: 0, type: "foul", team: 1, playerId: "away-p3", description: "Away 3 melanggar Home 9", x: 60, y: 20 },
      { id: "ev-7", minute: 31, second: 1, type: "yellow", team: 1, playerId: "away-p3", description: "Away 3 kartu kuning" },
      { id: "ev-8", minute: 55, second: 10, type: "shot", team: 1, playerId: "away-p9", description: "Away 9 menembak (xG 0.31)", x: 15, y: 38 },
      { id: "ev-9", minute: 55, second: 11, type: "goal", team: 1, playerId: "away-p9", description: "GOL Away — Away 9 (1-1)", x: 0, y: 34 },
      { id: "ev-10", minute: 67, second: 0, type: "shot", team: 0, playerId: "home-p9", description: "Home 9 menembak (xG 0.55)", x: 92, y: 36 },
      { id: "ev-11", minute: 67, second: 1, type: "goal", team: 0, playerId: "home-p9", description: "GOL Home — Home 9 (2-1)", x: 105, y: 34 },
      { id: "ev-12", minute: 78, second: 0, type: "offside", team: 0, playerId: "home-p10", description: "Home 10 offside", x: 95, y: 40 },
      { id: "ev-13", minute: 80, second: 0, type: "corner", team: 0, description: "Sepak pojok Home", x: 105, y: 0 },
      { id: "ev-14", minute: 80, second: 1, type: "corner", team: 1, description: "Sepak pojok Away", x: 0, y: 68 },
      { id: "ev-15", minute: 89, second: 0, type: "foul", team: 0, playerId: "home-p2", description: "Home 2 melanggar Away 9", x: 40, y: 30 },
      { id: "ev-16", minute: 89, second: 1, type: "red", team: 0, playerId: "home-p2", description: "Home 2 kartu merah" },
    ],
    stats: {
      possession: [54, 46],
      shots: [3, 1],
      shotsOnTarget: [3, 1],
      xG: [1.59, 0.31],
      passAccuracy: [82, 76],
      tackles: [9, 12],
      interceptions: [5, 4],
      fouls: [1, 1],
      corners: [1, 1],
      offsides: [1, 0],
    },
  };
}

describe("agregasi dari event log sintetis", () => {
  it("cross-check: gol & tembakan dari event cocok dengan statistik engine", () => {
    const state = makeSyntheticState();
    const check = crossCheckStats(state);
    expect(check.goalsFromEvents).toEqual([2, 1]);
    expect(check.shotsFromEvents).toEqual([3, 1]);
    expect(check.consistent).toBe(true);
  });

  it("cross-check mendeteksi ketidakcocokan", () => {
    const state = makeSyntheticState();
    state.score = [3, 1]; // skor diubah tanpa event gol tambahan
    const check = crossCheckStats(state);
    expect(check.consistent).toBe(false);
    expect(check.mismatches.length).toBeGreaterThan(0);
  });

  it("timeline gol berurutan + xG terparse dari deskripsi engine", () => {
    const state = makeSyntheticState();
    const goals = extractGoals(state, (id) => id ?? "—");
    expect(goals.map((g) => g.minute)).toEqual([23, 55, 67]);
    expect(goals[0].xg).toBe(0.62);
    expect(goals[1].xg).toBe(0.31);
    expect(goals[2].xg).toBe(0.55);
    expect(goals[2].scoreAfter).toBe("2–1");
    expect(parseShotXg("Home 9 menembak (xG 0.42)")).toBe(0.42);
    expect(parseShotXg("tanpa xG di sini")).toBeNull();
  });

  it("pencetak gol diekstrak untuk settlement", () => {
    const scorers = extractScorers(makeSyntheticState());
    expect(scorers).toEqual([
      { playerId: "home-p10", team: 0, minute: 23 },
      { playerId: "away-p9", team: 1, minute: 55 },
      { playerId: "home-p9", team: 0, minute: 67 },
    ]);
  });

  it("rating pemain dalam rentang valid 4.0–10.0 dan mencerminkan kontribusi", () => {
    const state = makeSyntheticState();
    const players = new Map<string, Player>();
    for (let i = 0; i < 11; i++) {
      players.set(`home-p${i}`, makePlayer(`home-p${i}`, i === 0 ? "GK" : i < 5 ? "DF" : i < 9 ? "MF" : "FW", i === 0 ? "GK" : "CB"));
      players.set(`away-p${i}`, makePlayer(`away-p${i}`, i === 0 ? "GK" : i < 5 ? "DF" : i < 9 ? "MF" : "FW", i === 0 ? "GK" : "CB"));
    }
    const ratings = computePlayerRatings(state, players, {
      home: Array.from({ length: 11 }, (_, i) => `home-p${i}`),
      away: Array.from({ length: 11 }, (_, i) => `away-p${i}`),
    });
    expect(ratings).toHaveLength(22);
    for (const r of ratings) {
      expect(r.rating).toBeGreaterThanOrEqual(4.0);
      expect(r.rating).toBeLessThanOrEqual(10.0);
    }
    const byId = new Map(ratings.map((r) => [r.playerId, r]));
    // Pencetak gol > pemain tanpa kontribusi; kartu merah paling rendah.
    expect(byId.get("home-p9")!.rating).toBeGreaterThan(
      byId.get("home-p5")!.rating,
    );
    expect(byId.get("home-p10")!.rating).toBeGreaterThan(
      byId.get("home-p5")!.rating,
    );
    expect(byId.get("home-p2")!.rating).toBeLessThan(
      byId.get("home-p5")!.rating,
    );
    expect(byId.get("away-p0")!.saves).toBe(1);
    expect(byId.get("home-p9")!.goals).toBe(1);
    expect(byId.get("home-p9")!.breakdown).toContain("Gol");
  });

  it("heatmap: total titik = event berkoordinat + posisi akhir; zona aksi konsisten", () => {
    const state = makeSyntheticState();
    const heat = buildHeatmap(state);
    const eventsWithCoords = state.events.filter(
      (e) => e.x !== undefined && e.y !== undefined,
    ).length;
    expect(heat.total).toBe(eventsWithCoords + state.players.length);
    expect(heat.max).toBeGreaterThan(0);
    const zones = buildActionZones(state, 10);
    const zoneSum =
      zones.zones[0][0] + zones.zones[0][1] + zones.zones[0][2] +
      zones.zones[1][0] + zones.zones[1][1] + zones.zones[1][2];
    expect(zoneSum).toBe(eventsWithCoords);
  });

  it("highlights terurut menurut menit dan bisa dilompat", () => {
    const highlights = extractHighlights(makeSyntheticState(), (id) => id ?? "—");
    expect(highlights.length).toBeGreaterThan(0);
    const minutes = highlights.map((h) => h.minute);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    expect(highlights[0].jumpMinute).toBe(highlights[0].minute);
    expect(highlights.some((h) => h.type === "goal")).toBe(true);
  });

  it("passing network JUJUR tidak tersedia — tapi akurasi tim tetap dilaporkan", () => {
    const state = makeSyntheticState();
    const net = buildPassingNetwork(state.stats);
    expect(net.available).toBe(false);
    expect(net.teamPassAccuracy).toEqual([82, 76]);
    expect(net.reason).toContain("tidak mencatat event operan");
  });

  it("rata-rata statistik benar dari beberapa state", () => {
    const s1 = makeSyntheticState();
    const s2 = makeSyntheticState();
    s2.stats = { ...s2.stats, possession: [60, 40], shots: [5, 3], xG: [2.0, 0.5] };
    const avg = averageStats([s1, s2], 0);
    expect(avg?.matches).toBe(2);
    expect(avg?.possession).toBe(57);
    expect(avg?.shots).toBe(4);
    expect(avg?.xG).toBe(1.8);
    expect(averageStats([], 0)).toBeNull();
  });
});

// --- Data Hub ---

describe("data hub", () => {
  it("agregasi W/D/L + rekomendasi dari kelemahan terukur", () => {
    const s1 = makeSyntheticState();
    const results: StoredMatchResult[] = [
      {
        matchId: "m-1", source: "quick", homeName: "Arsenal", awayName: "Liverpool",
        score: [2, 1], difficulty: "professional", durationMinutes: 10,
        stadium: "Stadion Utama", weather: "clear", mode: "coach",
        engine: "live", playedAt: "2026-11-30T08:00:00.000Z",
      },
      {
        matchId: "m-2", source: "quick", homeName: "Arsenal", awayName: "Chelsea",
        score: [0, 2], difficulty: "professional", durationMinutes: 10,
        stadium: "Stadion Utama", weather: "clear", mode: "coach",
        engine: "live", playedAt: "2026-11-30T09:00:00.000Z",
      },
    ];
    const details = new Map([
      ["m-1", { matchId: "m-1", source: "stored" as const, state: s1, capturedAt: "2026-11-30T08:00:00.000Z" }],
    ]);
    const summary = aggregateHub(results, details);
    expect(summary.totalMatches).toBe(2);
    expect(summary.wins).toBe(1);
    expect(summary.losses).toBe(1);
    expect(summary.goalsFor).toBe(2);
    expect(summary.goalsAgainst).toBe(3);
    expect(summary.matchesWithDetail).toBe(1);
    // Statistik sintetis: akurasi 82% (lolos), xG 1.59 (lolos),
    // tapi penguasaan 54% (lolos) — tidak ada rekomendasi high.
    const recs = buildRecommendations(summary, [s1]);
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(r.evidence.length).toBeGreaterThan(0);
      expect(r.action.length).toBeGreaterThan(0);
    }
  });

  it("akurasi operan rendah → rekomendasi passing dengan angka bukti", () => {
    const s1 = makeSyntheticState();
    s1.stats = { ...s1.stats, passAccuracy: [70, 80] };
    const details = new Map([
      ["m-1", { matchId: "m-1", source: "stored" as const, state: s1, capturedAt: "2026-11-30T08:00:00.000Z" }],
    ]);
    const results: StoredMatchResult[] = [
      {
        matchId: "m-1", source: "quick", homeName: "Arsenal", awayName: "Liverpool",
        score: [2, 1], difficulty: "professional", durationMinutes: 10,
        stadium: "Stadion Utama", weather: "clear", mode: "coach",
        engine: "live", playedAt: "2026-11-30T08:00:00.000Z",
      },
    ];
    const summary = aggregateHub(results, details);
    const recs = buildRecommendations(summary, [s1]);
    const passing = recs.find((r) => r.id === "passing");
    expect(passing).toBeDefined();
    expect(passing?.evidence).toContain("70%");
    expect(passing?.severity).toBe("high");
  });

  it("tanpa detail lengkap → tanpa rekomendasi (jangan karang)", () => {
    const summary = aggregateHub([], new Map());
    expect(buildRecommendations(summary, [])).toEqual([]);
  });
});

// --- Determinisme replay engine live ---

describe("replay deterministik engine live", () => {
  it("chunk 100 ms vs 5000 ms → state akhir identik bit-per-bit", () => {
    const run = (chunkMs: number) => {
      const m = createLiveMatch(testConfig({ durationMinutes: 4, seed: 7 }));
      let guard = 0;
      while (m.phase !== "ended" && guard < 200000) {
        liveStep(m, chunkMs);
        guard += 1;
      }
      return getState(m);
    };
    const a = run(100);
    const b = run(5000);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(a.phase).toBe("ended");
  }, 60000);

  it("replayMatchSync + verifyReplay: skor cocok dengan skor tersimpan", () => {
    const cfg = testConfig({ durationMinutes: 4, seed: 7 });
    const state = replayMatchSync(cfg);
    const stored: StoredMatchResult = {
      matchId: "m-replay",
      source: "quick",
      homeName: "Home FC",
      awayName: "Away FC",
      score: state.score,
      difficulty: "professional",
      durationMinutes: 4,
      stadium: "Test Stadium",
      weather: "clear",
      mode: "coach",
      engine: "live",
      playedAt: "2026-11-30T09:00:00.000Z",
    };
    const outcome = verifyReplay(state, stored);
    expect(outcome.verified).toBe(true);
    const wrong = verifyReplay(state, { ...stored, score: [9, 9] });
    expect(wrong.verified).toBe(false);
  }, 60000);

  it("replay TANPA players (sintetis) vs DENGAN players asli → hasil berbeda", () => {
    // Bukti E2E: konfigurasi tersimpan tidak membawa objek Player;
    // replay sintetis menyimpang dari laga asli (0–0 vs 1–1).
    const withPlayers = testConfig({ durationMinutes: 4, seed: 7 });
    const withoutPlayers = {
      ...withPlayers,
      home: { ...withPlayers.home, players: undefined },
      away: { ...withPlayers.away, players: undefined },
    };
    const a = replayMatchSync(withPlayers);
    const b = replayMatchSync(withoutPlayers);
    // Atribut sintetis ≠ atribut pemain asli → jalannya laga berbeda.
    // (Bila suatu saat sama persis, test ini boleh dilonggarkan — yang
    // penting replay DENGAN players deterministik, lihat test berikut.)
    expect(JSON.stringify(b)).not.toBe(JSON.stringify(a));
  }, 60000);

  it("replay DENGAN players asli: chunk berbeda → state akhir identik", () => {
    const cfg = testConfig({ durationMinutes: 4, seed: 7 });
    const run = (chunkMs: number) => {
      const m = createLiveMatch(cfg);
      let guard = 0;
      while (m.phase !== "ended" && guard < 200000) {
        liveStep(m, chunkMs);
        guard += 1;
      }
      return getState(m);
    };
    expect(JSON.stringify(run(5000))).toBe(JSON.stringify(run(100)));
  }, 60000);
});
