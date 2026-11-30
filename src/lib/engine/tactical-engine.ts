// COACHLINE — Tactical Engine (Impl-4).
//
// Katalog formasi bawaan, katalog role, validasi formasi, kecocokan
// role–pemain, instruksi tim per filosofi, dan pembuatan/penggandaan taktik.
// Filosofi & empat momen permainan mengikuti R1 (FIFA Training Centre /
// UEFA): tiap filosofi adalah paket bobot berbeda untuk keempat momen,
// bukan sekadar label.
//
// Koordinat slot: x 0–100 (kiri→kanan), y 0–100 (belakang→depan, gawang
// sendiri di y=0). Lihat FormationSlot di src/lib/data/types.ts.

import type {
  Formation,
  FormationSlot,
  PhilosophyId,
  Player,
  PlayerAttributes,
  PositionCode,
  RoleId,
  Tactic,
  TeamInstructions,
} from "../data/types";

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

export interface RoleDefinition {
  id: RoleId;
  name: string;
  /** Fungsi role dalam Bahasa Indonesia. */
  description: string;
  /** Atribut kunci (estimasi game) yang menentukan kecocokan. */
  keyAttributes: (keyof PlayerAttributes)[];
  /** Posisi umum yang cocok. */
  suitablePositions: PositionCode[];
  /** Detail posisi yang paling cocok, mis. "CB", "CDM", "ST". */
  suitableDetails: string[];
}

