// COACHLINE — Wave B2-E: Suggested XI harus waras menurut peran.
// Uji regresi atas temuan audit 1 Des 2026 (Madueke/Saka dipasang ST,
// Gyökeres di bangku cadangan): dengan data Arsenal nyata musim 2026/27,
// XI saran 4-3-3 harus menempatkan Gyökeres sebagai ST dan Madueke+Saka
// di sayap — tanpa nama pemain yang dikhususkan di algoritma.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORMATIONS } from "../../src/lib/engine/tactical-engine";
import { suggestXI } from "../../src/lib/game/squad-pick";
import type { Player } from "../../src/lib/data/types";

function loadArsenal(): Player[] {
  const raw = readFileSync(
    join(process.cwd(), "public/data/leagues/premier-league.json"),
    "utf-8",
  );
  const data = JSON.parse(raw) as { players: Player[] };
  return data.players.filter((p) => p.clubId === "premier-league:arsenal");
}

describe("suggestXI — Arsenal 4-3-3", () => {
  it("menempatkan striker tengah di ST dan sayap di sayap (audit 1 Des 2026)", () => {
    const squad = loadArsenal();
    expect(squad.length).toBeGreaterThanOrEqual(25);
    const formation = FORMATIONS.find((f) => f.id === "4-3-3")!;
    const { picks } = suggestXI(squad, formation.slots, {});
    expect(picks).toHaveLength(11);
    const bySlot = new Map(picks.map((p) => [p.slotDetail, p.player.name]));
    expect(bySlot.get("ST")).toBe("Viktor Gyökeres");
    expect(["LW", "RW"].map((s) => bySlot.get(s)).sort()).toEqual([
      "Bukayo Saka",
      "Noni Madueke",
    ]);
    // Satu pemain hanya sekali; kiper = Raya.
    const ids = picks.map((p) => p.player.id);
    expect(new Set(ids).size).toBe(11);
    expect(bySlot.get("GK")).toBe("David Raya");
  });

  it("pemain cedera tidak masuk XI saran", () => {
    const squad = loadArsenal();
    const formation = FORMATIONS.find((f) => f.id === "4-3-3")!;
    const gyokeres = squad.find((p) => p.name === "Viktor Gyökeres")!;
    const { picks, unavailable } = suggestXI(squad, formation.slots, {
      [gyokeres.id]: {
        fitness: 40,
        morale: 50,
        sharpness: 40,
        fatigue: 90,
        injuryWeeksLeft: 3,
      },
    });
    expect(unavailable.map((p) => p.id)).toContain(gyokeres.id);
    expect(picks.map((p) => p.player.id)).not.toContain(gyokeres.id);
  });
});
