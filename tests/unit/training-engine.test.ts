// Unit test training engine (Impl-5).
// Semua angka yang diuji adalah mekanik GAME yang didokumentasikan di
// src/lib/engine/training-engine.ts, bukan klaim medis/fakta.

import { describe, expect, it } from "vitest";
import {
  DRILLS,
  DRILLS_BY_CATEGORY,
  MAX_ATTRIBUTE_GAIN_PER_WEEK,
  ageGainFactor,
  applyTrainingWeek,
  assessSchedule,
  defaultSchedule,
} from "../../src/lib/engine/training-engine";
// (Import engine relatif; import tipe memakai alias "@/"
// dari vitest.config.ts.)
import type {
  Player,
  PlayerAttributes,
  TrainingSchedule,
  TrainingSession,
} from "@/lib/data/types";

function makeAttributes(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  return {
    passing: 70,
    shortPassing: 70,
    longPassing: 65,
    vision: 68,
    ballControl: 72,
    dribbling: 70,
    finishing: 65,
    firstTouch: 70,
    crossing: 60,
    heading: 55,
    tackling: 60,
    marking: 58,
    positioning: 65,
    shooting: 66,
    setPieces: 55,
    pace: 75,
    acceleration: 76,
    sprintSpeed: 74,
    stamina: 70,
    strength: 65,
    agility: 72,
    balance: 70,
    jumping: 60,
    naturalFitness: 75,
    leadership: 60,
    decisions: 65,
    concentration: 65,
    composure: 66,
    anticipation: 64,
    workRate: 70,
    teamwork: 68,
    determination: 70,
    aggression: 55,
    professionalism: 70,
    reflexes: 60,
    handling: 60,
    diving: 60,
    oneOnOne: 60,
    aerialAbility: 60,
    distribution: 60,
    communication: 60,
    ...overrides,
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: "p1",
    name: "Pemain Uji",
    clubId: "club-1",
    leagueId: "league-1",
    position: "MF",
    detail: "CM",
    number: 8,
    nationality: "Indonesia",
    dob: "2004-01-01",
    age: 22,
    overall: 70,
    potential: 80,
    attributes: makeAttributes(),
    fitness: 80,
    morale: 70,
    sharpness: 70,
    marketValue: 1_000_000,
    salary: 100_000,
    provenance: { source: "SIMULASI", isSimulated: true },
    ...overrides,
  };
}

let sessionCounter = 0;
function session(
  focus: string,
  category: TrainingSession["category"],
  intensity: 1 | 2 | 3,
  durationMin: number,
): TrainingSession {
  sessionCounter += 1;
  return { id: `test-${sessionCounter}`, category, focus, intensity, durationMin };
}

function emptySchedule(): TrainingSchedule {
  return {
    Senin: [],
    Selasa: [],
    Rabu: [],
    Kamis: [],
    Jumat: [],
    Sabtu: [],
    Minggu: [],
  };
}

describe("katalog drill", () => {
  it("memuat semua drill Spek §7 per kategori", () => {
    expect(DRILLS_BY_CATEGORY.technical.map((d) => d.name)).toEqual(
      expect.arrayContaining([
        "Passing",
        "Ball Control",
        "Dribbling",
        "Finishing",
        "Crossing",
        "First Touch",
        "Heading",
      ]),
    );
    expect(DRILLS_BY_CATEGORY.tactical.map((d) => d.name)).toEqual(
      expect.arrayContaining([
        "Build-up Play",
        "Pressing",
        "Counter Pressing",
        "Defensive Shape",
        "Positional Play",
        "Transition",
        "Attacking Patterns",
        "Set Pieces",
      ]),
    );
    expect(DRILLS_BY_CATEGORY.physical.map((d) => d.name)).toEqual(
      expect.arrayContaining([
        "Endurance",
        "Speed",
        "Acceleration",
        "Strength",
        "Agility",
      ]),
    );
    expect(DRILLS_BY_CATEGORY.recovery.map((d) => d.name)).toContain("Recovery");
    expect(DRILLS_BY_CATEGORY.specialized.map((d) => d.name)).toEqual(
      expect.arrayContaining([
        "Goalkeeper Training",
        "Defending",
        "Midfield Coordination",
        "Attacking Movement",
        "Finishing under Pressure",
      ]),
    );
  });

  it("setiap drill memetakan ke atribut yang dilatih", () => {
    for (const drill of DRILLS) {
      if (drill.name === "Recovery") continue; // recovery tidak menaikkan atribut
      expect(drill.primaryAttributes.length).toBeGreaterThan(0);
    }
    const passing = DRILLS.find((d) => d.name === "Passing");
    expect(passing?.primaryAttributes).toContain("shortPassing");
    const pressing = DRILLS.find((d) => d.name === "Pressing");
    expect(pressing?.primaryAttributes).toContain("workRate");
    const gk = DRILLS.find((d) => d.name === "Goalkeeper Training");
    expect(gk?.primaryAttributes).toContain("reflexes");
    expect(gk?.bestPositions).toEqual(["GK"]);
  });
});