export const ROLES: RoleDefinition[] = [
  {
    id: "sweeper-keeper",
    name: "Sweeper Keeper",
    description:
      "Kiper modern yang aktif di luar kotak penalti: menyapu bola di belakang garis pertahanan, ikut membangun serangan dari belakang, dan menjadi solusi saat tim ditekan lawan.",
    keyAttributes: ["reflexes", "handling", "distribution", "positioning", "oneOnOne", "pace", "decisions"],
    suitablePositions: ["GK"],
    suitableDetails: ["GK"],
  },
  {
    id: "ball-playing-defender",
    name: "Ball Playing Defender",
    description:
      "Bek tengah yang nyaman membawa dan mengoper bola ke depan, memecah pressing lawan dengan umpan progresif, sekaligus tetap kuat dalam duel bertahan.",
    keyAttributes: ["passing", "ballControl", "vision", "tackling", "positioning", "composure"],
    suitablePositions: ["DF"],
    suitableDetails: ["CB", "LCB", "RCB"],
  },
  {
    id: "central-defender",
    name: "Central Defender",
    description:
      "Bek tengah klasik: memenangkan duel udara dan tekel, menjaga posisi di jantung pertahanan, dan menghalau bola berbahaya dari area penalti.",
    keyAttributes: ["tackling", "marking", "heading", "strength", "positioning", "concentration"],
    suitablePositions: ["DF"],
    suitableDetails: ["CB", "LCB", "RCB"],
  },
  {
    id: "wide-centre-back",
    name: "Wide Centre Back",
    description:
      "Bek tengah sisi dalam formasi tiga bek: menutup ruang lebar, berani membawa bola ke depan, dan menekan winger lawan di area sayap.",
    keyAttributes: ["tackling", "pace", "positioning", "strength", "ballControl", "marking"],
    suitablePositions: ["DF"],
    suitableDetails: ["LCB", "RCB", "CB"],
  },
  {
    id: "full-back",
    name: "Full Back",
    description:
      "Bek sayap yang menjaga area lebar pertahanan, mendukung serangan dengan overlap, dan mengirim umpan silang dari sisi lapangan.",
    keyAttributes: ["pace", "stamina", "tackling", "crossing", "positioning", "workRate"],
    suitablePositions: ["DF"],
    suitableDetails: ["LB", "RB"],
  },
  {
    id: "wing-back",
    name: "Wing Back",
    description:
      "Bek sayap dalam formasi lima bek yang menguasai seluruh sisi lapangan: naik membantu serangan dan turun menutup pertahanan, menuntut stamina luar biasa.",
    keyAttributes: ["stamina", "pace", "crossing", "workRate", "tackling", "acceleration"],
    suitablePositions: ["DF", "MF"],
    suitableDetails: ["LWB", "RWB", "LB", "RB", "LM", "RM"],
  },
  {
    id: "inverted-full-back",
    name: "Inverted Full Back",
    description:
      "Bek sayap yang saat menyerang masuk ke tengah lapangan, menambah pemain di lini tengah dan membantu sirkulasi bola, bukan melebar ke garis tepi.",
    keyAttributes: ["passing", "positioning", "ballControl", "vision", "tackling", "decisions"],
    suitablePositions: ["DF"],
    suitableDetails: ["LB", "RB"],
  },
  {
    id: "defensive-midfielder",
    name: "Defensive Midfielder",
    description:
      "Jangkar di depan pertahanan: memutus serangan lawan, melindungi bek tengah, dan mendistribusikan bola sederhana ke pemain yang lebih kreatif.",
    keyAttributes: ["tackling", "marking", "positioning", "strength", "passing", "anticipation"],
    suitablePositions: ["MF", "DF"],
    suitableDetails: ["CDM", "CM"],
  },
  {
    id: "deep-lying-playmaker",
    name: "Deep Lying Playmaker",
    description:
      "Playmaker dari dalam: mengatur tempo dari depan pertahanan dengan umpan panjang dan pendek yang akurat, serta visi untuk membuka ruang.",
    keyAttributes: ["passing", "longPassing", "vision", "firstTouch", "composure", "decisions"],
    suitablePositions: ["MF"],
    suitableDetails: ["CDM", "CM", "LCM", "RCM"],
  },
  {
    id: "box-to-box-midfielder",
    name: "Box to Box Midfielder",
    description:
      "Gelandang pekerja keras yang hadir di kedua kotak penalti: membantu bertahan, membawa bola ke depan, dan tiba di area lawan untuk menyelesaikan peluang.",
    keyAttributes: ["stamina", "workRate", "passing", "tackling", "finishing", "positioning"],
    suitablePositions: ["MF"],
    suitableDetails: ["CM", "LCM", "RCM"],
  },
  {
    id: "mezzala",
    name: "Mezzala",
    description:
      "Gelandang setengah-sayap: bergerak ke half-space, menyerang dari sisi dalam, dan menciptakan keunggulan jumlah di area antara bek sayap dan bek tengah lawan.",
    keyAttributes: ["dribbling", "passing", "vision", "acceleration", "positioning", "finishing"],
    suitablePositions: ["MF"],
    suitableDetails: ["CM", "LCM", "RCM", "CAM"],
  },
  {
    id: "advanced-playmaker",
    name: "Advanced Playmaker",
    description:
      "Kreator serangan di belakang striker: menerima bola di ruang sempit, memberikan umpan kunci, dan mengatur serangan di sepertiga akhir.",
    keyAttributes: ["vision", "passing", "ballControl", "dribbling", "decisions", "firstTouch"],
    suitablePositions: ["MF", "FW"],
    suitableDetails: ["CAM", "LAM", "RAM", "CM"],
  },
  {
    id: "shadow-striker",
    name: "Shadow Striker",
    description:
      "Penyerang bayangan di belakang striker utama: bergerak tanpa bola ke ruang kosong, tiba terlambat di kotak penalti, dan mencetak gol dari lini kedua.",
    keyAttributes: ["finishing", "positioning", "acceleration", "dribbling", "decisions", "composure"],
    suitablePositions: ["MF", "FW"],
    suitableDetails: ["CAM", "LAM", "RAM", "ST", "CF"],
  },
  {
    id: "winger",
    name: "Winger",
    description:
      "Pemain sayap klasik: melebar ke garis tepi, mengalahkan bek lawan satu lawan satu, dan mengirim umpan silang ke kotak penalti.",
    keyAttributes: ["pace", "dribbling", "crossing", "acceleration", "agility", "stamina"],
    suitablePositions: ["MF", "FW"],
    suitableDetails: ["LM", "RM", "LW", "RW"],
  },
  {
    id: "inside-forward",
    name: "Inside Forward",
    description:
      "Penyerang sayap yang memotong ke dalam dari sisi lapangan menuju gawang, menembak dengan kaki kuatnya, dan menjadi ancaman gol kedua setelah striker.",
    keyAttributes: ["finishing", "dribbling", "pace", "shooting", "acceleration", "positioning"],
    suitablePositions: ["FW", "MF"],
    suitableDetails: ["LW", "RW", "LM", "RM"],
  },
  {
    id: "inverted-winger",
    name: "Inverted Winger",
    description:
      "Winger yang bermain di sisi berlawanan kaki dominannya: memotong ke dalam untuk menembak atau mengoper, sambil membuka ruang bagi bek sayap yang overlap.",
    keyAttributes: ["dribbling", "finishing", "pace", "vision", "shooting", "agility"],
    suitablePositions: ["FW", "MF"],
    suitableDetails: ["LW", "RW", "LM", "RM"],
  },
  {
    id: "pressing-forward",
    name: "Pressing Forward",
    description:
      "Striker pertama dalam bertahan: menekan bek dan kiper lawan tanpa henti, memaksa kesalahan, dan membuka serangan balik dari daerah lawan.",
    keyAttributes: ["workRate", "stamina", "aggression", "acceleration", "tackling", "anticipation"],
    suitablePositions: ["FW"],
    suitableDetails: ["ST", "CF"],
  },
  {
    id: "advanced-forward",
    name: "Advanced Forward",
    description:
      "Striker utama yang hidup di garis pertahanan lawan: bergerak di belakang bek, menyelesaikan peluang dengan klinis, dan menjadi ujung tombak serangan.",
    keyAttributes: ["finishing", "shooting", "pace", "positioning", "acceleration", "composure"],
    suitablePositions: ["FW"],
    suitableDetails: ["ST", "CF"],
  },
  {
    id: "target-forward",
    name: "Target Forward",
    description:
      "Striker target man: menjadi titik tumpu umpan panjang, memenangkan duel udara, menahan bola untuk rekan, dan mengancam dari bola mati.",
    keyAttributes: ["heading", "strength", "jumping", "firstTouch", "positioning", "balance"],
    suitablePositions: ["FW"],
    suitableDetails: ["ST", "CF"],
  },
  {
    id: "false-nine",
    name: "False Nine",
    description:
      "Striker palsu yang turun ke lini tengah untuk menarik bek lawan keluar, menciptakan ruang bagi winger yang menusuk, dan mengatur serangan dari dalam.",
    keyAttributes: ["passing", "vision", "dribbling", "decisions", "ballControl", "positioning"],
    suitablePositions: ["FW", "MF"],
    suitableDetails: ["ST", "CF", "CAM"],
  },
];

