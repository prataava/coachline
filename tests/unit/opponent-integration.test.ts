// COACHLINE — Unit test: integrasi AI lawan (Gelombang 3, INTEGRASI-B).
//
// Mencakup:
//  - applyOpponentCommand = cerminan applyCoachCommand untuk tactics[1]
//    (pressing/tempo/mentality/formation/substitution/teamtalk/tweak)
//    TANPA menyentuh tactics[0].
//  - Filosofi lawan -> taktik away (klub dikenal vs fallback klub tak dikenal).
//  - Loop adaptasi end-to-end pada match engine nyata: lawan tertinggal
//    menit 60+ -> perintah menyerang diterapkan ke tactics[1] via
//    runOpponentAdaptation + applyOpponentCommand; rate-limit interval
//    mencegah spam; team talk half-time hanya sekali.
import { describe, expect, it } from "vitest";
import { adaptTactics, getPhilosophy } from "../../src/lib/engine/ai";
import { PHILOSOPHIES } from "../../src/lib/engine/ai/philosophies";
import {
  applyCoachCommand,
  applyOpponentCommand,
  createLiveMatch,
  getState,
} from "../../src/lib/engine/live";
import {
  createOpponentAi,
  describeOpponentCommands,
  opponentBenchFromMatch,
  opponentTactics,
  runOpponentAdaptation,
} from "../../src/lib/play/opponent-ai";
import { testConfig } from "./live-helpers";

function overallMap(): Map<string, number> {
  const m = new Map<string, number>();
  for (const prefix of ["home", "away"]) {
    for (let i = 0; i < 11; i++) m.set(`${prefix}-p${i}`, 75);
    for (let i = 0; i < 3; i++) m.set(`${prefix}-b${i}`, 70);
  }
  return m;
}

describe("applyOpponentCommand (cerminan applyCoachCommand untuk tim away)", () => {
  it("pressing naik mengubah tactics[1] saja, tactics[0] tidak tersentuh", () => {
    const m = createLiveMatch(testConfig());
    const beforeHome = m.tactics[0].pressing;
    applyOpponentCommand(m, { type: "pressing", payload: { value: "increase" } });
    expect(m.tactics[1].pressing).toBeCloseTo(0.7);
    expect(m.tactics[0].pressing).toBe(beforeHome);
  });

  it("tweak pressing naik mengubah perilaku away (pressing taktik naik)", () => {
    const m = createLiveMatch(testConfig());
    applyOpponentCommand(m, {
      type: "tweak",
      payload: { pressing: "increase", defensiveLine: "push" },
    });
    expect(m.tactics[1].pressing).toBeCloseTo(0.7);
    expect(m.tactics[1].defensiveLine).toBeCloseTo(0.7);
    expect(m.tactics[0].pressing).toBeCloseTo(0.5);
  });

  it("tempo + mentality menyerang diterapkan ke tactics[1]", () => {
    const m = createLiveMatch(testConfig());
    applyOpponentCommand(m, { type: "tempo", payload: { value: "increase" } });
    applyOpponentCommand(m, {
      type: "mentality",
      payload: { value: "attacking" },
    });
    expect(m.tactics[1].tempo).toBeCloseTo(0.65);
    expect(m.tactics[1].mentality).toBe("attacking");
    expect(m.tactics[0].mentality).toBe("balanced");
  });

  it("formation mengubah tactics[1] + menghitung ulang posisi home away", () => {
    const m = createLiveMatch(testConfig());
    const before = new Map(
      m.players
        .filter((p) => p.team === 1 && p.position !== "GK")
        .map((p) => [p.id, [p.homeX, p.homeY] as const]),
    );
    applyOpponentCommand(m, {
      type: "formation",
      payload: { formation: "5-4-1" },
    });
    expect(m.tactics[1].formation).toBe("5-4-1");
    expect(m.tactics[0].formation).toBe("4-4-2");
    const changed = m.players.filter((p) => {
      if (p.team !== 1 || p.position === "GK") return false;
      const b = before.get(p.id);
      return b !== undefined && (b[0] !== p.homeX || b[1] !== p.homeY);
    });
    expect(changed.length).toBeGreaterThan(0);
  });

  it("formation tak dikenal ditolak (tactics[1] tidak berubah)", () => {
    const m = createLiveMatch(testConfig());
    applyOpponentCommand(m, {
      type: "formation",
      payload: { formation: "9-9-9" },
    });
    expect(m.tactics[1].formation).toBe("4-4-2");
  });

  it("substitution away: pemain bench masuk, starter keluar ke bench[1], event team 1", () => {
    const m = createLiveMatch(testConfig());
    applyOpponentCommand(m, {
      type: "substitution",
      payload: { outId: "away-p5", inId: "away-b1" },
    });
    expect(m.players.some((p) => p.id === "away-b1" && p.team === 1)).toBe(true);
    expect(m.players.some((p) => p.id === "away-p5")).toBe(false);
    expect(m.bench[1].some((p) => p.id === "away-p5")).toBe(true);
    expect(m.bench[0].some((p) => p.id === "away-p5")).toBe(false);
    const ev = m.events.find((e) => e.type === "substitution");
    expect(ev).toBeDefined();
    expect(ev!.team).toBe(1);
    expect(ev!.playerId).toBe("away-b1");
  });

  it("substitution tidak bisa menarik pemain home (guard tim)", () => {
    const m = createLiveMatch(testConfig());
    applyOpponentCommand(m, {
      type: "substitution",
      payload: { outId: "home-p5", inId: "away-b1" },
    });
    expect(m.players.some((p) => p.id === "away-b1")).toBe(false);
    expect(m.players.some((p) => p.id === "home-p5")).toBe(true);
  });

  it("teamtalk calm menambah stamina pemain away saja", () => {
    const m = createLiveMatch(testConfig());
    const awayBefore = m.players.find((p) => p.team === 1)!.stamina;
    const homeBefore = m.players.find((p) => p.team === 0)!.stamina;
    applyOpponentCommand(m, { type: "teamtalk", payload: { kind: "calm" } });
    expect(m.players.find((p) => p.team === 1)!.stamina).toBeCloseTo(
      awayBefore + 3,
    );
    expect(m.players.find((p) => p.team === 0)!.stamina).toBe(homeBefore);
  });

  it("applyCoachCommand tetap hanya menyentuh tactics[0] (tidak regresi)", () => {
    const m = createLiveMatch(testConfig());
    applyCoachCommand(m, { type: "pressing", payload: { value: "increase" } });
    expect(m.tactics[0].pressing).toBeCloseTo(0.7);
    expect(m.tactics[1].pressing).toBeCloseTo(0.5);
  });
});

