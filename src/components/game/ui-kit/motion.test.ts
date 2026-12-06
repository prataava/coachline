// Unit test: kontrak motion.css (ROMBAK TOTAL, Agen A).
// motion.css adalah kontrak bersama 12 agen — test ini menjaga nama
// kelas, keyframes, durasi, dan aturan reduced-motion tetap ada bila
// file diedit ronde berikutnya. Bukan test visual.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/motion.css"), "utf8");

describe("motion.css — kontrak kelas", () => {
  it.each([
    ".cl-anim-enter",
    ".cl-anim-enter-scale",
    ".cl-stagger",
    ".cl-press",
    ".cl-overlay-backdrop",
    ".cl-overlay-panel",
    ".cl-slide-forward",
    ".cl-slide-back",
    ".cl-score-bump",
    ".cl-drawer",
    ".cl-toast",
    ".cl-toast-stack",
    ".cl-skeleton",
  ])("menyediakan kelas %s", (cls) => {
    expect(css).toContain(cls);
  });

  it("menyediakan keyframes untuk semua animasi kontrak", () => {
    for (const name of [
      "@keyframes cl-fade-up",
      "@keyframes cl-fade-scale",
      "@keyframes cl-fade-in",
      "@keyframes cl-panel-out",
      "@keyframes cl-slide-forward-in",
      "@keyframes cl-slide-back-in",
      "@keyframes cl-score-bump",
      "@keyframes cl-toast-in",
      "@keyframes cl-toast-out",
      "@keyframes cl-slide-in-right",
      "@keyframes cl-skeleton-pulse",
    ]) {
      expect(css).toContain(name);
    }
  });

  it("memakai easing kontrak cubic-bezier(0.22,1,0.36,1)", () => {
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
  });

  it("stagger: jeda 40ms per anak sampai anak ke-6", () => {
    for (const delay of ["40ms", "80ms", "120ms", "160ms", "200ms"]) {
      expect(css).toContain(`animation-delay: ${delay}`);
    }
    expect(css).toContain(".cl-stagger > *:nth-child(n + 7)");
  });

  it("overlay: max-width min(560px, 92vw) + max-height 90dvh + scroll internal", () => {
    expect(css).toContain("min(560px, 92vw)");
    expect(css).toContain("max-height: 90dvh");
    expect(css).toContain("overflow-y: auto");
  });

  it("skeleton memakai opacity pulse — BUKAN shimmer background-position", () => {
    expect(css).toContain("cl-skeleton-pulse");
    // Periksa kode, bukan komentar: hapus /* … */ dulu.
    const codeOnly = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(codeOnly).not.toContain("background-position");
  });

  it("prefers-reduced-motion mematikan semua animasi", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none !important");
  });

  it("drawer menyediakan varian kiri dan bawah", () => {
    expect(css).toContain(".cl-drawer--left");
    expect(css).toContain(".cl-drawer--bottom");
  });
});