describe("defaultSchedule", () => {
  it("berisi 7 hari dengan pola Spek §7", () => {
    const schedule = defaultSchedule();
    expect(Object.keys(schedule)).toHaveLength(7);
    expect(schedule["Senin"][0].focus).toBe("Recovery");
    expect(schedule["Senin"][0].category).toBe("recovery");
    expect(schedule["Selasa"][0].category).toBe("tactical");
    expect(schedule["Rabu"][0].category).toBe("technical");
    expect(schedule["Kamis"][0].category).toBe("tactical");
    expect(schedule["Jumat"][0].focus).toBe("Set Pieces");
    expect(schedule["Sabtu"]).toHaveLength(0); // matchday
    expect(schedule["Minggu"][0].category).toBe("recovery");
  });
});

describe("applyTrainingWeek", () => {
  it("deterministik: seed sama = hasil sama", () => {
    const schedule = defaultSchedule();
    const players = [makePlayer(), makePlayer({ id: "p2", name: "Pemain Dua", age: 28 })];
    const a = applyTrainingWeek(schedule, players, 42);
    const b = applyTrainingWeek(schedule, players, 42);
    expect(b).toEqual(a);
  });

  it("seed berbeda menghasilkan hasil yang (hampir pasti) berbeda", () => {
    const schedule = defaultSchedule();
    const players = [makePlayer()];
    const a = applyTrainingWeek(schedule, players, 1);
    const b = applyTrainingWeek(schedule, players, 999);
    expect(b).not.toEqual(a);
  });

  it("latihan berat tanpa recovery menaikkan fatigue + injuryRisk dibanding jadwal seimbang", () => {
    const heavy = emptySchedule();
    for (const day of ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const) {
      heavy[day] = [session("Endurance", "physical", 3, 90)];
    }
    const balanced = defaultSchedule();
    const player = makePlayer();
    const heavyResult = applyTrainingWeek(heavy, [player], 7);
    const balancedResult = applyTrainingWeek(balanced, [player], 7);
    expect(heavyResult.results[0].fatigue).toBeGreaterThan(
      balancedResult.results[0].fatigue,
    );
    expect(heavyResult.results[0].injuryRisk).toBeGreaterThan(
      balancedResult.results[0].injuryRisk,
    );
    expect(assessSchedule(heavy).riskLevel).toBe("Tinggi");
  });

  it("recovery menurunkan fatigue dibanding jadwal berat yang sama tanpa recovery", () => {
    const base = emptySchedule();
    for (const day of ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const) {
      base[day] = [session("Endurance", "physical", 3, 90)];
    }
    const withRecovery = emptySchedule();
    for (const day of ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const) {
      withRecovery[day] = [session("Endurance", "physical", 3, 90)];
    }
    withRecovery["Minggu"] = [session("Recovery", "recovery", 1, 90)];
    const player = makePlayer();
    const a = applyTrainingWeek(base, [player], 11);
    const b = applyTrainingWeek(withRecovery, [player], 11);
    expect(b.results[0].fatigue).toBeLessThan(a.results[0].fatigue);
    expect(b.results[0].injuryRisk).toBeLessThanOrEqual(a.results[0].injuryRisk);
  });

  it("pemain muda mendapat gain atribut lebih besar dari pemain tua", () => {
    const schedule = emptySchedule();
    schedule["Rabu"] = [
      session("Passing", "technical", 2, 90),
      session("Ball Control", "technical", 2, 90),
    ];
    const young = makePlayer({ id: "young", age: 18 });
    const old = makePlayer({ id: "old", age: 34 });
    expect(ageGainFactor(18)).toBeGreaterThan(ageGainFactor(34));
    const youngResult = applyTrainingWeek(schedule, [young], 5);
    const oldResult = applyTrainingWeek(schedule, [old], 5);
    const sum = (r: ReturnType<typeof applyTrainingWeek>) =>
      Object.values(r.results[0].attributeGains).reduce((a, b) => a + (b ?? 0), 0);
    expect(sum(youngResult)).toBeGreaterThan(sum(oldResult));
  });

  it("kenaikan satu atribut dibatasi cap +0.5 per minggu", () => {
    const schedule = emptySchedule();
    // Passing 5x seminggu dengan intensitas berat — tanpa cap akan meledak.
    for (const day of ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const) {
      schedule[day] = [session("Passing", "technical", 3, 120)];
    }
    const result = applyTrainingWeek(schedule, [makePlayer({ age: 18 })], 3);
    for (const gain of Object.values(result.results[0].attributeGains)) {
      expect(gain ?? 0).toBeLessThanOrEqual(MAX_ATTRIBUTE_GAIN_PER_WEEK);
    }
  });

  it("latihan taktik menaikkan sharpness; minggu recovery saja menurunkannya", () => {
    const tactical = emptySchedule();
    tactical["Selasa"] = [session("Build-up Play", "tactical", 2, 90)];
    tactical["Kamis"] = [session("Attacking Patterns", "tactical", 2, 90)];
    tactical["Sabtu"] = [session("Pressing", "tactical", 2, 60)]; // Sabtu terisi = bukan matchday
    const recoveryOnly = emptySchedule();
    recoveryOnly["Senin"] = [session("Recovery", "recovery", 1, 45)];
    recoveryOnly["Minggu"] = [session("Recovery", "recovery", 1, 45)];
    recoveryOnly["Sabtu"] = [session("Recovery", "recovery", 1, 45)]; // Sabtu terisi = bukan matchday
    const player = makePlayer({ sharpness: 70 });
    const a = applyTrainingWeek(tactical, [player], 21);
    const b = applyTrainingWeek(recoveryOnly, [player], 21);
    expect(a.results[0].sharpness).toBeGreaterThan(player.sharpness);
    expect(b.results[0].sharpness).toBeLessThan(player.sharpness);
  });

  it("latihan sesuai posisi memberi gain lebih besar daripada di luar posisi", () => {
    const schedule = emptySchedule();
    schedule["Rabu"] = [session("Finishing", "technical", 2, 90)];
    const striker = makePlayer({ id: "fw", position: "FW", detail: "ST" });
    const keeper = makePlayer({ id: "gk", position: "GK", detail: "GK" });
    const a = applyTrainingWeek(schedule, [striker], 31);
    const b = applyTrainingWeek(schedule, [keeper], 31);
    expect(a.results[0].attributeGains.finishing ?? 0).toBeGreaterThan(
      b.results[0].attributeGains.finishing ?? 0,
    );
  });

  it("pemain cedera tidak berlatih dan pulih bertahap", () => {
    const schedule = defaultSchedule();
    const player = makePlayer();
    const result = applyTrainingWeek(schedule, [player], 77, {
      [player.id]: {
        fitness: 80,
        morale: 70,
        sharpness: 70,
        fatigue: 40,
        injuryWeeksLeft: 2,
      },
    });
    const r = result.results[0];
    expect(r.attributeGains).toEqual({});
    expect(r.injuredWeeksRemaining).toBe(1);
    expect(r.injury).not.toBeNull();
    expect(r.fatigue).toBeLessThan(40);
  });

  it("laporan mingguan memuat ringkasan dan peringatan kelelahan saat beban berat", () => {
    const heavy = emptySchedule();
    for (const day of ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const) {
      heavy[day] = [session("Endurance", "physical", 3, 90)];
    }
    const result = applyTrainingWeek(heavy, [makePlayer()], 7);
    expect(result.summary.length).toBeGreaterThan(0);
    expect(result.weekLoad).toBeGreaterThan(0);
    expect(result.results[0].warnings.length).toBeGreaterThan(0);
  });
});
