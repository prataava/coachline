// COACHLINE — Wave B2-E (FM VIDEO REBUILD).
// Suggested XI + kondisi turunan untuk layar Skuad.
//
// Masalah yang diperbaiki (audit visual 1 Des 2026): "Isi Otomatis" lama
// memilih murni dari overall per kode posisi (GK/DF/MF/FW) — akibatnya
// penyerang sayap (Madueke/Saka) terpasang sebagai ST dan striker tengah
// (Gyökeres) duduk di bangku cadangan. Aturan baru di sini:
//   1. Slot diisi berurutan dari yang paling spesifik (GK → ST → CB → DM →
//      AM → gelandang → bek sayap → sayap) — peran sentral yang paling
//      khusus diperebutkan dulu, bukan terakhir.
//   2. Tiap slot dinilai dari atribut KUNCI peran itu (bukan overall buta):
//      ST = penyelesaian + sentuhan + ketenangan + posisioning,
//      sayap = kecepatan + dribel + umpan silang + akselerasi, dst.
//   3. Kecocokan detail posisi (ST/CF/RW/CB/…) memberi bonus; pemain yang
//      detailnya tidak cocok dengan slot (mis. sayap di ST) tidak mendapat
//      bonus itu — tapi TIDAK ada nama pemain yang dikhususkan di sini:
//      aturan ini generik dan berlaku untuk semua klub.
//   4. Cedera (injuryWeeksLeft > 0) = tidak tersedia; kelelahan tinggi
//      mengurangi skor; kondisi (kebugaran/ketajaman/moral) ikut dihitung.
// Semua angka di sini adalah ESTIMASI GAME dari atribut database, bukan
// data resmi. "Forma" tidak ada di database — diturunkan dari kondisi
// (ketajaman + moral) dan SELALU dilabeli sebagai estimasi game.

import type {
  Player,
  PlayerAttributes,
  PlayerDevelopmentState,
  PositionCode,
} from "@/lib/data/types";
import { effectiveCondition } from "@/lib/data/player-query";

export type SlotKind =
  | "GK"
  | "ST"
  | "CB"
  | "CDM"
  | "CAM"
  | "CM"
  | "FB"
  | "WING"
  | "GENERIC";

/** Atribut kunci per peran (estimasi game). */
export const SLOT_KEY_ATTRIBUTES: Record<SlotKind, (keyof PlayerAttributes)[]> = {
  GK: ["reflexes", "handling", "positioning", "communication"],
  ST: ["finishing", "firstTouch", "composure", "positioning"],
  CB: ["tackling", "heading", "strength", "marking"],
  CDM: ["tackling", "positioning", "stamina", "strength"],
  CAM: ["vision", "passing", "decisions", "ballControl"],
  CM: ["passing", "vision", "stamina", "decisions"],
  FB: ["pace", "crossing", "tackling", "stamina"],
  WING: ["pace", "dribbling", "crossing", "acceleration"],
  GENERIC: ["pace", "stamina", "decisions", "workRate"],
};

/** Slot detail (mis. "ST", "LCM", "CDM") → peran + prioritas pengisian. */
export function slotKind(detail: string, position: PositionCode): SlotKind {
  const d = detail.trim().toUpperCase();
  if (position === "GK" || d === "GK") return "GK";
  if (d === "ST" || d === "CF" || d === "ST / CF" || d === "CF / ST") return "ST";
  if (d === "CB" || d === "LCB" || d === "RCB") return "CB";
  if (d === "CDM" || d === "DM" || d === "DM / CM" || d === "CDM / CM") return "CDM";
  if (d === "CAM" || d === "AM" || d === "CAM / CM" || d === "AM / CM") return "CAM";
  if (d === "CM" || d === "LCM" || d === "RCM" || d === "CM / CDM" || d === "CDM / CM") return "CM";
  if (d === "LB" || d === "RB" || d === "LWB" || d === "RWB" || d === "FB") return "FB";
  if (d === "LW" || d === "RW" || d === "LM" || d === "RM" || d === "LW / RW") return "WING";
  if (position === "DF") return "CB";
  if (position === "MF") return "CM";
  if (position === "FW") return "ST";
  return "GENERIC";
}

