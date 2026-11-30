// Unit test estimator atribut COACHLINE (Impl-1).
// Semua angka di sini adalah ESTIMASI GAME — test memastikan estimator
// deterministik, berada dalam rentang yang wajar, dan profil per posisi
// berlaku (bukan memastikan nilai "benar" secara faktual).

import { describe, expect, it } from "vitest";
import {
  CORE_ATTRIBUTE_KEYS,
  estimateAttributes,
} from "../../src/lib/data/attributes";

describe("estimateAttributes — determinisme", () => {
  it("memanggil dua kali dengan input sama menghasilkan hasil identik", () => {
    const input = {
      id: "la-liga:real-madrid:kylian-mbappe",
      position: "FW" as const,
      detail: "ST",
      leagueId: "la-liga",
      age: 27,
    };
    expect(estimateAttributes(input)).toEqual(estimateAttributes(input));
  });

  it("pemain berbeda menghasilkan estimasi berbeda", () => {
    const a = estimateAttributes({
      id: "la-liga:real-madrid:kylian-mbappe",
      position: "FW",
      detail: "ST",
      leagueId: "la-liga",
      age: 27,
    });
    const b = estimateAttributes({
      id: "la-liga:barcelona:lamine-yamal",
      position: "FW",
      detail: "RW",
      leagueId: "la-liga",
      age: 19,
    });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});

describe("estimateAttributes — rentang dan profil posisi", () => {
  it("overall 45–90, potential >= overall dan <= 94", () => {
    for (const position of ["GK", "DF", "MF", "FW"] as const) {
      for (const leagueId of ["la-liga", "liga-1-indonesia", "mls", null]) {
        const est = estimateAttributes({
          id: `test:${position}:${leagueId}`,
          position,
          detail: position,
          leagueId,
          age: 26,
        });
        expect(est.overall).toBeGreaterThanOrEqual(45);
        expect(est.overall).toBeLessThanOrEqual(90);
        expect(est.potential).toBeGreaterThanOrEqual(est.overall);
        expect(est.potential).toBeLessThanOrEqual(94);
        expect(est.marketValue).toBeGreaterThan(0);
        expect(est.salary).toBeGreaterThan(0);
        expect(est.salary).toBeLessThan(est.marketValue);
      }
    }
  });

  it("semua atribut inti 30–99 dan terisi untuk semua posisi", () => {
    for (const position of ["GK", "DF", "MF", "FW"] as const) {
      const est = estimateAttributes({
        id: `range:${position}`,
        position,
        detail: position,
        leagueId: "la-liga",
        age: 26,
      });
      for (const key of CORE_ATTRIBUTE_KEYS) {
        expect(est.attributes[key]).toBeGreaterThanOrEqual(30);
        expect(est.attributes[key]).toBeLessThanOrEqual(99);
      }
    }
  });

  it("kiper punya atribut kiper dan reflexes lebih tinggi daripada finishing", () => {
    const gk = estimateAttributes({
      id: "test-gk-1",
      position: "GK",
      detail: "GK",
      leagueId: "la-liga",
      age: 28,
    });
    expect(gk.attributes.reflexes).toBeDefined();
    expect(gk.attributes.handling).toBeDefined();
    expect(gk.attributes.diving).toBeDefined();
    expect(gk.attributes.oneOnOne).toBeDefined();
    expect(gk.attributes.aerialAbility).toBeDefined();
    expect(gk.attributes.distribution).toBeDefined();
    expect(gk.attributes.communication).toBeDefined();
    expect(gk.attributes.reflexes as number).toBeGreaterThan(
      gk.attributes.finishing,
    );
  });

  it("pemain lapangan TIDAK punya atribut kiper", () => {
    const fw = estimateAttributes({
      id: "test-fw-1",
      position: "FW",
      detail: "ST",
      leagueId: "la-liga",
      age: 25,
    });
    expect(fw.attributes.reflexes).toBeUndefined();
    expect(fw.attributes.handling).toBeUndefined();
  });

  it("penyerang: finishing lebih tinggi daripada tackling", () => {
    const fw = estimateAttributes({
      id: "test-fw-2",
      position: "FW",
      detail: "ST",
      leagueId: "la-liga",
      age: 25,
    });
    expect(fw.attributes.finishing).toBeGreaterThan(fw.attributes.tackling);
  });

  it("bek: tackling lebih tinggi daripada finishing", () => {
    const df = estimateAttributes({
      id: "test-df-1",
      position: "DF",
      detail: "CB",
      leagueId: "la-liga",
      age: 27,
    });
    expect(df.attributes.tackling).toBeGreaterThan(df.attributes.finishing);
    expect(df.attributes.marking).toBeGreaterThan(df.attributes.finishing);
  });

  it("gelandang: passing lebih tinggi daripada heading", () => {
    const mf = estimateAttributes({
      id: "test-mf-1",
      position: "MF",
      detail: "CM",
      leagueId: "la-liga",
      age: 26,
    });
    expect(mf.attributes.passing).toBeGreaterThan(mf.attributes.heading);
  });
});

describe("estimateAttributes — umur dan liga", () => {
  it("pemain muda (17 tahun) punya potential jelas di atas overall", () => {
    const est = estimateAttributes({
      id: "test-young-1",
      position: "MF",
      detail: "CAM",
      leagueId: "la-liga",
      age: 17,
    });
    expect(est.potential).toBeGreaterThan(est.overall);
    expect(est.potential - est.overall).toBeGreaterThanOrEqual(8);
  });

  it("pemain senior (34 tahun) tidak punya bonus potential", () => {
    const est = estimateAttributes({
      id: "test-old-1",
      position: "DF",
      detail: "CB",
      leagueId: "la-liga",
      age: 34,
    });
    expect(est.potential).toBe(est.overall);
  });

  it("pemain tua lebih lambat daripada pemain muda yang sama (pace menurun)", () => {
    const base = {
      id: "test-age-pace",
      position: "FW" as const,
      detail: "ST",
      leagueId: "la-liga",
    };
    const young = estimateAttributes({ ...base, age: 24 });
    const old = estimateAttributes({ ...base, age: 38 });
    expect(old.attributes.pace).toBeLessThan(young.attributes.pace);
    expect(old.marketValue).toBeLessThan(young.marketValue);
  });

  it("liga top memberi overall lebih tinggi daripada liga yang lebih lemah", () => {
    const base = {
      id: "test-league-strength",
      position: "MF" as const,
      detail: "CM",
      age: 26,
    };
    const top = estimateAttributes({ ...base, leagueId: "la-liga" });
    const weak = estimateAttributes({
      ...base,
      leagueId: "liga-1-indonesia",
    });
    expect(top.overall).toBeGreaterThan(weak.overall);
  });
});
