// COACHLINE — Wave B2-E (FM VIDEO REBUILD).
// Palet crest ORIGINAL deterministik dari nama klub — klub di database
// tidak menyimpan warna, jadi warna crest diturunkan dari hash nama.
// BUKAN warna resmi klub; crest-nya sendiri desain original COACHLINE
// (ClubCrest), bukan tiruan crest nyata.
import type { CrestPattern, CrestShape } from "./ClubCrest";

const PALETTES: { primary: string; secondary: string }[] = [
  { primary: "#b91c1c", secondary: "#ffffff" },
  { primary: "#1d4ed8", secondary: "#ffffff" },
  { primary: "#15803d", secondary: "#ffffff" },
  { primary: "#7c3aed", secondary: "#ffffff" },
  { primary: "#b45309", secondary: "#ffffff" },
  { primary: "#0f766e", secondary: "#ffffff" },
  { primary: "#be185d", secondary: "#ffffff" },
  { primary: "#334155", secondary: "#f8fafc" },
  { primary: "#a16207", secondary: "#fefce8" },
  { primary: "#0369a1", secondary: "#ffffff" },
  { primary: "#9f1239", secondary: "#ffffff" },
  { primary: "#166534", secondary: "#dcfce7" },
];

const SHAPES: CrestShape[] = ["shield", "circle", "diamond", "hexagon"];
const PATTERNS: CrestPattern[] = ["solid", "stripes", "halves", "chevron"];

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function clubPalette(name: string): {
  primary: string;
  secondary: string;
  shape: CrestShape;
  pattern: CrestPattern;
} {
  const h = hashName(name);
  const pal = PALETTES[h % PALETTES.length];
  return {
    primary: pal.primary,
    secondary: pal.secondary,
    shape: SHAPES[Math.floor(h / PALETTES.length) % SHAPES.length],
    pattern: PATTERNS[Math.floor(h / (PALETTES.length * SHAPES.length)) % PATTERNS.length],
  };
}