export function getRole(id: RoleId): RoleDefinition | undefined {
  return ROLES.find((r) => r.id === id);
}

/** Role bawaan untuk tiap detail posisi slot. */
export const DEFAULT_ROLE_BY_DETAIL: Record<string, RoleId> = {
  GK: "sweeper-keeper",
  CB: "central-defender",
  LCB: "wide-centre-back",
  RCB: "wide-centre-back",
  LB: "full-back",
  RB: "full-back",
  LWB: "wing-back",
  RWB: "wing-back",
  CDM: "defensive-midfielder",
  CM: "box-to-box-midfielder",
  LCM: "box-to-box-midfielder",
  RCM: "box-to-box-midfielder",
  LM: "winger",
  RM: "winger",
  CAM: "advanced-playmaker",
  LAM: "shadow-striker",
  RAM: "shadow-striker",
  LW: "inside-forward",
  RW: "inside-forward",
  ST: "advanced-forward",
  CF: "advanced-forward",
};

export function defaultRoleForSlot(slot: FormationSlot): RoleId {
  return DEFAULT_ROLE_BY_DETAIL[slot.detail] ?? "central-defender";
}

// ---------------------------------------------------------------------------
// Formasi bawaan (12)
// ---------------------------------------------------------------------------

type SlotSpec = [x: number, y: number, position: PositionCode, detail: string];

