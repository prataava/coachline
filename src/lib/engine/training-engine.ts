// COACHLINE — Training engine (Spek §7, dasar riset R1 §6).
//
// PENTING: semua angka di file ini adalah MEKANIK GAME yang didokumentasikan,
// bukan klaim medis atau fakta resmi. FIFA/UEFA tidak mempublikasikan rumus
// "intensitas × durasi = risiko cedera sekian persen" — model di bawah ini
// adalah desain game (ESTIMASI, mengikuti R1 §6.3) yang harus di-tuning
// saat playtesting dan tidak boleh disajikan ke pemain sebagai data medis.
// Yang diambil dari sumber resmi: struktur sesi progresif 3 fase FIFA
// (skill development → progression → game-realistic scenario), pemetaan
// drill → atribut (R1 §6.1), dan program pencegahan cedera FIFA 11+
// (pemanasan ~20 menit, minimal 2×/minggu — di sini dimodelkan lewat sesi
// Recovery yang menurunkan kelelahan dan risiko cedera).
//
// Fungsi di sini MURNI dan DETERMINISTIK: hasil yang sama untuk input +
// seed yang sama (RNG mulberry32), tanpa akses localStorage / tanggal /
// random global, supaya bisa diuji dan diulang.

import type {
  Player,
  PlayerAttributes,
  PlayerDevelopmentState,
  PositionCode,
  TrainingCategory,
  TrainingSchedule,
  TrainingSession,
  WeekDay,
} from "@/lib/data/types";

// ---------------------------------------------------------------------------
// Konstanta & util
// ---------------------------------------------------------------------------

export const WEEK_DAYS: WeekDay[] = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

/** Catatan hari sesuai contoh jadwal Spek §7. */
export const DAY_NOTES: Record<WeekDay, string> = {
  Senin: "Recovery — pemulihan pasca-pertandingan",
  Selasa: "Pengembangan taktik",
  Rabu: "Latihan teknis",
  Kamis: "Persiapan pertandingan",
  Jumat: "Latihan set-piece",
  Sabtu: "Matchday — tidak ada sesi latihan",
  Minggu: "Recovery & evaluasi",
};

export const CATEGORY_LABELS: Record<TrainingCategory, string> = {
  technical: "Teknis",
  tactical: "Taktis",
  physical: "Fisik",
  specialized: "Spesialisasi",
  recovery: "Recovery",
};

export const INTENSITY_LABELS: Record<1 | 2 | 3, string> = {
  1: "Ringan",
  2: "Sedang",
  3: "Berat",
};

export const INTENSITY_OPTIONS: { value: 1 | 2 | 3; label: string }[] = [
  { value: 1, label: "Ringan" },
  { value: 2, label: "Sedang" },
  { value: 3, label: "Berat" },
];

export const DURATION_OPTIONS = [30, 45, 60, 90, 120];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** RNG deterministik (mulberry32) — seed sama => urutan angka sama. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Katalog drill (Spek §7, pemetaan drill → atribut mengikuti R1 §6.1)
// ---------------------------------------------------------------------------

export type TrainingMoment =
  | "In Possession"
  | "Transition to Defend"
  | "Out of Possession"
  | "Transition to Attack"
  | "Set Pieces"
  | "Semua"
  | "—";

export interface Drill {
  id: string;
  name: string;
  category: TrainingCategory;
  /** Atribut utama yang dilatih (dampak penuh). */
  primaryAttributes: (keyof PlayerAttributes)[];
  /** Atribut sekunder (dampak setengah). */
  secondaryAttributes: (keyof PlayerAttributes)[];
  /** Momen permainan yang dilatih (kerangka empat momen FIFA, R1 §4). */
  moment: TrainingMoment;
  /**
   * Faktor beban fisik relatif (R1 §6.3, ESTIMASI game):
   * recovery 0.2, teknis 0.5, taktis 0.7, fisik 1.0.
   */
  loadFactor: number;
  /** Posisi yang mendapat gain penuh; posisi lain mendapat 0.6×. */
  bestPositions: PositionCode[];
  description: string;
}

