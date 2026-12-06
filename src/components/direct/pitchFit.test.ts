// Unit test: fitContain (Rombak Total, Agen M).
//
// Menegaskan: konten lapangan selalu muat PENUH di wadah (dibatasi
// lebar DAN tinggi) — perbaikan bug "lapangan nge-zoom" (D2/D3): di
// landscape 844x390 kanvas 840x544 tidak boleh lebih tinggi dari
// viewport, dan di portrait 390x844 kanvas dibatasi lebar wadah.
import { describe, expect, it } from "vitest";
import { fitContain } from "./pitchFit";

describe("fitContain", () => {
  it("landscape 844x390: kanvas 840x544 dibatasi tinggi wadah", () => {
    const f = fitContain(800, 281, 840, 544);
    expect(f.height).toBeLessThanOrEqual(281);
    expect(f.width).toBeLessThanOrEqual(800);
    // Rasio aspek dipertahankan.
    expect(f.width / f.height).toBeCloseTo(840 / 544, 2);
  });

  it("portrait 390x844: kanvas dibatasi lebar wadah (358px)", () => {
    const f = fitContain(358, 500, 840, 544);
    expect(f.width).toBe(358);
    expect(f.height).toBe(Math.floor(358 * (544 / 840)));
  });

  it("wadah besar: konten tidak diperbesar melebihi rasio", () => {
    const f = fitContain(1200, 800, 1050, 680);
    expect(f.width).toBeLessThanOrEqual(1200);
    expect(f.height).toBeLessThanOrEqual(800);
    expect(f.width / f.height).toBeCloseTo(1050 / 680, 2);
  });

  it("wadah/konten tidak valid -> ukuran 0 (bukan NaN)", () => {
    expect(fitContain(0, 100, 840, 544)).toEqual({
      width: 0,
      height: 0,
      scale: 0,
    });
    expect(fitContain(100, 100, 0, 544).scale).toBe(0);
    expect(fitContain(NaN, 100, 840, 544).scale).toBe(0);
  });
});