function buildSlots(specs: SlotSpec[]): FormationSlot[] {
  return specs.map(([x, y, position, detail]) => ({ x, y, position, detail }));
}

const GK: SlotSpec = [50, 5, "GK", "GK"];
const BACK4: SlotSpec[] = [
  [18, 22, "DF", "LB"],
  [38, 20, "DF", "CB"],
  [62, 20, "DF", "CB"],
  [82, 22, "DF", "RB"],
];
const BACK3: SlotSpec[] = [
  [28, 20, "DF", "LCB"],
  [50, 18, "DF", "CB"],
  [72, 20, "DF", "RCB"],
];
const BACK5: SlotSpec[] = [
  [12, 30, "DF", "LWB"],
  [32, 20, "DF", "LCB"],
  [50, 18, "DF", "CB"],
  [68, 20, "DF", "RCB"],
  [88, 30, "DF", "RWB"],
];

export const FORMATIONS: Formation[] = [
  {
    id: "4-3-3",
    name: "4-3-3",
    slots: buildSlots([
      GK,
      ...BACK4,
      [32, 48, "MF", "LCM"],
      [50, 42, "MF", "CDM"],
      [68, 48, "MF", "RCM"],
      [20, 82, "FW", "LW"],
      [50, 86, "FW", "ST"],
      [80, 82, "FW", "RW"],
    ]),
  },
  {
    id: "4-2-3-1",
    name: "4-2-3-1",
    slots: buildSlots([
      GK,
      ...BACK4,
      [38, 40, "MF", "CDM"],
      [62, 40, "MF", "CDM"],
      [20, 58, "MF", "LM"],
      [50, 62, "MF", "CAM"],
      [80, 58, "MF", "RM"],
      [50, 86, "FW", "ST"],
    ]),
  },
  {
    id: "4-4-2",
    name: "4-4-2",
    slots: buildSlots([
      GK,
      ...BACK4,
      [18, 55, "MF", "LM"],
      [38, 50, "MF", "LCM"],
      [62, 50, "MF", "RCM"],
      [82, 55, "MF", "RM"],
      [38, 85, "FW", "ST"],
      [62, 85, "FW", "ST"],
    ]),
  },
  {
    id: "4-1-4-1",
    name: "4-1-4-1",
    slots: buildSlots([
      GK,
      ...BACK4,
      [50, 38, "MF", "CDM"],
      [18, 60, "MF", "LM"],
      [38, 55, "MF", "LCM"],
      [62, 55, "MF", "RCM"],
      [82, 60, "MF", "RM"],
      [50, 86, "FW", "ST"],
    ]),
  },
  {
    id: "3-5-2",
    name: "3-5-2",
    slots: buildSlots([
      GK,
      ...BACK3,
      [15, 45, "MF", "LM"],
      [38, 48, "MF", "LCM"],
      [50, 42, "MF", "CDM"],
      [62, 48, "MF", "RCM"],
      [85, 45, "MF", "RM"],
      [38, 85, "FW", "ST"],
      [62, 85, "FW", "ST"],
    ]),
  },
  {
    id: "3-4-3",
    name: "3-4-3",
    slots: buildSlots([
      GK,
      ...BACK3,
      [18, 50, "MF", "LM"],
      [40, 48, "MF", "CM"],
      [60, 48, "MF", "CM"],
      [82, 50, "MF", "RM"],
      [20, 82, "FW", "LW"],
      [50, 86, "FW", "ST"],
      [80, 82, "FW", "RW"],
    ]),
  },
  {
    id: "3-4-2-1",
    name: "3-4-2-1",
    slots: buildSlots([
      GK,
      ...BACK3,
      [18, 50, "MF", "LM"],
      [40, 48, "MF", "CM"],
      [60, 48, "MF", "CM"],
      [82, 50, "MF", "RM"],
      [38, 72, "MF", "LAM"],
      [62, 72, "MF", "RAM"],
      [50, 88, "FW", "ST"],
    ]),
  },
  {
    id: "5-3-2",
    name: "5-3-2",
    slots: buildSlots([
      GK,
      ...BACK5,
      [32, 50, "MF", "LCM"],
      [50, 48, "MF", "CM"],
      [68, 50, "MF", "RCM"],
      [38, 85, "FW", "ST"],
      [62, 85, "FW", "ST"],
    ]),
  },
  {
    id: "5-4-1",
    name: "5-4-1",
    slots: buildSlots([
      GK,
      ...BACK5,
      [18, 55, "MF", "LM"],
      [38, 50, "MF", "CM"],
      [62, 50, "MF", "CM"],
      [82, 55, "MF", "RM"],
      [50, 86, "FW", "ST"],
    ]),
  },
  {
    id: "4-3-1-2",
    name: "4-3-1-2",
    slots: buildSlots([
      GK,
      ...BACK4,
      [32, 48, "MF", "LCM"],
      [50, 42, "MF", "CDM"],
      [68, 48, "MF", "RCM"],
      [50, 65, "MF", "CAM"],
      [38, 86, "FW", "ST"],
      [62, 86, "FW", "ST"],
    ]),
  },
  {
    id: "4-2-2-2",
    name: "4-2-2-2",
    slots: buildSlots([
      GK,
      ...BACK4,
      [38, 40, "MF", "CDM"],
      [62, 40, "MF", "CDM"],
      [20, 62, "MF", "LM"],
      [80, 62, "MF", "RM"],
      [38, 86, "FW", "ST"],
      [62, 86, "FW", "ST"],
    ]),
  },
  {
    id: "4-1-2-1-2",
    name: "4-1-2-1-2 (Diamond)",
    slots: buildSlots([
      GK,
      ...BACK4,
      [50, 38, "MF", "CDM"],
      [25, 55, "MF", "LM"],
      [75, 55, "MF", "RM"],
      [50, 68, "MF", "CAM"],
      [38, 86, "FW", "ST"],
      [62, 86, "FW", "ST"],
    ]),
  },
];

