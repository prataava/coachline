// Unit test Gelombang 3 (INTEGRASI-A): auto-fill line-up HARUS
// menghormati posisi pemain dari DB.
// Regresi bug COACH-MODE: striker (Gyökeres) pernah mendarat di slot GK.
// Aturan: slot GK hanya kiper, DF hanya bek, MF hanya gelandang,
// FW hanya penyerang; bila satu lini habis, slot dibiarkan kosong.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  autoPickLineup,
  autoPickLineupForFormations,
  filledSlots,
  isLineupComplete,
} from "../../src/lib/play/lineup";
import { FORMATIONS } from "../../src/lib/engine/tactical-engine";
import type { Player, PositionCode } from "../../src/lib/data/types";

function makePlayer(
  id: string,
  name: string,
  position: PositionCode,
  overall: number,
): Player {
  return {
    id,
    name,
    clubId: "club-arsenal",
    leagueId: "league-a",
    position,
    detail: position,
    number: null,
    nationality: "Inggris",
    dob: null,
    age: 25,
    overall,
    potential: overall,
    attributes: {} as Player["attributes"],
    fitness: 90,
    morale: 70,
    sharpness: 70,
    marketValue: 1_000_000,
    salary: 100_000,
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

/**
 * Skuad mirip Arsenal (31 pemain: 3 GK, 12 DF, 8 MF, 8 FW).
 * Gyökeres sengaja dibuat pemain rating TERTINGGI skuad (88) — persis
 * kondisi yang dulu memicu bug: fallback "pemain terbaik apa pun
 * posisinya" akan menaruhnya di slot GK bila tidak ada kiper yang
 * cocok; dengan aturan ketat ia harus tetap di lini serang.
 */
function makeArsenalLikeSquad(): Player[] {
  const squad: Player[] = [
    makePlayer("gk-raya", "David Raya", "GK", 77),
    makePlayer("gk-meslier", "Illan Meslier", "GK", 73),
    makePlayer("gk-kepa", "Kepa Arrizabalaga", "GK", 71),
    makePlayer("fw-gyokeres", "Viktor Gyökeres", "FW", 88),
  ];
  for (let i = 1; i <= 12; i++)
    squad.push(makePlayer(`df${i}`, `Bek ${i}`, "DF", 78 - i));
  for (let i = 1; i <= 8; i++)
    squad.push(makePlayer(`mf${i}`, `Gelandang ${i}`, "MF", 80 - i));
  for (let i = 1; i <= 7; i++)
    squad.push(makePlayer(`fw${i}`, `Penyerang ${i}`, "FW", 84 - i));
  return squad;
}

function formation(id: string) {
  return FORMATIONS.find((f) => f.id === id)!;
}

describe("autoPickLineup menghormati posisi (regresi Gyökeres di GK)", () => {
  it("Arsenal 4-4-2: slot GK adalah kiper asli, bukan striker", () => {
    const squad = makeArsenalLikeSquad();
    const lineup = autoPickLineup(squad, formation("4-4-2").slots);
    expect(isLineupComplete(lineup, formation("4-4-2").slots)).toBe(true);
    const byId = new Map(squad.map((p) => [p.id, p]));
    // Slot 0 = GK: harus David Raya (kiper rating tertinggi), bukan Gyökeres.
    expect(byId.get(lineup[0]!)?.name).toBe("David Raya");
    expect(byId.get(lineup[0]!)?.position).toBe("GK");
    expect(lineup[0]).not.toBe("fw-gyokeres");
    // Gyökeres tetap di lini serang (slot FW), bukan di gawang/belakang.
    const gyokeresSlot = Object.entries(lineup).find(
      ([, id]) => id === "fw-gyokeres",
    );
    expect(gyokeresSlot).toBeDefined();
    const slotIdx = Number(gyokeresSlot![0]);
    expect(formation("4-4-2").slots[slotIdx].position).toBe("FW");
  });

  it("semua 12 formasi: 11 pemain, tiap slot diisi posisi yang valid", () => {
    const squad = makeArsenalLikeSquad();
    const byId = new Map(squad.map((p) => [p.id, p]));
    for (const f of FORMATIONS) {
      const lineup = autoPickLineup(squad, f.slots);
      expect(isLineupComplete(lineup, f.slots)).toBe(true);
      expect(filledSlots(lineup, f.slots)).toBe(11);
      for (let i = 0; i < f.slots.length; i++) {
        const player = byId.get(lineup[i]!);
        expect(player).toBeDefined();
        expect(player!.position).toBe(f.slots[i].position);
      }
      // Tidak ada striker di slot GK di formasi apa pun.
      expect(byId.get(lineup[0]!)?.position).toBe("GK");
    }
  });

  it("skuad tanpa kiper: slot GK dibiarkan kosong, bukan diisi penyerang", () => {
    const squad = makeArsenalLikeSquad().filter((p) => p.position !== "GK");
    const slots = formation("4-4-2").slots;
    const lineup = autoPickLineup(squad, slots);
    expect(lineup[0]).toBeNull();
    expect(isLineupComplete(lineup, slots)).toBe(false);
    // Slot lain tetap terisi pemain yang posisinya benar.
    const byId = new Map(squad.map((p) => [p.id, p]));
    for (let i = 1; i < slots.length; i++) {
      expect(byId.get(lineup[i]!)?.position).toBe(slots[i].position);
    }
  });

  it("autoPickLineupForFormations: skuad kekurangan MF pindah formasi, bukan salah posisi", () => {
    // Mirip Sporting Kansas City (data asli: 4 MF): 3-5-2 butuh 5 MF.
    const squad = makeArsenalLikeSquad().filter(
      (p) => !(p.position === "MF" && p.overall < 76),
    );
    expect(squad.filter((p) => p.position === "MF")).toHaveLength(4);
    const threeFiveTwo = formation("3-5-2");
    expect(isLineupComplete(autoPickLineup(squad, threeFiveTwo.slots), threeFiveTwo.slots)).toBe(false);
    const { formationIndex, lineup } = autoPickLineupForFormations(squad, [
      threeFiveTwo.slots,
      formation("4-4-2").slots,
    ]);
    // Jatuh ke 4-4-2 (butuh 4 MF) dan lengkap dengan posisi valid.
    expect(formationIndex).toBe(1);
    expect(isLineupComplete(lineup, formation("4-4-2").slots)).toBe(true);
    const byId = new Map(squad.map((p) => [p.id, p]));
    for (let i = 0; i < formation("4-4-2").slots.length; i++) {
      expect(byId.get(lineup[i]!)?.position).toBe(
        formation("4-4-2").slots[i].position,
      );
    }
  });
});

describe("autoPickLineup dengan data Arsenal ASLI (database.json)", () => {
  it("slot GK adalah kiper asli; 11 pemain semuanya pada posisi valid", () => {
    const db = JSON.parse(
      readFileSync(
        join(process.cwd(), "src/lib/data/database.json"),
        "utf-8",
      ),
    ) as { players: Player[] };
    const arsenal = db.players.filter(
      (p) => p.clubId === "premier-league:arsenal",
    );
    expect(arsenal.length).toBeGreaterThanOrEqual(25);
    const slots = formation("4-4-2").slots;
    const lineup = autoPickLineup(arsenal, slots);
    expect(isLineupComplete(lineup, slots)).toBe(true);
    const byId = new Map(arsenal.map((p) => [p.id, p]));
    const gk = byId.get(lineup[0]!);
    expect(gk?.position).toBe("GK");
    expect(gk?.name).toBe("David Raya");
    // Tidak ada striker di GK, dan semua slot valid.
    for (let i = 0; i < slots.length; i++) {
      const player = byId.get(lineup[i]!);
      expect(player).toBeDefined();
      expect(player!.position).toBe(slots[i].position);
    }
    const gyokeres = arsenal.find((p) => p.name === "Viktor Gyökeres");
    expect(gyokeres).toBeDefined();
    expect(lineup[0]).not.toBe(gyokeres!.id);
  });
});
