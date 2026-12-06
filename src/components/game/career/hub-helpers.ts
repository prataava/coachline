// COACHLINE — ROMBAK TOTAL (Agen 3, Layar Shell).
// Helper MURNI untuk seksi Skuad di CareerHub — tanpa state, tanpa I/O,
// supaya bisa dites unit (hub-helpers.test.ts).
// Semua angka berasal dari data pemain YANG SUDAH ADA (PlayerAttributes
// = estimasi game); tidak ada angka yang dikarang di sini.
import type { Player, PlayerAttributes } from "@/lib/data/types";

/** 6 sumbu polygon atribut (0–100), dirata-rata dari atribut yang ada. */
export interface AttributeAxes {
  teknik: number;
  menyerang: number;
  bertahan: number;
  fisik: number;
  mental: number;
  kecepatan: number;
}

export const AXIS_LABELS: { key: keyof AttributeAxes; label: string }[] = [
  { key: "teknik", label: "Teknik" },
  { key: "menyerang", label: "Menyerang" },
  { key: "bertahan", label: "Bertahan" },
  { key: "fisik", label: "Fisik" },
  { key: "mental", label: "Mental" },
  { key: "kecepatan", label: "Kecepatan" },
];

function avg(...values: (number | undefined)[]): number {
  const xs = values.filter((v): v is number => typeof v === "number");
  if (xs.length === 0) return 0;
  return Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
}

/** Sumbu polygon dari atribut pemain (estimasi game). */
export function attributeAxes(a: PlayerAttributes): AttributeAxes {
  return {
    teknik: avg(a.passing, a.ballControl, a.dribbling),
    menyerang: avg(a.finishing, a.shooting, a.vision),
    bertahan: avg(a.tackling, a.marking, a.positioning),
    fisik: avg(a.stamina, a.strength, a.pace),
    mental: avg(a.decisions, a.concentration, a.leadership),
    kecepatan: avg(a.pace, a.acceleration, a.sprintSpeed),
  };
}

/** Titik polygon SVG untuk 6 sumbu (0–100) di kanvas `size` px. */
export function polygonPoints(
  axes: AttributeAxes,
  size = 180,
): { points: string; labels: { x: number; y: number; label: string }[] } {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 22;
  const keys = AXIS_LABELS.map((l) => l.key);
  const pts = keys.map((key, i) => {
    const angle = (Math.PI * 2 * i) / keys.length - Math.PI / 2;
    const v = Math.max(0, Math.min(100, axes[key])) / 100;
    return {
      x: cx + Math.cos(angle) * r * v,
      y: cy + Math.sin(angle) * r * v,
    };
  });
  const labels = keys.map((key, i) => {
    const angle = (Math.PI * 2 * i) / keys.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * (r + 14),
      y: cy + Math.sin(angle) * (r + 14) + 3,
      label: AXIS_LABELS[i].label,
    };
  });
  return {
    points: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
    labels,
  };
}

/** Best XI 4-3-3 dari skuad: GK terbaik + 4 DF + 3 MF + 3 FW (per OVR).
 *  Bila satu lini kekurangan pemain, diisi pemain terbaik yang tersisa
 *  (tetap 11 bila skuad cukup). Urutan hasil = urutan slot 4-3-3
 *  (GK, DF, DF, DF, DF, MF, MF, MF, FW, FW, FW). */
export function bestXI(squad: Player[]): Player[] {
  const byOvr = [...squad].sort((a, b) => b.overall - a.overall);
  const picked: Player[] = [];
  const used = new Set<string>();
  const take = (pos: string, n: number) => {
    for (const p of byOvr) {
      if (picked.length >= 11) return;
      if (used.has(p.id) || p.position !== pos) continue;
      // Slot DF/MF/FW diisi berurutan; jumlah per lini dijaga pemanggil.
      picked.push(p);
      used.add(p.id);
      if (picked.filter((q) => q.position === pos).length >= n) return;
    }
  };
  take("GK", 1);
  take("DF", 4);
  take("MF", 3);
  take("FW", 3);
  // Isi kekurangan dari pemain terbaik yang tersisa (lini mana pun).
  for (const p of byOvr) {
    if (picked.length >= 11) break;
    if (used.has(p.id)) continue;
    picked.push(p);
    used.add(p.id);
  }
  return picked.slice(0, 11);
}

/** Kelompok kedalaman per lini, masing-masing urut OVR menurun. */
export function depthGroups(squad: Player[]): Record<"GK" | "DF" | "MF" | "FW", Player[]> {
  const groups: Record<"GK" | "DF" | "MF" | "FW", Player[]> = {
    GK: [],
    DF: [],
    MF: [],
    FW: [],
  };
  for (const p of squad) {
    if (p.position in groups) groups[p.position as keyof typeof groups].push(p);
  }
  for (const k of Object.keys(groups) as (keyof typeof groups)[]) {
    groups[k].sort((a, b) => b.overall - a.overall);
  }
  return groups;
}

/** Lini pemain dari kode posisi (untuk pil filter Skuad). */
export function positionLine(p: Player): "GK" | "DF" | "MF" | "FW" {
  return p.position;
}
