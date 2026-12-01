// COACHLINE — Wave B2-F (FM VIDEO REBUILD).
// Warna klub deterministik (ORIGINAL, bukan warna resmi klub) untuk
// ClubCrest + ilustrasi kartu: dihitung dari hash nama klub, jadi stabil
// antar render dan tidak butuh data warna dari database (registry tidak
// menyimpan warna). 14 pasangan gelap-ramah yang kontras di latar gelap.
const PALETTES: ReadonlyArray<{
  primary: string;
  secondary: string;
}> = [
  { primary: "#c8102e", secondary: "#ffffff" },
  { primary: "#1d4ed8", secondary: "#ffffff" },
  { primary: "#047857", secondary: "#fbbf24" },
  { primary: "#7c3aed", secondary: "#ffffff" },
  { primary: "#b45309", secondary: "#111827" },
  { primary: "#0e7490", secondary: "#ffffff" },
  { primary: "#be123c", secondary: "#fde68a" },
  { primary: "#15803d", secondary: "#ffffff" },
  { primary: "#a16207", secondary: "#111827" },
  { primary: "#334155", secondary: "#f8fafc" },
  { primary: "#9f1239", secondary: "#ffffff" },
  { primary: "#1e40af", secondary: "#fbbf24" },
  { primary: "#166534", secondary: "#fde047" },
  { primary: "#6d28d9", secondary: "#fde68a" },
];

const SHAPES = ["shield", "circle", "diamond", "hexagon"] as const;
const PATTERNS = ["solid", "stripes", "halves", "chevron"] as const;

export type ClubCrestShape = (typeof SHAPES)[number];
export type ClubCrestPattern = (typeof PATTERNS)[number];

/** Hash string sederhana (FNV-1a 32-bit) — deterministik, tanpa dependensi. */
export function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Warna crest original untuk sebuah nama klub (stabil antar render). */
export function clubColours(name: string): {
  primary: string;
  secondary: string;
} {
  return PALETTES[hashName(name || "?") % PALETTES.length];
}

/** Bentuk + pola crest original untuk sebuah nama klub (stabil). */
export function clubCrestStyle(name: string): {
  shape: ClubCrestShape;
  pattern: ClubCrestPattern;
} {
  const h = hashName(name || "?");
  return {
    shape: SHAPES[h % SHAPES.length],
    pattern: PATTERNS[Math.floor(h / SHAPES.length) % PATTERNS.length],
  };
}
