// ROMBAK TOTAL (Agen 3) — test helper murni seksi Skuad (hub-helpers).
import { describe, expect, it } from "vitest";
import {
  attributeAxes,
  bestXI,
  depthGroups,
  polygonPoints,
} from "./hub-helpers";
import type { Player, PlayerAttributes } from "@/lib/data/types";

function attrs(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  return {
    passing: 70,
    shortPassing: 70,
    longPassing: 70,
    vision: 70,
    ballControl: 70,
    dribbling: 70,
    finishing: 70,
    firstTouch: 70,
    crossing: 70,
    heading: 70,
    tackling: 70,
    marking: 70,
    positioning: 70,
    shooting: 70,
    setPieces: 70,
    pace: 70,
    acceleration: 70,
    sprintSpeed: 70,
    stamina: 70,
    strength: 70,
    agility: 70,
    balance: 70,
    jumping: 70,
    naturalFitness: 70,
    leadership: 70,
    decisions: 70,
    concentration: 70,
    composure: 70,
    aggression: 70,
    teamwork: 70,
    workRate: 70,
    offTheBall: 70,
    flair: 70,
    ...overrides,
  } as PlayerAttributes;
}

function player(
  id: string,
  position: Player["position"],
  overall: number,
): Player {
  return {
    id,
    name: `Pemain ${id}`,
    clubId: "club-1",
    leagueId: "league-1",
    position,
    detail: position,
    number: null,
    nationality: "Indonesia",
    dob: null,
    age: 25,
    overall,
    potential: overall,
    attributes: attrs(),
    fitness: 90,
    morale: 80,
    sharpness: 80,
    marketValue: 1_000_000,
  } as Player;
}

describe("attributeAxes", () => {
  it("merata-rata atribut yang sudah ada per sumbu", () => {
    const axes = attributeAxes(
      attrs({ passing: 90, ballControl: 80, dribbling: 70 }),
    );
    expect(axes.teknik).toBe(80);
    expect(axes.fisik).toBe(70);
  });
});

describe("polygonPoints", () => {
  it("menghasilkan 6 titik + 6 label di dalam kanvas", () => {
    const { points, labels } = polygonPoints(attributeAxes(attrs()), 180);
    expect(points.split(" ")).toHaveLength(6);
    expect(labels).toHaveLength(6);
    expect(labels.map((l) => l.label)).toEqual([
      "Teknik",
      "Menyerang",
      "Bertahan",
      "Fisik",
      "Mental",
      "Kecepatan",
    ]);
  });
});

describe("bestXI", () => {
  it("memilih 1 GK + 4 DF + 3 MF + 3 FW terbaik per OVR", () => {
    const squad = [
      player("gk1", "GK", 80),
      player("gk2", "GK", 70),
      ...[1, 2, 3, 4, 5].map((i) => player(`df${i}`, "DF", 80 - i)),
      ...[1, 2, 3, 4].map((i) => player(`mf${i}`, "MF", 82 - i)),
      ...[1, 2, 3, 4].map((i) => player(`fw${i}`, "FW", 84 - i)),
    ];
    const xi = bestXI(squad);
    expect(xi).toHaveLength(11);
    expect(xi[0].id).toBe("gk1");
    expect(xi.filter((p) => p.position === "DF")).toHaveLength(4);
    expect(xi.filter((p) => p.position === "MF")).toHaveLength(3);
    expect(xi.filter((p) => p.position === "FW")).toHaveLength(3);
    expect(xi.map((p) => p.id)).not.toContain("gk2");
  });

  it("tetap 11 bila satu lini kekurangan pemain (diisi terbaik tersisa)", () => {
    const squad = [
      player("gk1", "GK", 80),
      player("df1", "DF", 78),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => player(`mf${i}`, "MF", 80 - i)),
    ];
    expect(bestXI(squad)).toHaveLength(11);
  });
});

describe("depthGroups", () => {
  it("mengelompokkan per lini urut OVR menurun", () => {
    const groups = depthGroups([
      player("a", "DF", 70),
      player("b", "DF", 85),
      player("c", "GK", 80),
    ]);
    expect(groups.DF.map((p) => p.id)).toEqual(["b", "a"]);
    expect(groups.GK.map((p) => p.id)).toEqual(["c"]);
    expect(groups.FW).toEqual([]);
  });
});
