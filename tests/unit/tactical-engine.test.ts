import { describe, expect, it } from "vitest";
import type { FormationSlot, Player, PlayerAttributes } from "../../src/lib/data/types";
import {
  FORMATIONS,
  ROLES,
  createTactic,
  defaultInstructions,
  duplicateTactic,
  getFormation,
  roleSuitability,
  tacticSlots,
  validateFormation,
} from "../../src/lib/engine/tactical-engine";

function makeAttributes(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  return {
    passing: 60,
    shortPassing: 60,
    longPassing: 60,
    vision: 60,
    ballControl: 60,
    dribbling: 60,
    finishing: 60,
    firstTouch: 60,
    crossing: 60,
    heading: 60,
    tackling: 60,
    marking: 60,
    positioning: 60,
    shooting: 60,
    setPieces: 60,
    pace: 60,
    acceleration: 60,
    sprintSpeed: 60,
    stamina: 60,
    strength: 60,
    agility: 60,
    balance: 60,
    jumping: 60,
    naturalFitness: 60,
    leadership: 60,
    decisions: 60,
    concentration: 60,
    composure: 60,
    anticipation: 60,
    workRate: 60,
    teamwork: 60,
    determination: 60,
    aggression: 60,
    professionalism: 60,
    ...overrides,
  };
}

function makePlayer(
  overrides: Omit<Partial<Player>, "attributes"> & {
    attributes?: Partial<PlayerAttributes>;
  } = {},
): Player {
  const { attributes, ...rest } = overrides;
  return {
    id: "player-1",
    name: "Pemain Uji",
    clubId: null,
    leagueId: null,
    position: "DF",
    detail: "CB",
    number: 4,
    nationality: "Indonesia",
    dob: null,
    age: 25,
    overall: 70,
    potential: 75,
    attributes: makeAttributes(attributes),
    fitness: 90,
    morale: 80,
    sharpness: 80,
    marketValue: 1_000_000,
    salary: 100_000,
    provenance: { source: "SIMULASI", isSimulated: true },
    ...rest,
  };
}

