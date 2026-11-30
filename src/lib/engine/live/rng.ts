// COACHLINE — Live match engine: deterministic seeded RNG.
//
// Satu-satunya sumber keacakan di engine live. mulberry32: cepat,
// deterministik antar proses, dan cukup baik untuk simulasi pertandingan.
// Seed sama + input sama = hasil sama (wajib untuk multiplayer
// server-authoritative). JANGAN pakai Math.random() di engine live.

/** RNG deterministik berbasis seed (mulberry32). */
export interface Rng {
  /** Float [0, 1). */
  next(): number;
  /** Float [min, max). */
  range(min: number, max: number): number;
  /** Integer [min, max] inklusif. */
  int(min: number, max: number): number;
  /** true dengan probabilitas p. */
  chance(p: number): boolean;
  /** Pilih satu elemen dari array. */
  pick<T>(arr: readonly T[]): T;
  /** Distribusi normal terpotong (Box–Muller), mean 0, sd 1. */
  gaussian(): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  // Campur seed 0 / seed kecil agar tidak menghasilkan urutan degenerat.
  a = (a ^ 0x9e3779b9) >>> 0;
  function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  let spare: number | null = null;
  return {
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    int(min: number, max: number): number {
      return min + Math.floor(next() * (max - min + 1));
    },
    chance(p: number): boolean {
      return next() < p;
    },
    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(next() * arr.length)];
    },
    gaussian(): number {
      if (spare !== null) {
        const v = spare;
        spare = null;
        return v;
      }
      let u = 0;
      let v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      const mag = Math.sqrt(-2 * Math.log(u));
      spare = mag * Math.sin(2 * Math.PI * v);
      return mag * Math.cos(2 * Math.PI * v);
    },
  };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Normalisasi atribut 1–99 ke 0–1. */
export function attr01(value: number | undefined, fallback = 50): number {
  const v = value === undefined ? fallback : value;
  return clamp((v - 1) / 98, 0, 1);
}

/** Jarak Euclidean 2D. */
export function dist2d(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  return Math.hypot(ax - bx, ay - by);
}