export function getFormation(id: string): Formation | undefined {
  return FORMATIONS.find((f) => f.id === id);
}

// ---------------------------------------------------------------------------
// Validasi formasi
// ---------------------------------------------------------------------------

export interface FormationValidation {
  valid: boolean;
  reasons: string[];
}

/** Jarak minimum antar slot (dalam satuan koordinat 0–100). */
export const MIN_SLOT_DISTANCE = 4;

export function validateFormation(slots: FormationSlot[]): FormationValidation {
  const reasons: string[] = [];

  if (slots.length !== 11) {
    reasons.push(`Formasi harus berisi 11 pemain, saat ini ${slots.length}.`);
  }

  const gkCount = slots.filter((s) => s.position === "GK").length;
  if (gkCount !== 1) {
    reasons.push(
      gkCount === 0
        ? "Formasi harus memiliki tepat 1 kiper (GK)."
        : `Formasi harus memiliki tepat 1 kiper (GK), saat ini ${gkCount}.`,
    );
  }

  for (const [i, slot] of slots.entries()) {
    if (slot.x < 0 || slot.x > 100 || slot.y < 0 || slot.y > 100) {
      reasons.push(
        `Slot ${i + 1} (${slot.detail}) berada di luar lapangan (x=${slot.x}, y=${slot.y}).`,
      );
    }
  }

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const dx = slots[i].x - slots[j].x;
      const dy = slots[i].y - slots[j].y;
      if (Math.hypot(dx, dy) < MIN_SLOT_DISTANCE) {
        reasons.push(
          `Slot ${i + 1} (${slots[i].detail}) dan slot ${j + 1} (${slots[j].detail}) bertumpuk pada posisi yang sama.`,
        );
      }
    }
  }

  return { valid: reasons.length === 0, reasons };
}

