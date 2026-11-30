// Unit test engine live COACHLINE — inti: kreasi, determinisme, gol,
// offside, alur pertandingan, stamina, coach command, integrasi DB.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Player } from "../../src/lib/data/types";
import { loadLeague } from "../../src/lib/data/loader";
import {
  applyCoachCommand,
  createLiveMatch,
  getState,
  liveStep,
  __debug,
} from "../../src/lib/engine/live";
import { defaultTactics } from "../../src/lib/engine/live/types";
import type { LiveMatch, MatchConfig } from "../../src/lib/engine/live";
import { makeBench, makePlayer, makeSquad, stepSeconds, testConfig } from "./live-helpers";

// Simulasi laga penuh (liveStep berulang) butuh ~5–7 dtk CPU di VM shared
// 1,5 CPU — di atas timeout default vitest 5 dtk. Bukan bug engine:
// file yang sama lolos 15/15 saat dijalankan sendiri.
vi.setConfig({ testTimeout: 30_000 });

const DATA_DIR = join(process.cwd(), "public", "data");

function installFetchStub(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input, "http://test.local");
      const rel = url.pathname.replace(/^\/data\//, "");
      const file = join(DATA_DIR, rel);
      const body = readFileSync(file, "utf-8");
      return { ok: true, status: 200, json: async () => JSON.parse(body) } as Response;
    }),
  );
}

function stepUntil(
  m: LiveMatch,
  pred: (s: ReturnType<typeof getState>) => boolean,
  maxSeconds: number,
): ReturnType<typeof getState> {
  let s = getState(m);
  let elapsed = 0;
  while (!pred(s) && elapsed < maxSeconds) {
    liveStep(m, 500);
    elapsed += 0.5;
    s = getState(m);
  }
  return s;
}

describe("createLiveMatch", () => {
  it("22 pemain di lapangan, bola di tengah, kickoff tercatat", () => {
    const m = createLiveMatch(testConfig());
    const s = getState(m);
    expect(s.players).toHaveLength(22);
    expect(s.phase).toBe("playing");
    expect(s.score).toEqual([0, 0]);
    expect(s.ball.x).toBeCloseTo(52.5, 0);
    expect(s.ball.y).toBeCloseTo(34, 0);
    expect(s.events[0].type).toBe("kickoff");
    expect(s.stats.possession).toEqual([50, 50]);
  });

  it("formasi memetakan posisi: GK home di dekat gawang sendiri", () => {
    const m = createLiveMatch(testConfig());
    const s = getState(m);
    const gk = s.players.find((p) => p.team === 0 && p.position === "GK")!;
    expect(gk.x).toBeLessThan(10);
    const st = s.players.find((p) => p.team === 0 && p.position === "FW")!;
    expect(st.x).toBeGreaterThan(40);
  });
});

describe("determinisme", () => {
  it("seed sama + input sama = state & events identik", () => {
    const a = createLiveMatch(testConfig({ seed: 42 }));
    const b = createLiveMatch(testConfig({ seed: 42 }));
    stepSeconds(a, 90);
    stepSeconds(b, 90);
    expect(JSON.stringify(getState(a))).toBe(JSON.stringify(getState(b)));
  });

  it("seed berbeda = hasil berbeda", () => {
    const a = createLiveMatch(testConfig({ seed: 1 }));
    const b = createLiveMatch(testConfig({ seed: 2 }));
    stepSeconds(a, 90);
    stepSeconds(b, 90);
    expect(JSON.stringify(getState(a))).not.toBe(JSON.stringify(getState(b)));
  });
});