describe("katalog formasi", () => {
  it("memiliki 12 formasi bawaan", () => {
    expect(FORMATIONS).toHaveLength(12);
    for (const id of [
      "4-3-3",
      "4-2-3-1",
      "4-4-2",
      "4-1-4-1",
      "3-5-2",
      "3-4-3",
      "3-4-2-1",
      "5-3-2",
      "5-4-1",
      "4-3-1-2",
      "4-2-2-2",
      "4-1-2-1-2",
    ]) {
      expect(getFormation(id)).toBeDefined();
    }
  });

  it("semua formasi valid: 11 slot, tepat 1 GK, tanpa tumpukan", () => {
    for (const formation of FORMATIONS) {
      expect(formation.slots).toHaveLength(11);
      const result = validateFormation(formation.slots);
      expect(result, `formasi ${formation.id} harus valid`).toEqual({
        valid: true,
        reasons: [],
      });
      const gk = formation.slots.filter((s) => s.position === "GK");
      expect(gk).toHaveLength(1);
    }
  });

  it("semua koordinat slot berada dalam 0–100", () => {
    for (const formation of FORMATIONS) {
      for (const slot of formation.slots) {
        expect(slot.x).toBeGreaterThanOrEqual(0);
        expect(slot.x).toBeLessThanOrEqual(100);
        expect(slot.y).toBeGreaterThanOrEqual(0);
        expect(slot.y).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("katalog role", () => {
  it("memiliki 20 role", () => {
    expect(ROLES).toHaveLength(20);
    for (const id of [
      "sweeper-keeper",
      "ball-playing-defender",
      "central-defender",
      "wide-centre-back",
      "full-back",
      "wing-back",
      "inverted-full-back",
      "defensive-midfielder",
      "deep-lying-playmaker",
      "box-to-box-midfielder",
      "mezzala",
      "advanced-playmaker",
      "shadow-striker",
      "winger",
      "inside-forward",
      "inverted-winger",
      "pressing-forward",
      "advanced-forward",
      "target-forward",
      "false-nine",
    ]) {
      expect(ROLES.find((r) => r.id === id)).toBeDefined();
    }
  });

  it("setiap role punya deskripsi dan atribut kunci", () => {
    for (const role of ROLES) {
      expect(role.description.length).toBeGreaterThan(20);
      expect(role.keyAttributes.length).toBeGreaterThanOrEqual(4);
      expect(role.suitablePositions.length).toBeGreaterThan(0);
      expect(role.suitableDetails.length).toBeGreaterThan(0);
    }
  });
});

describe("validateFormation", () => {
  const base: FormationSlot[] = getFormation("4-3-3")!.slots;

  it("menolak formasi 10 slot", () => {
    const result = validateFormation(base.slice(0, 10));
    expect(result.valid).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/11/);
  });

  it("menolak formasi dengan 2 kiper", () => {
    const twoGk = base.map((s, i) => (i === 1 ? { ...s, position: "GK" as const } : s));
    const result = validateFormation(twoGk);
    expect(result.valid).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/kiper/i);
  });

  it("menolak formasi tanpa kiper", () => {
    const noGk = base.map((s) => (s.position === "GK" ? { ...s, position: "DF" as const } : s));
    const result = validateFormation(noGk);
    expect(result.valid).toBe(false);
  });

  it("menolak slot yang bertumpuk", () => {
    const stacked = base.map((s, i) => (i === 2 ? { ...base[1] } : s));
    const result = validateFormation(stacked);
    expect(result.valid).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/bertumpuk/);
  });

  it("menerima formasi 4-3-3 yang sah", () => {
    expect(validateFormation(base)).toEqual({ valid: true, reasons: [] });
  });
});

describe("roleSuitability", () => {
  it("bek dengan tackling tinggi cocok jadi Central Defender", () => {
    const defender = makePlayer({
      position: "DF",
      detail: "CB",
      attributes: {
        tackling: 88,
        marking: 85,
        heading: 82,
        strength: 86,
        positioning: 84,
        concentration: 80,
      },
    });
    const score = roleSuitability(defender, "central-defender");
    expect(score).toBeGreaterThanOrEqual(80);
  });

  it("penyerang dengan finishing tinggi cocok jadi Advanced Forward", () => {
    const striker = makePlayer({
      position: "FW",
      detail: "ST",
      attributes: {
        finishing: 90,
        shooting: 88,
        pace: 84,
        positioning: 82,
        acceleration: 85,
        composure: 80,
      },
    });
    const score = roleSuitability(striker, "advanced-forward");
    expect(score).toBeGreaterThanOrEqual(80);
  });

  it("striker tidak cocok jadi Central Defender", () => {
    const striker = makePlayer({
      position: "FW",
      detail: "ST",
      attributes: { finishing: 90, tackling: 40, marking: 35 },
    });
    const asDefender = roleSuitability(striker, "central-defender");
    const asForward = roleSuitability(striker, "advanced-forward");
    expect(asDefender).toBeLessThan(asForward);
    expect(asDefender).toBeLessThan(65);
  });

  it("skor selalu dalam 0–100", () => {
    const player = makePlayer({ attributes: { tackling: 1, marking: 1 } });
    const score = roleSuitability(player, "central-defender");
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe("defaultInstructions", () => {
  it("berbeda per filosofi", () => {
    const possession = defaultInstructions("possession");
    const lowBlock = defaultInstructions("low-block");
    const gegen = defaultInstructions("gegenpressing");
    const counter = defaultInstructions("counter-attack");

    expect(possession).not.toEqual(lowBlock);
    expect(possession).not.toEqual(gegen);
    expect(gegen).not.toEqual(counter);

    // Ciri khas tiap filosofi
    expect(possession.inPossession.passingDirectness).toBe("Pendek");
    expect(lowBlock.outOfPossession.defensiveLine).toBe("Rendah");
    expect(lowBlock.outOfPossession.pressingIntensity).toBe("Rendah");
    expect(gegen.outOfPossession.pressingIntensity).toBe("Ekstrem");
    expect(gegen.inTransition.counterPress).toBe(true);
    expect(counter.inTransition.counterAttack).toBe(true);
    expect(counter.inPossession.passingDirectness).toBe("Langsung");
  });

  it("semua filosofi menghasilkan instruksi lengkap", () => {
    const philosophies = [
      "possession",
      "tiki-taka",
      "gegenpressing",
      "high-press",
      "counter-attack",
      "direct",
      "positional-play",
      "low-block",
      "mid-block",
      "vertical-tiki-taka",
      "custom",
    ] as const;
    for (const p of philosophies) {
      const inst = defaultInstructions(p);
      expect(inst.inPossession.width).toBeDefined();
      expect(inst.inTransition.gkDistribution).toBeDefined();
      expect(inst.outOfPossession.defensiveLine).toBeDefined();
    }
  });
});

describe("createTactic & duplicateTactic", () => {
  it("membuat taktik 4-3-3 dengan 11 role bawaan", () => {
    const tactic = createTactic("Taktik Utama", "4-3-3");
    expect(tactic.name).toBe("Taktik Utama");
    expect(tactic.formationId).toBe("4-3-3");
    expect(Object.keys(tactic.roles)).toHaveLength(11);
    expect(tactic.roles[0]).toBe("sweeper-keeper");
    expect(tacticSlots(tactic)).toHaveLength(11);
  });

  it("menggandakan taktik dengan id baru dan nama salinan", () => {
    const original = createTactic("Taktik Utama", "4-4-2", "gegenpressing");
    const copy = duplicateTactic(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.name).toBe("Taktik Utama (Salinan)");
    expect(copy.formationId).toBe(original.formationId);
    expect(copy.teamInstructions).toEqual(original.teamInstructions);
    // Mengubah salinan tidak mengubah aslinya.
    copy.roles[0] = "central-defender";
    expect(original.roles[0]).not.toBe("central-defender");
  });
});