// ---------------------------------------------------------------------------
// Kecocokan role–pemain
// ---------------------------------------------------------------------------

/**
 * Skor kecocokan pemain dengan sebuah role, 0–100.
 * Dihitung dari rata-rata atribut kunci role (estimasi game; atribut kiper
 * yang tidak ada dianggap 50) ditambah bonus/penalti kecocokan posisi.
 */
export function roleSuitability(
  player: Player,
  role: RoleId | RoleDefinition,
): number {
  const def = typeof role === "string" ? getRole(role) : role;
  if (!def) return 0;
  const attrs = player.attributes;
  const values = def.keyAttributes.map((key) => {
    const v = attrs[key];
    return typeof v === "number" ? v : 50;
  });
  const base = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

  let positionBonus = 0;
  if (def.suitableDetails.includes(player.detail)) {
    positionBonus = 8;
  } else if (def.suitablePositions.includes(player.position)) {
    positionBonus = 2;
  } else {
    // Pemain dimainkan jauh dari posisinya (mis. striker jadi bek).
    positionBonus = -25;
  }
  // Kiper tidak bisa memainkan role non-kiper dan sebaliknya.
  if (player.position === "GK" && !def.suitablePositions.includes("GK")) {
    positionBonus = -30;
  }

  return Math.max(0, Math.min(100, Math.round(base + positionBonus)));
}

export function suitabilityLabel(score: number): string {
  if (score >= 80) return "Sangat Cocok";
  if (score >= 65) return "Cocok";
  if (score >= 50) return "Cukup";
  return "Kurang Cocok";
}

// ---------------------------------------------------------------------------
// Filosofi → instruksi tim
// ---------------------------------------------------------------------------

export const PHILOSOPHY_LABELS: Record<PhilosophyId, string> = {
  possession: "Possession Football",
  "tiki-taka": "Tiki-Taka",
  gegenpressing: "Gegenpressing",
  "high-press": "High Press",
  "counter-attack": "Counter Attack",
  direct: "Direct Football",
  "positional-play": "Positional Play",
  "low-block": "Low Block",
  "mid-block": "Mid Block",
  "vertical-tiki-taka": "Vertical Tiki-Taka",
  custom: "Filosofi Kustom",
};