/** Urutan pengisian: peran paling spesifik dulu. */
const SLOT_PRIORITY: Record<SlotKind, number> = {
  GK: 0,
  ST: 1,
  CB: 2,
  CDM: 3,
  CAM: 4,
  CM: 5,
  FB: 6,
  WING: 7,
  GENERIC: 8,
};

/** Detail pemain yang cocok untuk tiap peran (bonus kecocokan detail). */
const DETAIL_FIT: Record<SlotKind, string[]> = {
  GK: ["GK"],
  ST: ["ST", "CF", "ST / CF", "CF / ST"],
  CB: ["CB", "LCB", "RCB", "CB / LB", "CB / RB"],
  CDM: ["DM", "CDM", "DM / CM", "CDM / CM", "CM / CDM"],
  CAM: ["AM", "CAM", "CAM / CM", "AM / CM", "CM / CAM"],
  CM: ["CM", "LCM", "RCM", "DM / CM", "CM / CDM", "CAM / CM"],
  FB: ["LB", "RB", "LWB", "RWB", "FB", "CB / LB", "CB / RB", "LB / CB", "RB / CB"],
  WING: ["LW", "RW", "LM", "RM", "LW / RW", "RW / LW", "LM / RM"],
  GENERIC: [],
};

function keyAttributeAverage(
  player: Player,
  kind: SlotKind,
): number {
  const keys = SLOT_KEY_ATTRIBUTES[kind];
  let sum = 0;
  let n = 0;
  for (const k of keys) {
    const v = player.attributes[k];
    if (typeof v === "number") {
      sum += v;
      n += 1;
    }
  }
  return n > 0 ? sum / n : player.overall;
}

export interface SlotScore {
  playerId: string;
  score: number;
  keyAvg: number;
  conditionAvg: number;
  detailBonus: number;
  reason: string;
}

/** Skor satu pemain untuk satu slot (0–~110). */
export function scorePlayerForSlot(
  player: Player,
  slotDetail: string,
  slotPosition: PositionCode,
  dev?: PlayerDevelopmentState,
): SlotScore {
  const kind = slotKind(slotDetail, slotPosition);
  const keyAvg = keyAttributeAverage(player, kind);
  const cond = effectiveCondition(player, dev);
  const conditionAvg = (cond.fitness + cond.sharpness + cond.morale) / 3;
  const fatigue = dev?.fatigue ?? Math.max(0, 100 - player.fitness);
  const detailUpper = player.detail.trim().toUpperCase();
  let detailBonus = 0;
  if (DETAIL_FIT[kind].includes(detailUpper)) detailBonus = 6;
  else if (player.position === slotPosition) detailBonus = 0;
  else detailBonus = -30; // lintas lini (mis. bek dipasang jadi striker)
  let score =
    0.55 * keyAvg + 0.3 * player.overall + 0.15 * conditionAvg + detailBonus;
  if (fatigue > 80) score -= 15;
  else if (fatigue > 60) score -= 6;
  const reason = `${slotDetail}: atribut kunci ${Math.round(keyAvg)} · OVR ${player.overall} · kondisi ${Math.round(conditionAvg)}`;
  return { playerId: player.id, score, keyAvg, conditionAvg, detailBonus, reason };
}

export interface SuggestedPick {
  slotIndex: number;
  slotDetail: string;
  player: Player;
  score: SlotScore;
}

export interface SuggestXIResult {
  picks: SuggestedPick[];
  /** Pemain yang tersedia tapi tidak masuk XI (alasan singkat per pemain). */
  leftOut: { player: Player; reason: string }[];
  unavailable: Player[];
}