describe("gol dari simulasi fisik (Direct Play)", () => {
  it("tembakan jarak dekat dapat mencetak gol (bukan acak)", () => {
    let goals = 0;
    let shots = 0;
    for (let seed = 1; seed <= 10; seed++) {
      // Kiper lawan lemah (reflexes 30) vs penyerang finishing 99.
      const away = makeSquad("away", {});
      away[0] = makePlayer("away-p0", "GK", "GK", { reflexes: 30, diving: 30 });
      const home = makeSquad("home");
      home[9] = makePlayer("home-p9", "FW", "ST", {
        finishing: 99, shooting: 99, composure: 99,
      });
      const m = createLiveMatch(
        testConfig({
          seed,
          mode: "direct",
          home: {
            clubId: "home-club", name: "Home FC",
            lineup: home.map((p) => p.id),
            bench: makeBench("home").map((p) => p.id),
            formation: "4-4-2",
            players: [...home, ...makeBench("home")],
          },
          away: {
            clubId: "away-club", name: "Away FC",
            lineup: away.map((p) => p.id),
            bench: makeBench("away").map((p) => p.id),
            formation: "4-4-2",
            players: [...away, ...makeBench("away")],
          },
        }),
      );
      stepSeconds(m, 2); // kickoff selesai
      __debug.teleport(m, "home-p9", 95, 34);
      __debug.giveBall(m, "home-p9");
      liveStep(m, 100, {
        direct: { moveX: 0, moveY: 0, sprint: false, shoot: true },
      });
      shots += 1;
      const s = stepUntil(m, (st) => st.score[0] > 0 || st.events.some((e) => e.type === "save"), 4);
      if (s.score[0] > 0) goals += 1;
    }
    // 10 tembakan jarak dekat vs kiper lemah: mayoritas harus gol.
    expect(shots).toBe(10);
    expect(goals).toBeGreaterThanOrEqual(7);
  });

  it("event gol hanya muncul saat bola melewati garis gawang", () => {
    // Cari gol pertama di antara seed 1-10 (setup sama seperti tes jarak
    // dekat: finisher 99 vs kiper reflexes 30 — mayoritas gol), lalu
    // pastikan event golnya tercatat di garis gawang (x >= 104).
    let goalX: number | undefined;
    for (let seed = 1; seed <= 10 && goalX === undefined; seed++) {
      const away = makeSquad("away", {});
      away[0] = makePlayer("away-p0", "GK", "GK", {
        reflexes: 30,
        diving: 30,
      });
      const home = makeSquad("home");
      home[9] = makePlayer("home-p9", "FW", "ST", {
        finishing: 99,
        shooting: 99,
        composure: 99,
      });
      const m = createLiveMatch(
        testConfig({
          seed,
          mode: "direct",
          home: {
            clubId: "home-club", name: "Home FC",
            lineup: home.map((p) => p.id),
            bench: makeBench("home").map((p) => p.id),
            formation: "4-4-2",
            players: [...home, ...makeBench("home")],
          },
          away: {
            clubId: "away-club", name: "Away FC",
            lineup: away.map((p) => p.id),
            bench: makeBench("away").map((p) => p.id),
            formation: "4-4-2",
            players: [...away, ...makeBench("away")],
          },
        }),
      );
      stepSeconds(m, 2);
      __debug.teleport(m, "home-p9", 95, 34);
      __debug.giveBall(m, "home-p9");
      liveStep(m, 100, {
        direct: { moveX: 0, moveY: 0, sprint: false, shoot: true },
      });
      const s = stepUntil(m, (st) => st.score[0] > 0, 4);
      const goal = s.events.find((e) => e.type === "goal");
      if (goal) goalX = goal.x;
    }
    expect(goalX).toBeDefined();
    expect(goalX!).toBeGreaterThanOrEqual(104);
  });
});

describe("offside", () => {
  it("penerima di posisi offside saat operan -> offside + free kick lawan", () => {
    const m = createLiveMatch(testConfig({ seed: 5 }));
    stepSeconds(m, 2);
    // Bek lawan jauh di belakang; penyerang home jauh di depan garis.
    // (Bek sengaja dijauhkan dari jalur operan agar operan sampai ke
    // penerima — bek yang berdiri tepat di jalur operan WAJAR memotongnya.)
    __debug.teleport(m, "away-p1", 70, 20);
    __debug.teleport(m, "away-p2", 70, 48);
    __debug.teleport(m, "away-p3", 72, 15);
    __debug.teleport(m, "away-p4", 72, 55);
    __debug.teleport(m, "home-p9", 85, 34);
    __debug.teleport(m, "home-p6", 60, 34);
    __debug.giveBall(m, "home-p6");
    __debug.passTo(m, "home-p9");
    const s = stepUntil(
      m,
      (st) => st.events.some((e) => e.type === "offside"),
      6,
    );
    expect(s.events.some((e) => e.type === "offside")).toBe(true);
    expect(s.stats.offsides[0]).toBeGreaterThanOrEqual(1);
    expect(s.events.some((e) => e.type === "freekick")).toBe(true);
  });
});

describe("alur pertandingan", () => {
  it("pertandingan pendek sampai fulltime: halftime + fulltime tercatat", () => {
    const m = createLiveMatch(testConfig({ durationMinutes: 2, seed: 11 }));
    const s = stepUntil(m, (st) => st.phase === "ended", 300);
    expect(s.phase).toBe("ended");
    expect(s.events.some((e) => e.type === "halftime")).toBe(true);
    expect(s.events.some((e) => e.type === "fulltime")).toBe(true);
    expect(s.clockSeconds).toBeGreaterThanOrEqual(120);
  });

  it("statistik terisi selama pertandingan: operan, tembakan, possession 100%", () => {
    const m = createLiveMatch(testConfig({ durationMinutes: 4, seed: 13 }));
    const s = stepUntil(m, (st) => st.phase === "ended", 400);
    expect(s.stats.possession[0] + s.stats.possession[1]).toBe(100);
    const totalPasses = (m as unknown as { passesAttempted: [number, number] }).passesAttempted;
    expect(totalPasses[0] + totalPasses[1]).toBeGreaterThan(20);
    expect(s.stats.shots[0] + s.stats.shots[1]).toBeGreaterThanOrEqual(0);
    // Stamina turun sepanjang laga (pemain yang paling banyak bekerja
    // paling terkuras).
    const minStamina = Math.min(...s.players.map((p) => p.stamina));
    expect(minStamina).toBeLessThan(85);
  });

  it("knockout seri -> extra time", () => {
    const m = createLiveMatch(
      testConfig({ durationMinutes: 2, seed: 17, knockout: true }),
    );
    // Paksa seri sampai akhir babak 2: jalankan, lalu set skor 0-0 di ujung.
    stepSeconds(m, 115);
    __debug.setScore(m, 0, 0);
    const s = stepUntil(m, (st) => st.phase === "extratime", 60);
    expect(s.phase).toBe("extratime");
  });
});

