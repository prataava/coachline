// B3 (R3): normalisasi angka kepercayaan/moral di parseGameCareerData.
// Save lama/rusak sebagian (hilang, null, NaN, di luar 0-100) tidak boleh
// lolos mentah ke UI. Bukan perbaikan akar 5/100 — itu butuh data
// localStorage user; ini hardening agar nilai rusak tidak pernah tampil.
import { describe, expect, it } from "vitest";
import {
  normalizeConfidence,
  parseGameCareerData,
} from "../../src/lib/game/career-store";

describe("normalizeConfidence", () => {
  it("nilai bukan angka finite -> fallback", () => {
    expect(normalizeConfidence(undefined, 65)).toBe(65);
    expect(normalizeConfidence(null, 65)).toBe(65);
    expect(normalizeConfidence(NaN, 65)).toBe(65);
    expect(normalizeConfidence("80", 65)).toBe(65);
    expect(normalizeConfidence(Infinity, 65)).toBe(65);
    expect(normalizeConfidence(-Infinity, 65)).toBe(65);
  });

  it("angka di luar rentang dijepit ke 0-100, bukan dibuang", () => {
    expect(normalizeConfidence(150, 65)).toBe(100);
    expect(normalizeConfidence(-20, 65)).toBe(0);
    expect(normalizeConfidence(1000, 60)).toBe(100);
  });

  it("angka valid dipertahankan", () => {
    expect(normalizeConfidence(42, 65)).toBe(42);
    expect(normalizeConfidence(0, 65)).toBe(0);
    expect(normalizeConfidence(100, 65)).toBe(100);
    expect(normalizeConfidence(5, 65)).toBe(5);
  });
});

function rawCareer(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    manager: { name: "Pelatih Uji" },
    season: "2026/27",
    currentDate: "2026-08-15",
    results: [],
    ...overrides,
  });
}

describe("parseGameCareerData — normalisasi moral/kepercayaan", () => {
  it("nilai hilang -> default (squad 65, board 65, supporter 60)", () => {
    const parsed = parseGameCareerData(rawCareer(), 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.game.squadMorale).toBe(65);
    expect(parsed.game.boardConfidence).toBe(65);
    expect(parsed.game.supporterConfidence).toBe(60);
  });

  it("nilai rusak (null/NaN/string) -> default", () => {
    const parsed = parseGameCareerData(
      rawCareer({
        squadMorale: null,
        boardConfidence: "tinggi",
        supporterConfidence: NaN,
      }),
      1,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.game.squadMorale).toBe(65);
    expect(parsed.game.boardConfidence).toBe(65);
    expect(parsed.game.supporterConfidence).toBe(60);
  });

  it("nilai di luar rentang dijepit, nilai valid dipertahankan", () => {
    const parsed = parseGameCareerData(
      rawCareer({
        squadMorale: 150,
        boardConfidence: -30,
        supporterConfidence: 42,
      }),
      1,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.game.squadMorale).toBe(100);
    expect(parsed.game.boardConfidence).toBe(0);
    expect(parsed.game.supporterConfidence).toBe(42);
  });
});