/**
 * Susun XI saran: slot spesifik dulu, tiap slot mengambil kandidat terbaik
 * yang masih tersedia. Pemain cedera tidak tersedia. Hasil deterministik.
 */
export function suggestXI(
  squad: Player[],
  slots: { detail: string; position: PositionCode }[],
  devById: Record<string, PlayerDevelopmentState | undefined>,
): SuggestXIResult {
  const unavailable = squad.filter(
    (p) => (devById[p.id]?.injuryWeeksLeft ?? 0) > 0,
  );
  const unavailableIds = new Set(unavailable.map((p) => p.id));
  const available = squad.filter((p) => !unavailableIds.has(p.id));
  const used = new Set<string>();
  const order = slots
    .map((s, i) => ({ ...s, index: i }))
    .sort(
      (a, b) =>
        SLOT_PRIORITY[slotKind(a.detail, a.position)] -
          SLOT_PRIORITY[slotKind(b.detail, b.position)] || a.index - b.index,
    );
  const picks: SuggestedPick[] = [];
  for (const slot of order) {
    let best: { player: Player; score: SlotScore } | null = null;
    for (const p of available) {
      if (used.has(p.id)) continue;
      // Kiper hanya dari kiper; slot lain tidak mengambil kiper.
      if (slot.position === "GK" && p.position !== "GK") continue;
      if (slot.position !== "GK" && p.position === "GK") continue;
      const score = scorePlayerForSlot(p, slot.detail, slot.position, devById[p.id]);
      if (!best || score.score > best.score.score) best = { player: p, score };
    }
    if (best) {
      used.add(best.player.id);
      picks.push({
        slotIndex: slot.index,
        slotDetail: slot.detail,
        player: best.player,
        score: best.score,
      });
    }
  }
  picks.sort((a, b) => a.slotIndex - b.slotIndex);
  const leftOut = available
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 8)
    .map((p) => ({
      player: p,
      reason:
        p.position === "GK"
          ? "Kiper cadangan — hanya 1 kiper di XI"
          : "Kalah bersaing untuk slotnya di XI saran ini",
    }));
  return { picks, leftOut, unavailable };
}

/**
 * "Forma" pemain — TIDAK ADA di database, jadi diturunkan dari kondisi
 * (ketajaman + moral) dan selalu dilabeli estimasi game di UI. Bukan
 * rata-rata rating laga nyata.
 */
export function deriveForm(
  player: Player,
  dev?: PlayerDevelopmentState,
): number {
  const cond = effectiveCondition(player, dev);
  return Math.round((cond.sharpness * 0.6 + cond.morale * 0.4));
}

/** Status singkat ala FM (3 huruf): hanya yang datanya benar-benar ada. */
export function playerStatus(
  player: Player,
  dev?: PlayerDevelopmentState,
): { code: string; label: string; tone: "bad" | "warn" } | null {
  if ((dev?.injuryWeeksLeft ?? 0) > 0) {
    return {
      code: "Inj",
      label: `Cedera — absen ${dev?.injuryWeeksLeft} minggu lagi`,
      tone: "bad",
    };
  }
  const fatigue = dev?.fatigue ?? Math.max(0, 100 - player.fitness);
  if (fatigue > 80) {
    return { code: "Llh", label: "Kelelahan tinggi — butuh recovery", tone: "warn" };
  }
  return null;
}

/** Warna badge posisi ala FM (V01): GK hijau, DF teal, MF ungu, FW pink. */
export const POSITION_BADGE_COLORS: Record<PositionCode, { bg: string; fg: string }> = {
  GK: { bg: "#16a34a", fg: "#ffffff" },
  DF: { bg: "#0d9488", fg: "#ffffff" },
  MF: { bg: "#7c3aed", fg: "#ffffff" },
  FW: { bg: "#db2777", fg: "#ffffff" },
};