export function defaultInstructions(philosophy: PhilosophyId): TeamInstructions {
  switch (philosophy) {
    case "possession":
      return {
        inPossession: { width: "Lebar", tempo: "Sedang", passingDirectness: "Pendek", buildUp: "Dari Belakang", workBallIntoBox: true, earlyCrosses: false },
        inTransition: { counterPress: true, counterAttack: false, regroup: false, gkDistribution: "Pendek" },
        outOfPossession: { defensiveLine: "Tinggi", lineOfEngagement: "Tinggi", pressingIntensity: "Tinggi", offsideTrap: true, tackling: "Normal" },
      };
    case "tiki-taka":
      return {
        inPossession: { width: "Sedang", tempo: "Cepat", passingDirectness: "Pendek", buildUp: "Dari Belakang", workBallIntoBox: true, earlyCrosses: false },
        inTransition: { counterPress: true, counterAttack: false, regroup: false, gkDistribution: "Pendek" },
        outOfPossession: { defensiveLine: "Tinggi", lineOfEngagement: "Tinggi", pressingIntensity: "Ekstrem", offsideTrap: true, tackling: "Normal" },
      };
    case "gegenpressing":
      return {
        inPossession: { width: "Lebar", tempo: "Sangat Cepat", passingDirectness: "Campuran", buildUp: "Campuran", workBallIntoBox: false, earlyCrosses: false },
        inTransition: { counterPress: true, counterAttack: true, regroup: false, gkDistribution: "Campuran" },
        outOfPossession: { defensiveLine: "Sangat Tinggi", lineOfEngagement: "Tinggi", pressingIntensity: "Ekstrem", offsideTrap: true, tackling: "Agresif" },
      };
    case "high-press":
      return {
        inPossession: { width: "Lebar", tempo: "Cepat", passingDirectness: "Campuran", buildUp: "Campuran", workBallIntoBox: false, earlyCrosses: true },
        inTransition: { counterPress: true, counterAttack: true, regroup: false, gkDistribution: "Campuran" },
        outOfPossession: { defensiveLine: "Sangat Tinggi", lineOfEngagement: "Tinggi", pressingIntensity: "Ekstrem", offsideTrap: true, tackling: "Agresif" },
      };
    case "counter-attack":
      return {
        inPossession: { width: "Sedang", tempo: "Sangat Cepat", passingDirectness: "Langsung", buildUp: "Panjang", workBallIntoBox: false, earlyCrosses: true },
        inTransition: { counterPress: false, counterAttack: true, regroup: true, gkDistribution: "Panjang" },
        outOfPossession: { defensiveLine: "Sedang", lineOfEngagement: "Sedang", pressingIntensity: "Sedang", offsideTrap: false, tackling: "Normal" },
      };
    case "direct":
      return {
        inPossession: { width: "Lebar", tempo: "Cepat", passingDirectness: "Langsung", buildUp: "Panjang", workBallIntoBox: false, earlyCrosses: true },
        inTransition: { counterPress: false, counterAttack: true, regroup: true, gkDistribution: "Panjang" },
        outOfPossession: { defensiveLine: "Rendah", lineOfEngagement: "Sedang", pressingIntensity: "Sedang", offsideTrap: false, tackling: "Agresif" },
      };
    case "positional-play":
      return {
        inPossession: { width: "Lebar", tempo: "Sedang", passingDirectness: "Pendek", buildUp: "Dari Belakang", workBallIntoBox: true, earlyCrosses: false },
        inTransition: { counterPress: true, counterAttack: false, regroup: false, gkDistribution: "Pendek" },
        outOfPossession: { defensiveLine: "Tinggi", lineOfEngagement: "Sedang", pressingIntensity: "Tinggi", offsideTrap: true, tackling: "Hati-hati" },
      };
    case "low-block":
      return {
        inPossession: { width: "Sempit", tempo: "Lambat", passingDirectness: "Langsung", buildUp: "Panjang", workBallIntoBox: false, earlyCrosses: false },
        inTransition: { counterPress: false, counterAttack: true, regroup: true, gkDistribution: "Panjang" },
        outOfPossession: { defensiveLine: "Rendah", lineOfEngagement: "Rendah", pressingIntensity: "Rendah", offsideTrap: false, tackling: "Hati-hati" },
      };
    case "mid-block":
      return {
        inPossession: { width: "Sedang", tempo: "Sedang", passingDirectness: "Campuran", buildUp: "Campuran", workBallIntoBox: false, earlyCrosses: false },
        inTransition: { counterPress: false, counterAttack: true, regroup: true, gkDistribution: "Campuran" },
        outOfPossession: { defensiveLine: "Sedang", lineOfEngagement: "Sedang", pressingIntensity: "Sedang", offsideTrap: false, tackling: "Normal" },
      };
    case "vertical-tiki-taka":
      return {
        inPossession: { width: "Sedang", tempo: "Sangat Cepat", passingDirectness: "Pendek", buildUp: "Dari Belakang", workBallIntoBox: true, earlyCrosses: false },
        inTransition: { counterPress: true, counterAttack: true, regroup: false, gkDistribution: "Pendek" },
        outOfPossession: { defensiveLine: "Tinggi", lineOfEngagement: "Tinggi", pressingIntensity: "Tinggi", offsideTrap: true, tackling: "Normal" },
      };
    case "custom":
    default:
      return {
        inPossession: { width: "Sedang", tempo: "Sedang", passingDirectness: "Campuran", buildUp: "Campuran", workBallIntoBox: false, earlyCrosses: false },
        inTransition: { counterPress: false, counterAttack: false, regroup: true, gkDistribution: "Campuran" },
        outOfPossession: { defensiveLine: "Sedang", lineOfEngagement: "Sedang", pressingIntensity: "Sedang", offsideTrap: false, tackling: "Normal" },
      };
  }
}

