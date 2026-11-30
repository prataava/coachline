// Unit test AI Opponent COACHLINE (Gelombang 2, agen AI-OPPONENT).
//
// Yang diuji:
// 1. 7 filosofi menghasilkan parameter taktik yang BERBEDA satu sama lain.
// 2. Adaptasi memicu perintah menyerang saat tertinggal menit 60+.
// 3. Adaptasi memicu perintah bertahan saat unggul menit 75+.
// 4. Legendary vs Beginner mengubah modifier reaksi/keputusan terukur.
// 5. Scout report terbentuk dari klub DB nyata (bukan karangan).
// 6. detectWeakness menemukan kelemahan formasi + kondisi live.
// 7. getPhilosophy memetakan 250 klub; klub tak dikenal -> fallback estimasi.
//
// State pertandingan dibuat sintetis (bukan hasil simulasi engine) agar
// tiap skenario deterministik.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getFormation } from "../../src/lib/engine/tactical-engine";
import type {
  MatchEvent,
  MatchState,
  PlayerState,
} from "../../src/lib/engine/live/types";
import {
  CLUB_PHILOSOPHY_COUNT,
  PHILOSOPHIES,
  adaptTactics,
  buildScoutReport,
  detectWeakness,
  difficultyDelta,
  difficultyModifiers,
  getPhilosophy,
  listPhilosophies,
  philosophyTactics,
  tacticsSignature,
} from "../../src/lib/engine/ai";
import type { Philosophy } from "../../src/lib/engine/ai";
import { getPlayersByClub } from "../../src/lib/data/loader";

const DATA_DIR = join(process.cwd(), "public", "data");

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

// ---------------------------------------------------------------------------
// Builder state sintetis
// ---------------------------------------------------------------------------

function player(
  id: string,
  team: 0 | 1,
  position: string,
  x: number,
  y: number,
  stamina = 80,
): PlayerState {
  return {
    id,
    team,
    name: id,
    position,
    x,
    y,
    vx: 0,
    vy: 0,
    speed: 0,
    stamina,
    hasBall: false,
  };
}

/** 11 pemain standar di posisi netral (tengah lapangan sendiri). */
function eleven(team: 0 | 1, prefix: string): PlayerState[] {
  const spots: [string, number, number][] = [
    ["GK", 4, 34],
    ["DF", 25, 12],
    ["DF", 25, 28],
    ["DF", 25, 40],
    ["DF", 25, 56],
    ["MF", 45, 15],
    ["MF", 45, 34],
    ["MF", 45, 53],
    ["FW", 65, 20],
    ["FW", 65, 34],
    ["FW", 65, 48],
  ];
  return spots.map(([pos, x, y], i) =>
    player(`${prefix}-${i}`, team, pos, team === 0 ? x : 105 - x, y),
  );
}

function makeState(opts: {
  minute: number;
  homeScore: number;
  awayScore: number;
  phase?: MatchState["phase"];
  ourPlayers?: PlayerState[];
  oppPlayers?: PlayerState[];
  events?: MatchEvent[];
}): MatchState {
  return {
    clockSeconds: opts.minute * 60,
    phase: opts.phase ?? "playing",
    score: [opts.homeScore, opts.awayScore],
    possession: null,
    ball: { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null },
    players: [...(opts.ourPlayers ?? eleven(0, "home")), ...(opts.oppPlayers ?? eleven(1, "away"))],
    events: opts.events ?? [],
    stats: {
      possession: [50, 50],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      xG: [0, 0],
      passAccuracy: [0, 0],
      tackles: [0, 0],
      interceptions: [0, 0],
      fouls: [0, 0],
      corners: [0, 0],
      offsides: [0, 0],
    },
  };
}

const BASE_CTX = {
  opponentTeam: 1 as const,
  ourTeam: 0 as const,
  ourFormation: "4-4-2",
  lastAdaptationMinute: null as number | null,
};

// ---------------------------------------------------------------------------
// 1. Filosofi
// ---------------------------------------------------------------------------