export const DRILLS: Drill[] = [
  // --- Technical (Spek §7) ---
  {
    id: "passing",
    name: "Passing",
    category: "technical",
    primaryAttributes: ["shortPassing", "longPassing", "firstTouch"],
    secondaryAttributes: ["vision", "composure", "ballControl"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["MF", "DF"],
    description:
      "Sirkuit umpan dan rondo: akurasi umpan pendek & panjang, sentuhan pertama.",
  },
  {
    id: "ball-control",
    name: "Ball Control",
    category: "technical",
    primaryAttributes: ["ballControl", "firstTouch"],
    secondaryAttributes: ["composure", "agility"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["MF", "FW"],
    description:
      "Menerima bola di bawah tekanan: kontrol bola dan sentuhan pertama.",
  },
  {
    id: "dribbling",
    name: "Dribbling",
    category: "technical",
    primaryAttributes: ["dribbling", "agility", "balance"],
    secondaryAttributes: ["acceleration", "decisions"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["FW", "MF"],
    description: "Dribel melewati cone dan duel 1 lawan 1.",
  },
  {
    id: "finishing",
    name: "Finishing",
    category: "technical",
    primaryAttributes: ["finishing", "composure"],
    secondaryAttributes: ["decisions", "firstTouch", "heading"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["FW"],
    description: "Penyelesaian akhir ke gawang dari berbagai sudut dan umpan.",
  },
  {
    id: "crossing",
    name: "Crossing",
    category: "technical",
    primaryAttributes: ["crossing", "longPassing"],
    secondaryAttributes: ["heading", "positioning"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["DF", "MF", "FW"],
    description: "Kombinasi sayap dan umpan silang ke kotak penalti.",
  },
  {
    id: "first-touch",
    name: "First Touch",
    category: "technical",
    primaryAttributes: ["firstTouch", "ballControl"],
    secondaryAttributes: ["composure", "agility"],
    moment: "In Possession",
    loadFactor: 0.5,
    bestPositions: ["MF", "FW"],
    description: "Sentuhan pertama mengarahkan bola ke ruang yang tepat.",
  },
  {
    id: "heading",
    name: "Heading",
    category: "technical",
    primaryAttributes: ["heading", "jumping"],
    secondaryAttributes: ["strength", "positioning"],
    moment: "Set Pieces",
    loadFactor: 0.5,
    bestPositions: ["DF", "FW"],
    description: "Sundulan dari umpan silang dan bola mati.",
  },
  // --- Tactical (Spek §7) ---
  {
    id: "build-up-play",
    name: "Build-up Play",
    category: "tactical",
    primaryAttributes: ["passing", "vision", "positioning", "decisions"],
    secondaryAttributes: ["composure", "teamwork"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["DF", "MF"],
    description:
      "Membangun serangan dari belakang dan keluar dari tekanan lawan.",
  },
  {
    id: "pressing",
    name: "Pressing",
    category: "tactical",
    primaryAttributes: ["tackling", "workRate", "anticipation"],
    secondaryAttributes: ["stamina", "teamwork", "aggression"],
    moment: "Out of Possession",
    loadFactor: 0.7,
    bestPositions: ["MF", "FW", "DF"],
    description: "Pemicu pressing dan menekan pembawa bola secara kolektif.",
  },
  {
    id: "counter-pressing",
    name: "Counter Pressing",
    category: "tactical",
    primaryAttributes: ["workRate", "tackling", "decisions"],
    secondaryAttributes: ["stamina", "acceleration"],
    moment: "Transition to Defend",
    loadFactor: 0.7,
    bestPositions: ["MF", "FW"],
    description:
      "Rebut kembali bola dalam hitungan detik setelah kehilangan bola.",
  },
  {
    id: "defensive-shape",
    name: "Defensive Shape",
    category: "tactical",
    primaryAttributes: ["marking", "positioning", "concentration"],
    secondaryAttributes: ["tackling", "teamwork"],
    moment: "Out of Possession",
    loadFactor: 0.7,
    bestPositions: ["DF", "MF"],
    description: "Bentuk blok bertahan yang kompak dan bergeser bersama.",
  },
  {
    id: "positional-play",
    name: "Positional Play",
    category: "tactical",
    primaryAttributes: ["positioning", "decisions", "teamwork"],
    secondaryAttributes: ["vision", "passing"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["MF", "DF"],
    description: "Menempati zona dan menciptakan superioritas jumlah di area bola.",
  },
  {
    id: "transition",
    name: "Transition",
    category: "tactical",
    primaryAttributes: ["decisions", "acceleration", "anticipation"],
    secondaryAttributes: ["dribbling", "tackling"],
    moment: "Transition to Attack",
    loadFactor: 0.7,
    bestPositions: ["MF", "FW"],
    description: "Latihan transisi menyerang dan bertahan secara bergantian.",
  },
  {
    id: "attacking-patterns",
    name: "Attacking Patterns",
    category: "tactical",
    primaryAttributes: ["vision", "passing", "positioning"],
    secondaryAttributes: ["finishing", "teamwork"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["MF", "FW"],
    description: "Pola serangan terstruktur: kombinasi dan pergerakan tanpa bola.",
  },
  {
    id: "set-pieces",
    name: "Set Pieces",
    category: "tactical",
    primaryAttributes: ["heading", "setPieces", "positioning", "jumping"],
    secondaryAttributes: ["longPassing", "concentration"],
    moment: "Set Pieces",
    loadFactor: 0.7,
    bestPositions: ["DF", "MF", "FW"],
    description: "Rutinitas tendangan sudut dan tendangan bebas.",
  },
  // --- Physical (Spek §7) ---
  {
    id: "endurance",
    name: "Endurance",
    category: "physical",
    primaryAttributes: ["stamina"],
    secondaryAttributes: ["workRate", "naturalFitness"],
    moment: "Semua",
    loadFactor: 1.0,
    bestPositions: ["MF", "DF", "FW", "GK"],
    description: "Lari interval dan small-sided game intensitas tinggi.",
  },
  {
    id: "speed",
    name: "Speed",
    category: "physical",
    primaryAttributes: ["acceleration", "sprintSpeed", "pace"],
    secondaryAttributes: ["agility"],
    moment: "Transition to Attack",
    loadFactor: 1.0,
    bestPositions: ["FW", "DF", "MF"],
    description: "Latihan sprint dan kecepatan lari maksimal.",
  },
  {
    id: "acceleration",
    name: "Acceleration",
    category: "physical",
    primaryAttributes: ["acceleration", "pace"],
    secondaryAttributes: ["agility", "sprintSpeed"],
    moment: "Transition to Attack",
    loadFactor: 1.0,
    bestPositions: ["FW", "MF", "DF"],
    description: "Akselerasi dari diam dan perubahan kecepatan mendadak.",
  },
  {
    id: "strength",
    name: "Strength",
    category: "physical",
    primaryAttributes: ["strength", "balance"],
    secondaryAttributes: ["jumping", "naturalFitness"],
    moment: "Semua",
    loadFactor: 1.0,
    bestPositions: ["DF", "FW", "MF", "GK"],
    description:
      "Latihan kekuatan inti dan tubuh bagian bawah (termasuk pencegahan cedera ala FIFA 11+).",
  },
  {
    id: "agility",
    name: "Agility",
    category: "physical",
    primaryAttributes: ["agility", "balance"],
    secondaryAttributes: ["acceleration", "dribbling"],
    moment: "Semua",
    loadFactor: 1.0,
    bestPositions: ["MF", "FW", "DF"],
    description: "Perubahan arah, ladder dan cone drill.",
  },
  // --- Recovery (bagian dari Physical di Spek §7; kategori sendiri di tipe) ---
  {
    id: "recovery",
    name: "Recovery",
    category: "recovery",
    primaryAttributes: [],
    secondaryAttributes: ["naturalFitness"],
    moment: "—",
    loadFactor: 0.2,
    bestPositions: ["GK", "DF", "MF", "FW"],
    description:
      "Pemulihan aktif: peregangan, pool session, dan pemanasan pencegahan cedera (FIFA 11+). Tidak menaikkan atribut — memulihkan kelelahan.",
  },
  // --- Specialized (Spek §7) ---
  {
    id: "goalkeeper-training",
    name: "Goalkeeper Training",
    category: "specialized",
    primaryAttributes: [
      "reflexes",
      "handling",
      "diving",
      "distribution",
      "positioning",
    ],
    secondaryAttributes: ["oneOnOne", "aerialAbility", "communication"],
    moment: "Semua",
    loadFactor: 0.5,
    bestPositions: ["GK"],
    description:
      "Menepis tembakan, distribusi bola, duel 1 lawan 1, dan bola udara.",
  },
  {
    id: "defending",
    name: "Defending",
    category: "specialized",
    primaryAttributes: ["tackling", "marking", "positioning"],
    secondaryAttributes: ["strength", "concentration"],
    moment: "Out of Possession",
    loadFactor: 0.7,
    bestPositions: ["DF"],
    description: "Bertahan 1 lawan 1, jockeying, dan merebut bola.",
  },
  {
    id: "midfield-coordination",
    name: "Midfield Coordination",
    category: "specialized",
    primaryAttributes: ["passing", "vision", "teamwork", "decisions"],
    secondaryAttributes: ["ballControl", "positioning"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["MF"],
    description: "Koordinasi lini tengah dalam penguasaan bola (3v3+2).",
  },
  {
    id: "attacking-movement",
    name: "Attacking Movement",
    category: "specialized",
    primaryAttributes: ["positioning", "decisions", "acceleration"],
    secondaryAttributes: ["finishing", "teamwork"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["FW", "MF"],
    description: "Pergerakan tanpa bola: third-man run dan rotasi sayap.",
  },
  {
    id: "finishing-under-pressure",
    name: "Finishing under Pressure",
    category: "specialized",
    primaryAttributes: ["finishing", "composure", "decisions"],
    secondaryAttributes: ["firstTouch", "shooting"],
    moment: "In Possession",
    loadFactor: 0.7,
    bestPositions: ["FW"],
    description: "Penyelesaian akhir di bawah tekanan bek dan waktu terbatas.",
  },
];

export const DRILLS_BY_CATEGORY: Record<TrainingCategory, Drill[]> = {
  technical: DRILLS.filter((d) => d.category === "technical"),
  tactical: DRILLS.filter((d) => d.category === "tactical"),
  physical: DRILLS.filter((d) => d.category === "physical"),
  specialized: DRILLS.filter((d) => d.category === "specialized"),
  recovery: DRILLS.filter((d) => d.category === "recovery"),
};

export function getDrillByName(name: string): Drill | undefined {
  return DRILLS.find((d) => d.name === name);
}

export function getDrillById(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id);
}

// ---------------------------------------------------------------------------
// Penilaian jadwal (dipakai halaman /training untuk ringkasan live)
// ---------------------------------------------------------------------------

export type RiskLevel = "Rendah" | "Sedang" | "Tinggi";

export interface ScheduleAssessment {
  totalLoad: number;
  recoveryMinutes: number;
  trainingMinutes: number;
  heavySessions: number;
  sessionCount: number;
  distinctDrills: number;
  hasRecovery: boolean;
  riskLevel: RiskLevel;
  warnings: string[];
}

/** Beban satu sesi (mekanik game, R1 §6.3): intensitas × durasi × faktor drill. */
export function sessionLoad(session: TrainingSession): number {
  const drill = getDrillByName(session.focus);
  const factor = drill ? drill.loadFactor : 0.5;
  return session.intensity * session.durationMin * factor;
}

export function assessSchedule(schedule: TrainingSchedule): ScheduleAssessment {
  let totalLoad = 0;
  let recoveryMinutes = 0;
  let trainingMinutes = 0;
  let heavySessions = 0;
  let sessionCount = 0;
  const drills = new Set<string>();

  for (const day of WEEK_DAYS) {
    for (const session of schedule[day] ?? []) {
      sessionCount += 1;
      drills.add(session.focus);
      if (session.category === "recovery") {
        recoveryMinutes += session.durationMin;
      } else {
        trainingMinutes += session.durationMin;
      }
      totalLoad += sessionLoad(session);
      if (session.intensity === 3) heavySessions += 1;
    }
  }

  const hasRecovery = recoveryMinutes > 0;
  const warnings: string[] = [];
  if (!hasRecovery) {
    warnings.push(
      "Tidak ada sesi recovery dalam seminggu — kelelahan menumpuk dan risiko cedera naik.",
    );
  }
  if (totalLoad > 900 && recoveryMinutes < 120) {
    warnings.push(
      "Beban mingguan sangat berat dengan recovery minim — turunkan intensitas atau tambah recovery.",
    );
  } else if (totalLoad > 900) {
    warnings.push(
      "Beban mingguan sangat berat — pantau kelelahan pemain dan rotasi skuad.",
    );
  }
  if (heavySessions >= 5) {
    warnings.push(
      `${heavySessions} sesi berat dalam seminggu — risiko cedera meningkat, terutama untuk pemain dengan kelelahan tinggi.`,
    );
  }
  if (sessionCount >= 3 && drills.size <= 2) {
    warnings.push(
      "Latihan monoton (sedikit variasi drill) — moral pemain bisa turun.",
    );
  }
  if (trainingMinutes > 0 && recoveryMinutes === 0 && totalLoad > 400) {
    warnings.push(
      "Jadwal tanpa recovery setelah beban latihan menengah — sisipkan minimal satu hari recovery.",
    );
  }

  let riskLevel: RiskLevel = "Rendah";
  if (totalLoad > 900 || (totalLoad > 600 && !hasRecovery)) {
    riskLevel = "Tinggi";
  } else if (totalLoad > 600 || heavySessions >= 3) {
    riskLevel = "Sedang";
  }

  return {
    totalLoad: Math.round(totalLoad),
    recoveryMinutes,
    trainingMinutes,
    heavySessions,
    sessionCount,
    distinctDrills: drills.size,
    hasRecovery,
    riskLevel,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Jadwal default (Spek §7)
// ---------------------------------------------------------------------------

let defaultSessionCounter = 0;

function defaultSession(
  category: TrainingCategory,
  focus: string,
  intensity: 1 | 2 | 3,
  durationMin: number,
): TrainingSession {
  defaultSessionCounter += 1;
  return {
    id: `default-${defaultSessionCounter}`,
    category,
    focus,
    intensity,
    durationMin,
  };
}

export function defaultSchedule(): TrainingSchedule {
  return {
    Senin: [defaultSession("recovery", "Recovery", 1, 45)],
    Selasa: [defaultSession("tactical", "Build-up Play", 2, 90)],
    Rabu: [defaultSession("technical", "Passing", 2, 90)],
    Kamis: [defaultSession("tactical", "Attacking Patterns", 2, 90)],
    Jumat: [defaultSession("tactical", "Set Pieces", 2, 60)],
    Sabtu: [],
    Minggu: [defaultSession("recovery", "Recovery", 1, 45)],
  };
}

// ---------------------------------------------------------------------------
// Hasil mingguan
// ---------------------------------------------------------------------------

/**
 * State antar-minggu yang diturunkan dari PlayerDevelopmentState yang
 * dipersist di CareerState (types.ts). injuryRisk & jenis cedera tidak
 * dipersist — keduanya dihitung ulang tiap minggu (default 5 / "Sedang").
 */
export interface PlayerTrainingState {
  /** Kelelahan 0–100 (tersimpan di PlayerDevelopmentState.fatigue). */
  fatigue: number;
  /** Risiko cedera 0–100 (mekanik game). */
  injuryRisk: number;
  /** Sisa minggu cedera; 0 = fit. */
  injuredWeeks: number;
  /** Jenis cedera yang sedang dijalani (bila injuredWeeks > 0). */
  injuryType?: "Ringan" | "Sedang" | "Berat";
}

export interface PlayerInjury {
  type: "Ringan" | "Sedang" | "Berat";
  weeks: number;
  description: string;
}

export interface PlayerWeekResult {
  playerId: string;
  playerName: string;
  position: PositionCode;
  detail: string;
  age: number | null;
  /** Kenaikan atribut minggu ini (maks +0.5 per atribut, lihat cap di bawah). */
  attributeGains: Partial<Record<keyof PlayerAttributes, number>>;
  fitness: number;
  fatigue: number;
  injuryRisk: number;
  morale: number;
  sharpness: number;
  injury: PlayerInjury | null;
  injuredWeeksRemaining: number;
  warnings: string[];
}

export interface TrainingWeekReport {
  weekLoad: number;
  recoveryMinutes: number;
  riskLevel: RiskLevel;
  results: PlayerWeekResult[];
  injuries: { playerId: string; playerName: string; injury: PlayerInjury }[];
  summary: string;
}

/** Cap kenaikan satu atribut per minggu (mekanik game). */
export const MAX_ATTRIBUTE_GAIN_PER_WEEK = 0.5;

/** Faktor usia: pemain muda belajar lebih cepat (R1 §6.1, ESTIMASI game). */
export function ageGainFactor(age: number | null): number {
  if (age === null) return 1;
  if (age < 21) return 1.5;
  if (age <= 24) return 1.25;
  if (age <= 29) return 1.0;
  if (age <= 32) return 0.8;
  return 0.6;
}

function intensityFactor(intensity: 1 | 2 | 3): number {
  return intensity === 1 ? 0.7 : intensity === 2 ? 1.0 : 1.3;
}

function getAttr(
  attrs: PlayerAttributes,
  key: keyof PlayerAttributes,
): number {
  const value = attrs[key];
  // Atribut kiper bersifat opsional — pemain tanpa nilai dianggap 50.
  return typeof value === "number" ? value : 50;
}

export function applyTrainingWeek(
  schedule: TrainingSchedule,
  players: Player[],
  seed: number,
  prevStates?: Record<string, PlayerDevelopmentState>,
): TrainingWeekReport {
  const rng = seededRng(seed);
  const assessment = assessSchedule(schedule);
  const isMatchday = (schedule["Sabtu"] ?? []).length === 0;

  const results: PlayerWeekResult[] = [];
  const injuries: TrainingWeekReport["injuries"] = [];

  for (const player of players) {
    // State minggu lalu dibaca dari PlayerDevelopmentState yang dipersist di
    // CareerState. injuryRisk & jenis cedera tidak dipersist — keduanya
    // diturunkan ulang tiap minggu (default 5 / "Sedang" saat pemulihan).
    const prevDev = prevStates?.[player.id];
    const prev: PlayerTrainingState = {
      fatigue: prevDev?.fatigue ?? clamp(100 - player.fitness, 0, 100),
      injuryRisk: 5,
      injuredWeeks: prevDev?.injuryWeeksLeft ?? 0,
    };
    // Basis kebugaran/moral/ketajaman: nilai tersimpan minggu lalu bila ada,
    // supaya hasil menumpuk antar minggu; bila belum ada, pakai data pemain.
    const baseFitness = prevDev?.fitness ?? player.fitness;
    const baseMorale = prevDev?.morale ?? player.morale;
    const baseSharpness = prevDev?.sharpness ?? player.sharpness;
    const warnings: string[] = [];

    // --- Pemain cedera: tidak berlatih, hanya pemulihan. ---
    if (prev.injuredWeeks > 0) {
      const remaining = prev.injuredWeeks - 1;
      const injury: PlayerInjury = {
        type: prev.injuryType ?? "Sedang",
        weeks: remaining,
        description:
          remaining > 0
            ? `Masih dalam pemulihan cedera (${prev.injuryType ?? "Sedang"}) — absen ${remaining} minggu lagi.`
            : "Pulih dari cedera dan siap kembali berlatih minggu depan.",
      };
      const result: PlayerWeekResult = {
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        detail: player.detail,
        age: player.age,
        attributeGains: {},
        fitness: clamp(baseFitness - 1.5, 0, 100),
        fatigue: clamp(prev.fatigue - 25, 0, 100),
        injuryRisk: clamp(prev.injuryRisk - 5, 0, 100),
        morale: clamp(baseMorale - 4, 0, 100),
        sharpness: clamp(baseSharpness - 3, 0, 100),
        injury,
        injuredWeeksRemaining: remaining,
        warnings: [
          remaining > 0
            ? `Cedera — absen ${remaining} minggu lagi.`
            : "Baru pulih dari cedera — beri menit bertahap.",
        ],
      };
      results.push(result);
      if (remaining > 0) {
        injuries.push({
          playerId: player.id,
          playerName: player.name,
          injury,
        });
      }
      continue;
    }

    // --- Kumpulkan beban & menit per kategori minggu ini. ---
    let weeklyLoad = 0;
    let physicalLoad = 0;
    let recoveryMinutes = 0;
    let tacticalMinutes = 0;
    let heavySessions = 0;
    const distinctDrills = new Set<string>();
    const sessions: TrainingSession[] = [];
    for (const day of WEEK_DAYS) {
      for (const session of schedule[day] ?? []) {
        sessions.push(session);
        distinctDrills.add(session.focus);
        const load = sessionLoad(session);
        weeklyLoad += load;
        if (session.category === "recovery") recoveryMinutes += session.durationMin;
        if (session.category === "physical") physicalLoad += load;
        if (session.category === "tactical") tacticalMinutes += session.durationMin;
        if (session.intensity === 3) heavySessions += 1;
      }
    }

    // --- Kenaikan atribut (mekanik game, ESTIMASI). ---
    const gains: Partial<Record<keyof PlayerAttributes, number>> = {};
    const ageFactor = ageGainFactor(player.age);
    for (const session of sessions) {
      const drill = getDrillByName(session.focus);
      if (!drill) continue;
      const positionFactor = drill.bestPositions.includes(player.position)
        ? 1.0
        : 0.6;
      const durationFactor = clamp(session.durationMin / 60, 0.5, 1.5);
      const base =
        0.055 *
        intensityFactor(session.intensity) *
        durationFactor *
        ageFactor *
        positionFactor;
      const applyGain = (
        key: keyof PlayerAttributes,
        multiplier: number,
      ) => {
        const current = getAttr(player.attributes, key);
        // Atribut yang sudah tinggi berkembang lebih lambat.
        const ceilingFactor = clamp((100 - current) / 50, 0.2, 1);
        const gain =
          base * multiplier * ceilingFactor * (0.85 + rng() * 0.3);
        const prevGain = gains[key] ?? 0;
        const capped = Math.min(
          prevGain + gain,
          MAX_ATTRIBUTE_GAIN_PER_WEEK,
          Math.max(0, 99 - current),
        );
        if (capped >= 0.01) gains[key] = round2(capped);
      };
      for (const key of drill.primaryAttributes) applyGain(key, 1);
      for (const key of drill.secondaryAttributes) applyGain(key, 0.5);
    }
    const totalGain = Object.values(gains).reduce((a, b) => a + b, 0);

    // --- Kelelahan (mekanik game, R1 §6.3): beban menaikkan, recovery menurunkan. ---
    let fatigue = clamp(
      prev.fatigue + weeklyLoad * 0.06 - recoveryMinutes * 0.12,
      0,
      100,
    );
    // --- Ketajaman (sharpness): naik lewat taktik + matchday, turun bila
    // hanya recovery / tanpa taktik dan tanpa pertandingan (R1 §6.1/§6.4). ---
    let sharpness = baseSharpness;
    if (tacticalMinutes > 0) {
      sharpness += (tacticalMinutes / 60) * 1.5;
    }
    if (isMatchday) {
      sharpness += 2;
      fatigue = clamp(fatigue + 6, 0, 100); // beban pertandingan Sabtu
    }
    if (tacticalMinutes === 0 && !isMatchday) {
      sharpness -= 3;
    }

    // --- Risiko cedera (mekanik game): naik bila fatigue tinggi + intensitas
    // berat + tanpa recovery; turun dengan recovery (R1 §6.3). ---
    let injuryRisk = clamp(
      5 +
        Math.max(0, fatigue - 50) * 0.7 +
        heavySessions * 2 -
        recoveryMinutes * 0.04,
      0,
      100,
    );
    injuryRisk = round2(injuryRisk);

    // --- Apakah cedera terpicu minggu ini? (deterministik via seed). ---
    let injury: PlayerInjury | null = null;
    let injuredWeeksRemaining = 0;
    const injuryRoll = rng() * 100;
    if (injuryRoll < injuryRisk * 0.3) {
      let weeks = 1 + Math.floor(rng() * 2); // 1–2 minggu
      if (injuryRisk > 60) weeks += 1;
      const type: PlayerInjury["type"] =
        weeks <= 1 ? "Ringan" : weeks === 2 ? "Sedang" : "Berat";
      injury = {
        type,
        weeks,
        description: `Cedera ${type} saat latihan — diperkirakan absen ${weeks} minggu. (Mekanik game, bukan diagnosis medis.)`,
      };
      injuredWeeksRemaining = weeks;
      injuries.push({ playerId: player.id, playerName: player.name, injury });
    }

    // --- Kebugaran: naik perlahan lewat latihan fisik & recovery; turun bila
    // kelelahan kronis atau cedera. ---
    let fitness = clamp(
      baseFitness +
        physicalLoad * 0.004 +
        recoveryMinutes * 0.01 -
        (fatigue > 70 ? (fatigue - 70) * 0.06 : 0) -
        (injury ? 2 : 0),
      0,
      100,
    );
    fitness = round2(fitness);
    fatigue = round2(fatigue);
    sharpness = round2(clamp(sharpness, 0, 100));

    // --- Moral: naik bila variasi latihan bagus + sharpness naik + ada
    // perkembangan; turun bila cedera, kelelahan tinggi, atau monoton. ---
    let morale = baseMorale;
    if (distinctDrills.size >= 4) morale += 3;
    if (sharpness > baseSharpness) morale += 1;
    if (totalGain >= 0.3) morale += 1;
    if (injury) morale -= 8;
    if (fatigue > 80) morale -= 5;
    if (sessions.length >= 3 && distinctDrills.size <= 2) morale -= 3;
    morale = round2(clamp(morale, 0, 100));

    if (fatigue > 75) {
      warnings.push(
        `Kelelahan tinggi (${fatigue}) — istirahatkan atau beri sesi recovery.`,
      );
    }
    if (injuryRisk > 50) {
      warnings.push(
        `Risiko cedera tinggi (${injuryRisk}) — kurangi intensitas minggu depan.`,
      );
    }
    if (injury) {
      warnings.push(injury.description);
    }
    if (totalGain >= 1) {
      warnings.push(
        `Perkembangan bagus minggu ini (+${round2(totalGain)} total atribut).`,
      );
    }

    results.push({
      playerId: player.id,
      playerName: player.name,
      position: player.position,
      detail: player.detail,
      age: player.age,
      attributeGains: gains,
      fitness,
      fatigue,
      injuryRisk,
      morale,
      sharpness,
      injury,
      injuredWeeksRemaining,
      warnings,
    });
  }

  const injuredCount = injuries.length;
  const summary =
    injuries.length > 0
      ? `Minggu latihan selesai: ${results.length} pemain dilatih, ${injuredCount} cedera (${injuries.map((i) => i.playerName).join(", ")}). Beban mingguan ${assessment.totalLoad}, risiko ${assessment.riskLevel.toLowerCase()}.`
      : `Minggu latihan selesai tanpa cedera: ${results.length} pemain dilatih. Beban mingguan ${assessment.totalLoad}, risiko ${assessment.riskLevel.toLowerCase()}.`;

  return {
    weekLoad: assessment.totalLoad,
    recoveryMinutes: assessment.recoveryMinutes,
    riskLevel: assessment.riskLevel,
    results,
    injuries,
    summary,
  };
}
