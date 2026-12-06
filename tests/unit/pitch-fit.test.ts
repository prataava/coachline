// Unit test: fitContain — lapangan harus MUAT PENUH di wrapper apa pun
// (Rombak Total, Agen 2). Regresi bug "lapangan nge-zoom" (laporan user
// 23:49 WIB 5 Des 2026): di landscape 844x390, kanvas 1050x680 yang
// hanya dibatasi lebar menjadi 546px tinggi — lebih tinggi dari
// viewport — sehingga atas/bawah lapangan + nama pemain terpotong.
import { describe, expect, it } from "vitest";
import { fitContain } from "@/components/direct/pitchFit";

describe("fitContain — lapangan muat penuh (tanpa zoom/overflow)", () => {
  it("844x390 (HP landscape): kanvas Direct 1050x680 muat penuh — tinggi <= 390", () => {
    const f = fitContain(844, 390, 1050, 680);
    expect(f.width).toBeLessThanOrEqual(844);
    expect(f.height).toBeLessThanOrEqual(390);
    // Rasio aspek dipertahankan (1050/680) — tidak distorsi.
    expect(f.width / f.height).toBeCloseTo(1050 / 680, 2);
    // Dibatasi tinggi, bukan lebar: lebar < 844.
    expect(f.width).toBeLessThan(844);
    expect(f.height).toBe(390);
  });

  it("390x844 (HP portrait): kanvas Direct muat penuh — lebar <= 390", () => {
    const f = fitContain(390, 844, 1050, 680);
    expect(f.width).toBe(390);
    expect(f.height).toBeLessThanOrEqual(844);
    expect(f.width / f.height).toBeCloseTo(1050 / 680, 2);
  });

  it("1280x800 (desktop): kanvas Direct muat penuh", () => {
    const f = fitContain(1280, 800, 1050, 680);
    expect(f.width).toBeLessThanOrEqual(1280);
    expect(f.height).toBeLessThanOrEqual(800);
    expect(f.width / f.height).toBeCloseTo(1050 / 680, 2);
    expect(f.height).toBe(800);
  });

  it("PitchCanvas 840x544 di 844x390 juga dibatasi tinggi", () => {
    const f = fitContain(844, 390, 840, 544);
    expect(f.height).toBe(390);
    expect(f.width).toBeLessThanOrEqual(844);
    expect(f.width / f.height).toBeCloseTo(840 / 544, 2);
  });

  it("wadah lebih besar dari konten: skala > 1 tapi tetap muat", () => {
    const f = fitContain(2100, 1360, 1050, 680);
    expect(f.width).toBe(2100);
    expect(f.height).toBe(1360);
    expect(f.scale).toBeCloseTo(2, 5);
  });

  it("wadah kosong / tidak valid: ukuran 0, bukan NaN", () => {
    expect(fitContain(0, 390, 1050, 680)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(fitContain(844, 0, 1050, 680)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(fitContain(-10, 390, 1050, 680)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(fitContain(NaN, 390, 1050, 680)).toEqual({ width: 0, height: 0, scale: 0 });
  });
});
