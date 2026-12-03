// Unit test override rating bintang COACHLINE.
//
// Latar: overall di database.json berasal dari estimator hash
// (src/lib/data/attributes.ts) yang langit-langitnya ~81, sehingga
// bintang kelas dunia mendapat nilai absurd (Courtois 58, Modrić 57,
// Pulisic 62, Haaland 64). src/lib/data/rating-overrides.ts mengoreksi
// 61 pemain — nilai di sana adalah ESTIMASI GAME, bukan rating resmi.
//
// Test ini mengunci hasil penerapan scripts/apply-rating-overrides.mjs:
// tiap id override harus ada di database.json dengan overall/potential
// yang diharapkan, dan tidak ada pemain mana pun dengan overall > 91.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_OVERRIDDEN_OVERALL,
  RATING_OVERRIDES,
} from "../../src/lib/data/rating-overrides";
import type { Player } from "../../src/lib/data/types";

const db = JSON.parse(
  readFileSync(join(process.cwd(), "src/lib/data/database.json"), "utf-8"),
) as { players: Player[] };
const byId = new Map(db.players.map((p) => [p.id, p]));

describe("rating overrides (estimasi game, bukan rating resmi)", () => {
  it("tabel override berisi 61 pemain, semua dengan nilai 82–91", () => {
    expect(RATING_OVERRIDES.length).toBe(61);
    expect(MAX_OVERRIDDEN_OVERALL).toBe(91);
    const ids = new Set<string>();
    for (const o of RATING_OVERRIDES) {
      expect(o.overall).toBeGreaterThanOrEqual(82);
      expect(o.overall).toBeLessThanOrEqual(91);
      expect(o.potential).toBeGreaterThanOrEqual(o.overall);
      expect(o.potential).toBeLessThanOrEqual(94);
      expect(ids.has(o.id)).toBe(false);
      ids.add(o.id);
    }
  });

  it("setiap id override ada di database.json dengan overall/potential yang diharapkan", () => {
    for (const o of RATING_OVERRIDES) {
      const player = byId.get(o.id);
      expect(player, `id override hilang dari database.json: ${o.id}`).toBeDefined();
      expect(player!.name).toBe(o.name);
      expect(player!.overall).toBe(o.overall);
      expect(player!.potential).toBe(o.potential);
    }
  });

  it("kasus audit: Courtois, Modrić, Pulisic, dan Mbappé terkoreksi", () => {
    const cases: Array<[string, number, number]> = [
      ["la-liga:real-madrid:thibaut-courtois", 90, 90],
      ["serie-a:ac-milan:luka-modric", 84, 84],
      ["serie-a:ac-milan:christian-pulisic", 84, 84],
      ["la-liga:real-madrid:kylian-mbappe", 91, 92],
      ["premier-league:manchester-city:erling-haaland", 91, 92],
      ["la-liga:barcelona:lamine-yamal", 90, 93],
      ["la-liga:real-madrid:jude-bellingham", 90, 92],
      ["premier-league:arsenal:martin-degaard", 87, 88],
      ["bundesliga:bayern-munchen:harry-kane", 89, 89],
    ];
    for (const [id, overall, potential] of cases) {
      const player = byId.get(id);
      expect(player).toBeDefined();
      expect(player!.overall).toBe(overall);
      expect(player!.potential).toBe(potential);
    }
  });

  it("tidak ada pemain dengan overall > 91 di seluruh database", () => {
    for (const p of db.players) {
      expect(p.overall).toBeLessThanOrEqual(MAX_OVERRIDDEN_OVERALL);
    }
    const top = [...db.players].sort((a, b) => b.overall - a.overall).slice(0, 3);
    expect(top.map((p) => p.overall)).toEqual([91, 91, 90]);
  });

  it("override tidak mengubah identitas pemain (nama/posisi/klub/id)", () => {
    for (const o of RATING_OVERRIDES) {
      const player = byId.get(o.id)!;
      expect(player.id).toBe(o.id);
      expect(player.name).toBe(o.name);
      expect(["GK", "DF", "MF", "FW"]).toContain(player.position);
      expect(player.clubId).toBeTruthy();
      expect(player.leagueId).toBeTruthy();
    }
  });
});
