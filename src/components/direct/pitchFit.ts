// COACHLINE — Rombak Total (Agen 2: Lapangan + Laga Live 2D).
//
// Fit "muat penuh": hitung ukuran konten (kanvas lapangan) agar SELURUH
// lapangan + semua token + label terlihat di dalam wrapper apa pun —
// dibatasi LEBAR *dan* TINGGI wrapper. Ini perbaikan bug "lapangan
// nge-zoom" (laporan user 23:49 WIB 5 Des 2026): kanvas lama hanya
// `w-full h-auto`, jadi di landscape 844x390 tingginya 546px — lebih
// tinggi dari viewport — dan potongan atas/bawah lapangan (termasuk
// nama pemain pinggir) terpotong. Murni presentasi: tidak mengubah
// posisi/koordinat engine apa pun.
import { useEffect, useRef, useState } from "react";

export interface FitSize {
  width: number;
  height: number;
  /** Faktor skala konten terhadap ukuran aslinya. */
  scale: number;
}

/**
 * Hitung ukuran terbesar konten (contentW x contentH) yang muat PENUH
 * di dalam wadah (containerW x containerH) tanpa mengubah rasio aspek
 * dan tanpa meluber. Murni (unit-testable).
 */
export function fitContain(
  containerW: number,
  containerH: number,
  contentW: number,
  contentH: number,
): FitSize {
  if (
    !Number.isFinite(containerW) ||
    !Number.isFinite(containerH) ||
    !Number.isFinite(contentW) ||
    !Number.isFinite(contentH) ||
    containerW <= 0 ||
    containerH <= 0 ||
    contentW <= 0 ||
    contentH <= 0
  ) {
    return { width: 0, height: 0, scale: 0 };
  }
  const scale = Math.min(containerW / contentW, containerH / contentH);
  return {
    width: Math.floor(contentW * scale),
    height: Math.floor(contentH * scale),
    scale,
  };
}

/**
 * Hook untuk kanvas lapangan: ukur wrapper lewat ResizeObserver, lalu
 * kembalikan ukuran kanvas (px) yang muat penuh di dalamnya.
 *
 * Wrapper HARUS punya tinggi yang dibatasi (mis. `min(72dvh, 680px)`
 * atau `100%` dari area flex) — tanpa batas tinggi, tinggi wrapper
 * mengikuti konten dan fit tidak ada artinya. Sebelum pengukuran
 * pertama, `size` null dan kanvas memakai fallback `width: 100%`.
 */
export function usePitchFit(contentW: number, contentH: number) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<FitSize | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize(fitContain(rect.width, rect.height, contentW, contentH));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [contentW, contentH]);

  return { wrapRef, size };
}
