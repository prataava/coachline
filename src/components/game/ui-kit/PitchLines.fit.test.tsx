// Unit test: helper fit token lapangan taktik (Rombak Total, Agen TA).
// Regresi bug "lapangan nge-zoom" / nama terpotong (laporan user 23:49 WIB
// 5 Des 2026): token di slot tepi formasi (GK y=5, ST y=86, x=12/88)
// dipetakan 1:1 akan keluar dari kanvas (overflow-hidden) — inset aman
// 10–90% menjamin token + label selalu utuh di 844×390 / 390×844 /
// 1280×800.
import { describe, expect, it } from "vitest";
import {
  PITCH_TOKEN_INSET,
  pitchBaseCoord,
  pitchDisplayCoord,
  pitchLabelAbove,
} from "@/components/game/ui-kit/PitchLines";

describe("pitchDisplayCoord / pitchBaseCoord — token tidak terpotong tepi", () => {
  it("slot tepi formasi (3–97) selalu masuk inset aman 10–90%", () => {
    for (const v of [3, 5, 12, 20, 50, 80, 86, 88, 97]) {
      const d = pitchDisplayCoord(v);
      expect(d).toBeGreaterThanOrEqual(PITCH_TOKEN_INSET);
      expect(d).toBeLessThanOrEqual(100 - PITCH_TOKEN_INSET);
    }
    // GK (y=5) dan ST (y=86) tidak lagi di tepi kanvas.
    expect(pitchDisplayCoord(5)).toBeCloseTo(14, 9);
    expect(pitchDisplayCoord(86)).toBeCloseTo(78.8, 9);
  });

  it("round-trip display -> base -> display pulih (drag tidak bergeser)", () => {
    for (const v of [3, 5, 20, 50, 86, 97]) {
      expect(pitchBaseCoord(pitchDisplayCoord(v))).toBeCloseTo(v, 9);
    }
  });

  it("nilai tidak valid dijaga: NaN -> tengah, di luar 0–100 dijepit", () => {
    expect(pitchDisplayCoord(NaN)).toBe(50);
    expect(pitchDisplayCoord(-20)).toBe(PITCH_TOKEN_INSET);
    expect(pitchDisplayCoord(120)).toBe(100 - PITCH_TOKEN_INSET);
    expect(pitchBaseCoord(NaN)).toBe(50);
  });

  it("label nama di ATAS token hanya untuk paruh bawah lapangan", () => {
    expect(pitchLabelAbove(80)).toBe(true);
    expect(pitchLabelAbove(56)).toBe(true);
    expect(pitchLabelAbove(55)).toBe(false);
    expect(pitchLabelAbove(20)).toBe(false);
  });
});