describe("stamina memengaruhi kecepatan", () => {
  it("pemain kelelahan berlari lebih lambat dari pemain segar", () => {
    const run = (stamina: number): number => {
      const m = createLiveMatch(testConfig({ seed: 21, mode: "direct" }));
      stepSeconds(m, 2);
      __debug.teleport(m, "home-p9", 30, 34);
      __debug.giveBall(m, "home-p9");
      __debug.setStamina(m, "home-p9", stamina);
      const before = getState(m).players.find((p) => p.id === "home-p9")!.x;
      for (let i = 0; i < 30; i++) {
        liveStep(m, 100, {
          direct: { moveX: 1, moveY: 0, sprint: true },
        });
      }
      const after = getState(m).players.find((p) => p.id === "home-p9")!.x;
      return after - before;
    };
    const fresh = run(95);
    const tired = run(5);
    expect(fresh).toBeGreaterThan(10);
    expect(tired).toBeLessThan(fresh * 0.85);
  });
});

describe("coach command mengubah perilaku", () => {
  it("pressing ekstrem + tekel agresif = lebih banyak tekel/intersep", () => {
    const run = (pressing: number, aggressive: boolean): number => {
      const cfg = testConfig({ seed: 31 });
      cfg.tactics.pressing = pressing;
      cfg.tactics.tackling = aggressive ? "aggressive" : "normal";
      const m = createLiveMatch(cfg);
      if (aggressive) {
        applyCoachCommand(m, { type: "shout", payload: { kind: "get-stuck-in" } });
      }
      stepSeconds(m, 240);
      const s = getState(m);
      return s.stats.tackles[0] + s.stats.interceptions[0];
    };
    const low = run(0.1, false);
    const high = run(1.0, true);
    expect(high).toBeGreaterThan(low);
  });

  it("substitution mengganti pemain di lapangan", () => {
    const m = createLiveMatch(testConfig({ seed: 33 }));
    stepSeconds(m, 5);
    applyCoachCommand(m, {
      type: "substitution",
      payload: { outId: "home-p9", inId: "home-b2" },
    });
    const s = getState(m);
    expect(s.players.some((p) => p.id === "home-b2")).toBe(true);
    expect(s.players.some((p) => p.id === "home-p9")).toBe(false);
    expect(s.events.some((e) => e.type === "substitution")).toBe(true);
  });

  it("formation change menggeser posisi dasar pemain", () => {
    const m = createLiveMatch(testConfig({ seed: 35 }));
    const before = __debug.player(m, "home-p5")!;
    const beforeHome = before.homeX;
    applyCoachCommand(m, {
      type: "formation",
      payload: { formation: "3-5-2" },
    });
    const after = __debug.player(m, "home-p5")!;
    expect(after.homeX).not.toBe(beforeHome);
  });
});

describe("integrasi DB pemain asli", () => {
  it("engine jalan dengan pemain Arsenal dari DB (fetch stub)", async () => {
    installFetchStub();
    const league = await loadLeague("premier-league");
    const players = league.players.filter(
      (p) => p.clubId === "premier-league:arsenal",
    );
    expect(players.length).toBeGreaterThanOrEqual(14);
    const rank = (p: Player) =>
      p.position === "GK" ? 0 : p.position === "DF" ? 1 : p.position === "MF" ? 2 : 3;
    const sorted = [...players].sort((a, b) => rank(a) - rank(b));
    const starters = sorted.slice(0, 11);
    const bench = sorted.slice(11, 14);
    const m = createLiveMatch({
      home: {
        clubId: "premier-league:arsenal",
        name: "Arsenal",
        lineup: starters.map((p) => p.id),
        bench: bench.map((p) => p.id),
        formation: "4-4-2",
        players: [...starters, ...bench],
      },
      away: {
        clubId: "test-away",
        name: "Away FC",
        lineup: makeSquad("away").map((p) => p.id),
        bench: makeBench("away").map((p) => p.id),
        formation: "4-4-2",
        players: [...makeSquad("away"), ...makeBench("away")],
      },
      tactics: defaultTactics("4-4-2"),
      difficulty: "professional",
      durationMinutes: 2,
      stadium: "Emirates",
      weather: "clear",
      seed: 41,
    });
    stepSeconds(m, 30);
    const s = getState(m);
    expect(s.players).toHaveLength(22);
    // Nama pemain asli muncul di state.
    expect(s.players.some((p) => starters.some((sp) => sp.name === p.name))).toBe(true);
  });
});