describe("filosofi lawan (7 tipe)", () => {
  it("ketujuh filosofi ada dan formasinya valid di engine", () => {
    const list = listPhilosophies();
    expect(list).toHaveLength(7);
    for (const p of list) {
      expect(getFormation(p.tactics.formation)).toBeDefined();
      expect(p.traits.length).toBeGreaterThan(0);
      expect(p.strengths.length).toBeGreaterThan(0);
      expect(p.weaknesses.length).toBeGreaterThan(0);
    }
  });

  it("ketujuh filosofi menghasilkan parameter taktik yang BERBEDA satu sama lain", () => {
    const list = listPhilosophies();
    const signatures = list.map((p) => tacticsSignature(p.tactics));
    expect(new Set(signatures).size).toBe(7);
    // Periksa per pasangan: minimal 3 parameter numerik berbeda.
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i].tactics;
        const b = list[j].tactics;
        const numeric: (keyof typeof a)[] = [
          "tempo",
          "width",
          "passingDirectness",
          "pressing",
          "defensiveLine",
          "lineOfEngagement",
          "urgency",
        ];
        const differing = numeric.filter((k) => a[k] !== b[k]);
        expect(differing.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("filosofi ekstrem punya nilai ekstrem yang masuk akal", () => {
    expect(PHILOSOPHIES["low-block"].tactics.defensiveLine).toBeLessThan(0.25);
    expect(PHILOSOPHIES["high-line"].tactics.defensiveLine).toBeGreaterThan(0.9);
    expect(PHILOSOPHIES["high-pressing"].tactics.pressing).toBeGreaterThan(0.9);
    expect(PHILOSOPHIES["direct"].tactics.passingDirectness).toBeGreaterThan(0.9);
    expect(PHILOSOPHIES["positional-play"].tactics.passingDirectness).toBeLessThan(0.25);
    expect(PHILOSOPHIES["positional-play"].tactics.offsideTrap).toBe(true);
    expect(PHILOSOPHIES["low-block"].tactics.mentality).toBe("defensive");
  });

  it("philosophyTactics mengembalikan salinan (tidak merusak data master)", () => {
    const t = philosophyTactics("possession");
    t.pressing = 0;
    expect(PHILOSOPHIES["possession"].tactics.pressing).not.toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getPhilosophy / pemetaan klub
// ---------------------------------------------------------------------------

describe("getPhilosophy (klub -> filosofi)", () => {
  it("memetakan 250 klub dari DB", () => {
    expect(CLUB_PHILOSOPHY_COUNT).toBe(250);
  });

  it("klub besar yang gayanya dikenal luas terpetakan sebagai riset", () => {
    expect(getPhilosophy("premier-league:arsenal").philosophy.id).toBe("possession");
    expect(getPhilosophy("premier-league:arsenal").source).toBe("riset");
    expect(getPhilosophy("premier-league:manchester-city").philosophy.id).toBe("positional-play");
    expect(getPhilosophy("la-liga:atletico-madrid").philosophy.id).toBe("low-block");
    expect(getPhilosophy("la-liga:real-madrid").philosophy.id).toBe("counter-attack");
    expect(getPhilosophy("la-liga:barcelona").philosophy.id).toBe("possession");
    expect(getPhilosophy("premier-league:liverpool").philosophy.id).toBe("high-pressing");
    expect(getPhilosophy("serie-a:inter").philosophy.id).toBe("counter-attack");
    expect(getPhilosophy("bundesliga:bayern-munchen").philosophy.id).toBe("high-line");
    expect(getPhilosophy("ligue-1:paris-saint-germain").philosophy.id).toBe("positional-play");
  });

  it("klub tak dikenal memakai fallback estimasi (bukan karangan gaya)", () => {
    const unknown = getPhilosophy("liga-antah-berantah:klub-fiktif");
    expect(unknown.source).toBe("estimasi");
    expect(unknown.confidence).toBe("rendah");
    expect(unknown.philosophy.id).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Difficulty
// ---------------------------------------------------------------------------

describe("difficultyModifiers (tanpa boost statistik)", () => {
  it("angka dasar sama dengan tabel difficultyParams engine", () => {
    // Tabel engine (ai-teammate.ts): beginner 0.55/3.5/0.5/-2/0.45,
    // legendary 0.12/0.5/0.05/+3/0.10.
    const beg = difficultyModifiers("beginner");
    expect(beg.reactionSeconds).toBe(0.55);
    expect(beg.positioningErrorMeters).toBe(3.5);
    expect(beg.decisionNoise).toBe(0.5);
    expect(beg.pressingRadiusBonusMeters).toBe(-2);
    expect(beg.gkReactionSeconds).toBe(0.45);
    const leg = difficultyModifiers("legendary");
    expect(leg.reactionSeconds).toBe(0.12);
    expect(leg.positioningErrorMeters).toBe(0.5);
    expect(leg.decisionNoise).toBe(0.05);
    expect(leg.pressingRadiusBonusMeters).toBe(3);
    expect(leg.gkReactionSeconds).toBe(0.1);
  });

  it("Legendary vs Beginner berbeda secara TERUKUR di semua sumbu", () => {
    const d = difficultyDelta("beginner", "legendary");
    expect(d.reactionSeconds).toBeCloseTo(-0.43, 2); // 0.55 -> 0.12
    expect(d.positioningErrorMeters).toBeCloseTo(-3.0, 2); // 3.5 -> 0.5
    expect(d.decisionQuality).toBeCloseTo(0.45, 2); // 0.50 -> 0.95
    expect(d.pressingCoordination).toBeCloseTo(0.7, 2); // 0.25 -> 0.95
    const beg = difficultyModifiers("beginner");
    const leg = difficultyModifiers("legendary");
    expect(leg.anticipation).toBeGreaterThan(beg.anticipation);
    expect(leg.adaptationIntervalMinutes).toBeLessThan(beg.adaptationIntervalMinutes);
    expect(leg.substitutionAggression).toBeGreaterThan(beg.substitutionAggression);
  });

  it("decisionQuality selalu = 1 - decisionNoise, semua nilai dalam 0..1", () => {
    for (const level of [
      "beginner",
      "amateur",
      "semipro",
      "professional",
      "worldclass",
      "legendary",
    ] as const) {
      const m = difficultyModifiers(level);
      expect(m.decisionQuality).toBeCloseTo(1 - m.decisionNoise, 5);
      for (const v of [
        m.decisionNoise,
        m.decisionQuality,
        m.pressingCoordination,
        m.anticipation,
        m.riskAppetite,
        m.substitutionAggression,
      ]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it("kesulitan naik secara monoton (reaksi/error/noise turun, koordinasi naik)", () => {
    const levels = [
      "beginner",
      "amateur",
      "semipro",
      "professional",
      "worldclass",
      "legendary",
    ] as const;
    const mods = levels.map((l) => difficultyModifiers(l));
    for (let i = 1; i < mods.length; i++) {
      expect(mods[i].reactionSeconds).toBeLessThan(mods[i - 1].reactionSeconds);
      expect(mods[i].positioningErrorMeters).toBeLessThan(mods[i - 1].positioningErrorMeters);
      expect(mods[i].decisionNoise).toBeLessThan(mods[i - 1].decisionNoise);
      expect(mods[i].pressingCoordination).toBeGreaterThan(mods[i - 1].pressingCoordination);
    }
  });
});

// ---------------------------------------------------------------------------
// detectWeakness
// ---------------------------------------------------------------------------

describe("detectWeakness", () => {
  it("formasi tanpa CDM terdeteksi (4-4-2)", () => {
    const w = detectWeakness("4-4-2", eleven(0, "home"));
    expect(w.some((x) => x.kind === "no-defensive-midfielder")).toBe(true);
  });

  it("formasi dengan CDM tidak dilaporkan tanpa gelandang bertahan (4-3-3)", () => {
    const w = detectWeakness("4-3-3", eleven(0, "home"));
    expect(w.some((x) => x.kind === "no-defensive-midfielder")).toBe(false);
  });

  it("kalah jumlah di tengah terdeteksi saat lawan punya 2 gelandang lebih", () => {
    const ours = eleven(0, "home").filter((p) => p.position !== "MF");
    ours.push(player("home-mf1", 0, "MF", 45, 30));
    ours.push(player("home-mf2", 0, "MF", 45, 38));
    const opps = eleven(1, "away").filter((p) => p.position !== "MF");
    for (let i = 0; i < 4; i++) {
      opps.push(player(`away-mf${i}`, 1, "MF", 60, 20 + i * 8));
    }
    const w = detectWeakness("4-4-2", ours, { opponentPlayers: opps });
    const found = w.find((x) => x.kind === "midfield-outnumbered");
    expect(found).toBeDefined();
    expect(found!.severity).toBe(3);
  });

  it("full-back yang terlalu tinggi terdeteksi di sisi yang benar", () => {
    const ours = eleven(0, "home");
    // DF kiri maju jauh ke sepertiga serang (x=88, y=10, menyerang +x).
    ours[1] = player("home-lb", 0, "DF", 88, 10);
    const w = detectWeakness("4-4-2", ours, { ourAttackDir: 1 });
    const found = w.find((x) => x.kind === "high-fullbacks");
    expect(found).toBeDefined();
    expect(found!.zone).toBe("left");
    expect(found!.severity).toBeGreaterThanOrEqual(2);
  });

  it("sisi yang pemainnya kelelahan terdeteksi", () => {
    const ours = eleven(0, "home");
    ours[5] = player("home-lm", 0, "MF", 45, 10, 30);
    ours[6] = player("home-lcm", 0, "MF", 45, 14, 28);
    const w = detectWeakness("4-4-2", ours);
    const found = w.find((x) => x.kind === "tired-flank");
    expect(found).toBeDefined();
    expect(found!.zone).toBe("left");
  });

  it("bermain dengan 10 orang terdeteksi", () => {
    const ours = eleven(0, "home").slice(0, 10);
    const w = detectWeakness("4-4-2", ours);
    expect(w.some((x) => x.kind === "man-down" && x.severity === 3)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// adaptTactics
// ---------------------------------------------------------------------------

describe("adaptTactics", () => {
  const philosophy: Philosophy = PHILOSOPHIES["counter-attack"];

  it("tidak ada perintah sebelum kickoff / setelah selesai", () => {
    const prematch = makeState({ minute: 0, homeScore: 0, awayScore: 0, phase: "prematch" });
    expect(adaptTactics(prematch, philosophy, "professional", { ...BASE_CTX, trigger: "interval" })).toEqual([]);
  });

  it("TERTINGGAL menit 60+ -> perintah menyerang (mentality + urgensi + garis naik)", () => {
    const state = makeState({ minute: 65, homeScore: 1, awayScore: 0 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    expect(cmds.length).toBeGreaterThan(0);
    const mentality = cmds.find((c) => c.type === "mentality");
    expect(mentality).toBeDefined();
    expect(["attacking", "very-attacking"]).toContain(
      (mentality!.payload as { value: string }).value,
    );
    const tweak = cmds.find((c) => c.type === "tweak");
    expect(tweak).toBeDefined();
    expect((tweak!.payload as { urgency?: string }).urgency).toBe("increase");
    expect((tweak!.payload as { defensiveLine?: string }).defensiveLine).toBe("push");
    expect(cmds.some((c) => c.type === "shout")).toBe(true);
  });

  it("TERTINGGAL menit 75+ -> sangat menyerang + ganti formasi 3-4-3", () => {
    const state = makeState({ minute: 78, homeScore: 2, awayScore: 0 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    const mentality = cmds.find((c) => c.type === "mentality");
    expect((mentality!.payload as { value: string }).value).toBe("very-attacking");
    const formation = cmds.find((c) => c.type === "formation");
    expect(formation).toBeDefined();
    expect((formation!.payload as { formation: string }).formation).toBe("3-4-3");
  });

  it("TERTINGGAL menit 80+ -> kiper ikut menyerang", () => {
    const state = makeState({ minute: 84, homeScore: 1, awayScore: 0 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    const tweak = cmds.find((c) => c.type === "tweak");
    expect((tweak!.payload as { gkJoinAttack?: boolean }).gkJoinAttack).toBe(true);
  });

  it("UNGGUL menit 75+ -> perintah bertahan (defensive + tempo turun + garis turun)", () => {
    const state = makeState({ minute: 78, homeScore: 0, awayScore: 1 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    expect(cmds.length).toBeGreaterThan(0);
    const mentality = cmds.find((c) => c.type === "mentality");
    expect((mentality!.payload as { value: string }).value).toBe("defensive");
    const tempo = cmds.find((c) => c.type === "tempo");
    expect((tempo!.payload as { value: string }).value).toBe("decrease");
    const tweak = cmds.find((c) => c.type === "tweak");
    expect((tweak!.payload as { defensiveLine?: string }).defensiveLine).toBe("drop");
    expect((tweak!.payload as { pressing?: string }).pressing).toBe("decrease");
  });

  it("UNGGUL menit 60-74 -> melambat tanpa langsung parkir bus", () => {
    const state = makeState({ minute: 65, homeScore: 0, awayScore: 1 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    expect(cmds.some((c) => c.type === "tempo")).toBe(true);
    expect(cmds.some((c) => c.type === "mentality")).toBe(false);
  });

  it("IMBANG menit 80+ -> menyerang untuk menang", () => {
    const state = makeState({ minute: 82, homeScore: 1, awayScore: 1 });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    const mentality = cmds.find((c) => c.type === "mentality");
    expect((mentality!.payload as { value: string }).value).toBe("attacking");
  });

  it("interval di-rate-limit oleh kesulitan (beginner 15 mnt), tapi gol selalu lolos", () => {
    const state = makeState({ minute: 62, homeScore: 1, awayScore: 0 });
    const limited = adaptTactics(state, philosophy, "beginner", {
      ...BASE_CTX,
      trigger: "interval",
      lastAdaptationMinute: 60,
    });
    expect(limited).toEqual([]);
    const onGoal = adaptTactics(state, philosophy, "beginner", {
      ...BASE_CTX,
      trigger: "goal",
      lastAdaptationMinute: 60,
    });
    expect(onGoal.length).toBeGreaterThan(0);
  });

  it("jeda: teamtalk sesuai skor (tertinggal = passionate, unggul = calm)", () => {
    const losing = makeState({ minute: 45, homeScore: 1, awayScore: 0, phase: "halftime" });
    const cmdsLose = adaptTactics(losing, philosophy, "professional", { ...BASE_CTX, trigger: "halftime" });
    expect(cmdsLose).toHaveLength(1);
    expect(cmdsLose[0].type).toBe("teamtalk");
    expect((cmdsLose[0].payload as { kind: string }).kind).toBe("passionate");
    const winning = makeState({ minute: 45, homeScore: 0, awayScore: 1, phase: "halftime" });
    const cmdsWin = adaptTactics(winning, philosophy, "professional", { ...BASE_CTX, trigger: "halftime" });
    expect((cmdsWin[0].payload as { kind: string }).kind).toBe("calm");
  });

  it("lawan 10 orang dan tidak tertinggal -> bertahan (5-4-1)", () => {
    const oppPlayers = eleven(1, "away").slice(0, 10);
    const state = makeState({ minute: 70, homeScore: 0, awayScore: 0, oppPlayers });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    const mentality = cmds.find((c) => c.type === "mentality");
    expect((mentality!.payload as { value: string }).value).toBe("defensive");
    const formation = cmds.find((c) => c.type === "formation");
    expect((formation!.payload as { formation: string }).formation).toBe("5-4-1");
  });

  it("kita 10 orang -> AI mengeksploitasi (melebar + pressing naik)", () => {
    const ourPlayers = eleven(0, "home").slice(0, 10);
    const state = makeState({ minute: 55, homeScore: 0, awayScore: 0, ourPlayers });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    const tweak = cmds.find((c) => c.type === "tweak");
    expect((tweak!.payload as { width?: string }).width).toBe("wider");
  });

  it("pemain lawan kelelahan diganti dari bench (bila bench tersedia)", () => {
    const oppPlayers = eleven(1, "away");
    oppPlayers[6] = player("away-cm", 1, "MF", 60, 34, 20);
    const state = makeState({ minute: 70, homeScore: 0, awayScore: 0, oppPlayers });
    const cmds = adaptTactics(state, philosophy, "professional", {
      ...BASE_CTX,
      trigger: "interval",
      opponentBench: [
        { id: "bench-mf", position: "MF", stamina: 85, overall: 75 },
        { id: "bench-fw", position: "FW", stamina: 90, overall: 72 },
      ],
    });
    const sub = cmds.find((c) => c.type === "substitution");
    expect(sub).toBeDefined();
    expect((sub!.payload as { outId: string }).outId).toBe("away-cm");
    expect((sub!.payload as { inId: string }).inId).toBe("bench-mf");
  });

  it("tanpa bench, tidak ada perintah substitution", () => {
    const oppPlayers = eleven(1, "away");
    oppPlayers[6] = player("away-cm", 1, "MF", 60, 34, 20);
    const state = makeState({ minute: 70, homeScore: 0, awayScore: 0, oppPlayers });
    const cmds = adaptTactics(state, philosophy, "professional", { ...BASE_CTX, trigger: "interval" });
    expect(cmds.some((c) => c.type === "substitution")).toBe(false);
  });

  it("maksimal 5 perintah per evaluasi dan semuanya bertipe valid", () => {
    const state = makeState({ minute: 84, homeScore: 2, awayScore: 0 });
    const cmds = adaptTactics(state, philosophy, "legendary", {
      ...BASE_CTX,
      trigger: "goal",
      opponentBench: [{ id: "b1", position: "MF", stamina: 90, overall: 70 }],
    });
    expect(cmds.length).toBeLessThanOrEqual(5);
    const valid = new Set(["tweak", "shout", "substitution", "tempo", "pressing", "mentality", "formation", "teamtalk"]);
    for (const c of cmds) expect(valid.has(c.type)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Scouting (data DB nyata)
// ---------------------------------------------------------------------------

describe("scoutReport (klub DB nyata)", () => {
  it("laporan Arsenal vs Real Madrid terbentuk dari data asli", async () => {
    const report = await buildScoutReport(
      "premier-league:arsenal",
      "la-liga:real-madrid",
    );
    expect(report.homeClubName).toBe("Arsenal");
    expect(report.awayClubName).toBe("Real Madrid");
    expect(report.opponentClubName).toBe("Real Madrid");
    expect(report.opponentPhilosophy.id).toBe("counter-attack");
    expect(report.opponentPhilosophySource).toBe("riset");
    expect(report.opponentFormation).toBe("4-4-2");
    expect(report.keyPlayers.length).toBeGreaterThanOrEqual(3);
    expect(report.strengths.length).toBeGreaterThan(0);
    expect(report.weaknesses.length).toBeGreaterThan(0);
    expect(report.patterns.length).toBeGreaterThan(0);
    expect(report.counterTactics.length).toBeGreaterThan(0);
    expect(report.squadComparison.avgOverall).toBeGreaterThan(60);
    expect(report.estimated).toBe(true);
  });

  it("pemain kunci laporan adalah pemain skuad asli klub lawan (bukan karangan)", async () => {
    const report = await buildScoutReport(
      "premier-league:arsenal",
      "la-liga:real-madrid",
    );
    const squad = await getPlayersByClub("la-liga:real-madrid");
    const squadIds = new Set(squad.map((p) => p.id));
    expect(squad.length).toBeGreaterThan(20);
    for (const kp of report.keyPlayers) {
      expect(squadIds.has(kp.id)).toBe(true);
      const real = squad.find((p) => p.id === kp.id)!;
      expect(kp.name).toBe(real.name);
      expect(kp.overall).toBe(real.overall);
    }
    // Pemain kunci harus termasuk pemain overall tertinggi skuad.
    const best = [...squad].sort((a, b) => b.overall - a.overall)[0];
    expect(report.keyPlayers.some((kp) => kp.id === best.id)).toBe(true);
  });

  it("klub yang sama ditolak, klub tak dikenal melempar error", async () => {
    await expect(
      buildScoutReport("premier-league:arsenal", "premier-league:arsenal"),
    ).rejects.toThrow();
    await expect(
      buildScoutReport("premier-league:arsenal", "tidak-ada:klub"),
    ).rejects.toThrow();
  });
});