// ---------------------------------------------------------------------------
// Dua bentuk: saat menguasai bola vs saat kehilangan bola
// ---------------------------------------------------------------------------

export type PhaseView = "inPossession" | "outOfPossession";

/**
 * Bentuk tim pada satu fase. Saat menguasai bola tim naik dan melebar;
 * saat kehilangan bola tim turun dan merapat (dual formation, pola FM26).
 * Kiper tidak bergeser.
 */
export function shapeForPhase(
  slots: FormationSlot[],
  phase: PhaseView,
): FormationSlot[] {
  return slots.map((slot) => {
    if (slot.position === "GK") return { ...slot };
    if (phase === "inPossession") {
      return {
        ...slot,
        x: clamp(50 + (slot.x - 50) * 1.08, 3, 97),
        y: clamp(slot.y + 6, 3, 97),
      };
    }
    return {
      ...slot,
      x: clamp(50 + (slot.x - 50) * 0.92, 3, 97),
      y: clamp(slot.y - 6, 3, 97),
    };
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ---------------------------------------------------------------------------
// Taktik: buat & gandakan
// ---------------------------------------------------------------------------

/** Instruksi individu yang tersedia (Spek §6). */
export const INDIVIDUAL_INSTRUCTIONS: string[] = [
  "Stay wider",
  "Cut inside",
  "Get forward",
  "Hold position",
  "Roam from position",
  "Press more",
  "Tackle harder",
  "Take fewer risks",
  "Shoot more often",
];

export function newTacticId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `tactic-${crypto.randomUUID()}`;
  }
  return `tactic-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

export function createTactic(
  name: string,
  formationId: string,
  philosophy: PhilosophyId = "custom",
): Tactic {
  const formation = getFormation(formationId) ?? FORMATIONS[0];
  const roles: Record<number, RoleId> = {};
  formation.slots.forEach((slot, i) => {
    roles[i] = defaultRoleForSlot(slot);
  });
  return {
    id: newTacticId(),
    name: name.trim() || formation.name,
    formationId: formation.id,
    roles,
    individualInstructions: {},
    teamInstructions: defaultInstructions(philosophy),
  };
}

export function duplicateTactic(tactic: Tactic): Tactic {
  return {
    ...tactic,
    id: newTacticId(),
    name: `${tactic.name} (Salinan)`,
    roles: { ...tactic.roles },
    individualInstructions: Object.fromEntries(
      Object.entries(tactic.individualInstructions).map(([k, v]) => [k, [...v]]),
    ),
    teamInstructions: {
      inPossession: { ...tactic.teamInstructions.inPossession },
      inTransition: { ...tactic.teamInstructions.inTransition },
      outOfPossession: { ...tactic.teamInstructions.outOfPossession },
    },
    customSlots: tactic.customSlots
      ? tactic.customSlots.map((s) => ({ ...s }))
      : undefined,
  };
}

/** Slot efektif sebuah taktik: customSlots bila ada, jika tidak formasi bawaan. */
export function tacticSlots(tactic: Tactic): FormationSlot[] {
  if (tactic.customSlots && tactic.customSlots.length > 0) {
    return tactic.customSlots;
  }
  return getFormation(tactic.formationId)?.slots ?? FORMATIONS[0].slots;
}