describe("filosofi lawan -> taktik away", () => {
  it("klub dikenal: Liverpool = high-pressing (riset), bukan fallback", () => {
    const { tactics, philosophy, source, fallback } = opponentTactics(
      "premier-league:liverpool",
    );
    expect(fallback).toBe(false);
    expect(source).toBe("riset");
    expect(philosophy.id).toBe("high-pressing");
    expect(tactics.formation).toBe(
      PHILOSOPHIES["high-pressing"].tactics.formation,
    );
    expect(tactics.pressing).toBeCloseTo(
      PHILOSOPHIES["high-pressing"].tactics.pressing,
    );
  });

  it("klub tak dikenal: fallback reputasi + flag fallback (dicatat)", () => {
    const { tactics, fallback, source } = opponentTactics(
      "liga-tidak-ada:klub-fiktif",
    );
    expect(fallback).toBe(true);
    expect(source).toBe("estimasi");
    // Reputasi default 60 -> direct (55..65).
    expect(tactics.formation).toBe(PHILOSOPHIES["direct"].tactics.formation);
    const direct = getPhilosophy("liga-tidak-ada:klub-fiktif");
    expect(direct.confidence).toBe("rendah");
  });

  it("createLiveMatch memakai awayTactics filosofi (bukan default generik)", () => {
    const { tactics } = opponentTactics("premier-league:liverpool");
    const m = createLiveMatch(testConfig({ awayTactics: tactics }));
    expect(m.tactics[1].pressing).toBeCloseTo(tactics.pressing);
    expect(m.tactics[1].formation).toBe(tactics.formation);
  });
});

describe("loop adaptasi lawan end-to-end (engine nyata)", () => {
  function trailingMatch() {
    const m = createLiveMatch(testConfig());
    // Away tertinggal 0-2 di menit 65 (home unggul).
    m.score = [2, 0];
    m.clockSeconds = 65 * 60;
    return m;
  }

  it("lawan tertinggal menit 60+ -> perintah menyerang diterapkan ke tactics[1]", () => {
    const m = trailingMatch();
    const state = getState(m);
    const philosophy = PHILOSOPHIES["counter-attack"];
    const commands = adaptTactics(state, philosophy, "professional", {
      opponentTeam: 1,
      ourTeam: 0,
      ourFormation: "4-4-2",
      trigger: "interval",
      lastAdaptationMinute: null,
      opponentBench: opponentBenchFromMatch(m, overallMap()),
    });
    expect(commands.length).toBeGreaterThan(0);
    for (const cmd of commands) applyOpponentCommand(m, cmd);
    expect(m.tactics[1].mentality).toBe("attacking");
    expect(m.tactics[1].urgency).toBeGreaterThan(0.5);
    expect(m.tactics[1].defensiveLine).toBeGreaterThan(0.5);
    // Home tidak tersentuh oleh perintah lawan.
    expect(m.tactics[0].mentality).toBe("balanced");
  });

  it("runOpponentAdaptation: menerapkan perintah + mencatat menit terakhir", () => {
    const m = trailingMatch();
    const ai = createOpponentAi("premier-league:liverpool");
    const run = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(run.commands.length).toBeGreaterThan(0);
    expect(run.trigger).toBe("interval");
    expect(m.tactics[1].mentality).toBe("attacking");
    expect(ai.lastAdaptationMinute).toBe(65);
    expect(describeOpponentCommands(run.commands)).toContain("mentalitas");
  });

  it("runOpponentAdaptation: interval yang sama tidak spam (rate-limit)", () => {
    const m = trailingMatch();
    const ai = createOpponentAi("premier-league:liverpool");
    const first = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(first.commands.length).toBeGreaterThan(0);
    // Evaluasi kedua di menit yang sama -> interval belum lewat (8 mnt).
    const second = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(second.commands).toEqual([]);
    expect(ai.lastAdaptationMinute).toBe(65);
  });

  it("halftime: team talk lawan sekali saja, lalu tidak berulang", () => {
    const m = trailingMatch();
    m.phase = "halftime";
    const ai = createOpponentAi("premier-league:liverpool");
    const bench = opponentBenchFromMatch(m, overallMap());
    const first = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench,
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(first.trigger).toBe("halftime");
    expect(first.commands).toHaveLength(1);
    expect(first.commands[0].type).toBe("teamtalk");
    // Tertinggal -> passionate -> shout demand-more aktif.
    expect(m.activeShout?.kind).toBe("demand-more");
    const second = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench,
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(second.commands).toEqual([]);
  });
});
