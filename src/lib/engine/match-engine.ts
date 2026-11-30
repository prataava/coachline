/**
 * COACHLINE — Match Engine v1 (Tahap 1, tanpa UI matchday).
 *
 * Satu fungsi murni deterministik: `simulateMatch(setup, seed) -> MatchResult`.
 * Desain mengikuti `~/workspace/coachline-research/R3-match-engine.md`
 * (tick 1 menit, rantai kontes Bradley–Terry, jangkar xG, satu event log
 * sebagai satu-satunya sumber kebenaran).
 *
 * SEMUA ANGKA DI FILE INI ADALAH MEKANIK GAME, bukan data/fakta dunia nyata.
 * Atribut pemain 1–99 adalah estimasi game (lihat `src/lib/data/types.ts`);
 * rating, xG, dan probabilitas di sini adalah model simulasi internal.
 *
 * ATURAN DETERMINISME (keras):
 * - Tidak ada `Math.random`, `Date.now`, `crypto`, fetch, DB, atau DOM
 *   di dalam file ini. Satu-satunya sumber acak adalah PRNG turunan dari
 *   seed (`rngFor` / `streamRng`), yang kuncinya hanya (seed, menit,
 *   stream, index). Intervensi (pergantian / ubah taktik) hanya memengaruhi
 *   tick >= menit intervensi; masa lalu tidak pernah berubah.
 * - `simulateMatch` adalah fungsi murni: tidak memutasi `setup`, tidak
 *   membaca state global. Input + seed yang sama -> hasil byte-identik.
 *
 * ADAPTASI TERHADAP R3 (terdokumentasi, bukan penyimpangan diam-diam):
 * 1. Atribut input berskala 1–99 (kontrak `types.ts`), sedangkan R3 menulis
 *    rumus dalam skala 1–20. Engine mengonversi internal (`to20`) dan
 *    memakai rumus R3 pada skala 20.
 * 2. Rumus R3 §4.5 `finishingFactor = 0.75 + 0.05*attr` memberi 1,35 pada
 *    attr rata-rata 12, padahal teks yang sama menyebut attr 12 -> 1,00.
 *    Rumus yang dipakai: `0.40 + 0.05*attr` (12 -> 1,00; 18 -> 1,30;
 *    6 -> 0,70). Begitu pula `gkFactor = 1.60 - 0.05*attr`
 *    (12 -> 1,00; 18 -> 0,70; 6 -> 1,30).
 * 3. Slope finishing/kiper dikalibrasi ke 0.03 (bukan 0.05): dengan tiga
 *    kontes multiplikatif, slope 0.05 membuat tim overall 85 vs 65 menang
 *    ~90%+, melanggar target T-03 (68–82%). Lihat `MATCH_TUNING`.
 * 4. xG yang dicatat per tembakan adalah probabilitas gol final (xG dasar
 *    x finishing x tekanan x kiper x cuaca x kandang). Inilah yang membuat
 *    invariant T-02 (rata-rata gol ~= rata-rata xG) berlaku secara
 *    konstruksi; `detail.xGBase` menyimpan xG dasar mentahnya.
 * 5. Eksponen kontes (`contestExponent`) dikalibrasi empiris (lihat
 *    `MATCH_TUNING.calibrationNotes`); nilai awal R3 1,6 membuat
 *    keunggulan agregat bertumpuk di tiga kontes berurutan dan melanggar
 *    T-03. R3 §4.2 sendiri menyatakan kalibrasi menentukan `n` final.
 *
 * Yang BELUM ada di v1 (Tahap 3): UI matchday 3D, kontrol live interaktif,
 * AI manajer lawan yang bereaksi, VAR, rutinitas set-piece custom.
 */

import type {
  FormationSlot,
  PhilosophyId,
  PlayerAttributes,
  TeamInstructions,
} from "../data/types";

export const ENGINE_VERSION = "1.0.0";

/* ------------------------------------------------------------------ */
/* Tuning — satu-satunya tempat angka kalibrasi. Mengubah angka di     */
/* sini mengubah semua pertandingan berikutnya; setiap perubahan wajib  */
/* dijaga tes kalibrasi (tests/unit/match-engine.test.ts).              */
/* ------------------------------------------------------------------ */

export const MATCH_TUNING = {
  engineVersion: ENGINE_VERSION,
  /** Eksponen kontes umum (possession / pressing / advance). */
  contestExponent: 0.6,
  /** Eksponen kontes menciptakan peluang. */
  createExponent: 0.6,
  /** Base rate kontes menciptakan peluang untuk tim seimbang. */
  createOdds: 0.52,
  /** Base rate lolos dari pressing untuk tim seimbang. */
  pressOdds: 1.15,
  /** Pengali peluang (create) & gol untuk tim kandang / tandang. */
  homeCreateMult: 1.08,
  homeGoalMult: 1.07,
  awayCreateMult: 0.95,
  awayGoalMult: 0.94,
  /** Bonus kontrol penguasaan bola tim kandang (kontes possession). */
  homeControlMult: 1.02,
  /** Rata-rata possession sequence per menit per tempo. */
  tempoSequencesPerMinute: {
    Lambat: 1.6,
    Sedang: 2.0,
    Cepat: 2.6,
    "Sangat Cepat": 3.2,
  } as Record<string, number>,
  /** Slope faktor finishing / kiper per poin atribut (skala 1–20). */
  finishingSlope: 0.03,
  goalkeeperSlope: 0.03,
  /** Skala matriks filosofi: penyimpangan dari 1,00 dikali faktor ini. */
  philosophyMatrixScale: 0.5,
  /** Peluang corner dari peluang gagal tercipta / dari penyelamatan. */
  cornerFromFailedCreate: 0.12,
  cornerFromSave: 0.25,
  /** Peluang corner menghasilkan tembakan (kontes udara). */
  cornerShotRate: 0.45,
  /** Peluang rebound (tap-in) setelah SAVE / BLOCKED. */
  reboundRate: 0.04,
  /** Peluang foul per kontes bertahan yang gagal. */
  foulRate: 0.15,
  /** Peluang kartu kuning per foul (wasit normal). */
  yellowPerFoul: 0.18,
  /** Peluang kartu merah langsung per foul. */
  directRedPerFoul: 0.008,
  /** Peluang offside per sequence yang mencapai sepertiga akhir. */
  offsideBaseRate: 0.02,
  /** Probabilitas dasar cedera memaksa keluar, per pemain per laga. */
  injuryBaseRate: 0.008,
  /** Drain energi per menit pada stamina rata-rata (skala 1–99). */
  energyDrainBase: 0.3,
  /** Pemulihan energi saat half-time. */
  halfTimeRecovery: 8,
  /** Efek team-talk half-time pada moraleFactor, menit 46–60. */
  halfTimeTalkBoost: 0.02,
  /** Bonus kapten di lapangan pada semua agregat tim. */
  captainBoost: 1.015,
  /** Batas pergantian default (Laws of the Game). */
  defaultMaxSubs: 5,
  calibrationNotes:
    "Dikalibrasi 30 Nov 2026 terhadap target R3 §8.1 (gol 2,4–2,8/laga, " +
    "tembakan 10–14/tim, xG 1,1–1,6/tim, kandang menang ~45%, " +
    "85 vs 65 menang 68–82%). Lihat tests/unit/match-engine.test.ts.",
} as const;

/* ------------------------------------------------------------------ */
/* Tipe publik                                                          */
/* ------------------------------------------------------------------ */

export type WeatherCondition =
  | "clear"
  | "light-rain"
  | "heavy-rain"
  | "windy"
  | "hot"
  | "cold";

export type PitchCondition = "good" | "poor";
export type Lane = "left" | "center" | "right";
export type LineCode = "GK" | "DF" | "MF" | "FW";

export type MatchPhase =
  | "FIRST_HALF"
  | "SECOND_HALF"
  | "EXTRA_TIME_1"
  | "EXTRA_TIME_2"
  | "PENALTIES";

export type ChanceType =
  | "PENALTY"
  | "TAP_IN"
  | "ONE_ON_ONE"
  | "BIG_CHANCE_CENTRAL"
  | "HEADER_CENTRAL"
  | "SHOT_INSIDE_BOX"
  | "CUTBACK_SHOT"
  | "COUNTER_SHOT"
  | "LONG_SHOT"
  | "HEADER_FAR"
  | "SHOT_TIGHT_ANGLE"
  | "FREE_KICK_DIRECT"
  | "SET_PIECE_SHOT";

export type MatchEventType =
  | "KICK_OFF"
  | "POSSESSION"
  | "GOAL"
  | "SAVE"
  | "BLOCKED"
  | "OFF_TARGET"
  | "WOODWORK"
  | "CORNER"
  | "FREE_KICK"
  | "PENALTY"
  | "FOUL"
  | "CARD_YELLOW"
  | "CARD_RED"
  | "OFFSIDE"
  | "INJURY"
  | "SUBSTITUTION"
  | "TACTIC_CHANGE"
  | "HALF_TIME"
  | "FULL_TIME"
  | "EXTRA_TIME_START"
  | "PENALTY_SHOOTOUT_START"
  | "PENALTY_GOAL"
  | "PENALTY_SAVED"
  | "PENALTY_MISSED";

/** Satu pemain dalam setup pertandingan (snapshot nilai, bukan referensi). */
export interface MatchPlayerInput {
  id: string;
  name: string;
  /** Overall estimasi game, 1–99. */
  overall: number;
  position: LineCode;
  /** Detail posisi, mis. "CB", "LW", "ST". Dipakai untuk jalur & familiarity. */
  detail?: string;
  /** Role yang dimainkan, mis. "Advanced Forward". */
  role: string;
  /** Atribut estimasi game 1–99; yang tidak diisi default 60. */
  attributes: Partial<PlayerAttributes>;
  /** Kondisi saat kick-off, 0–100. Default 90. */
  fitness?: number;
  /** Moral, 0–100 (50 = netral). Default 50. */
  morale?: number;
  /** Ketajaman bertanding, 0–100. Default 70. */
  sharpness?: number;
  /** Chemistry dengan tim, 0–100. Default 70. */
  chemistry?: number;
}

export interface TeamSetup {
  id: string;
  name: string;
  /** Starting XI — tepat 11 pemain (1 GK + 10). */
  xi: MatchPlayerInput[];
  bench?: MatchPlayerInput[];
  philosophy: PhilosophyId;
  /** ID formasi bawaan ("4-4-2", "3-5-2", ...). Default "4-4-2". */
  formationId?: string;
  /** Slot custom (menggantikan formasi bawaan bila diisi, 11 slot). */
  customSlots?: FormationSlot[];
  instructions?: PartialTeamInstructions;
  /** Familiaritas formasi, 0–100. Default 80. */
  formationFamiliarity?: number;
  /** ID kapten (harus ada di XI untuk memberi bonus). */
  captainId?: string;
}

export type PartialTeamInstructions = {
  inPossession?: Partial<TeamInstructions["inPossession"]>;
  inTransition?: Partial<TeamInstructions["inTransition"]>;
  outOfPossession?: Partial<TeamInstructions["outOfPossession"]>;
};

export interface PlannedSubstitution {
  teamId: string;
  /** Menit pergantian dieksekusi (1–120). */
  minute: number;
  outPlayerId: string;
  inPlayerId: string;
  reason?: string;
}

export interface PlannedTacticChange {
  teamId: string;
  minute: number;
  philosophy?: PhilosophyId;
  instructions?: PartialTeamInstructions;
}

export interface MatchSetup {
  home: TeamSetup;
  away: TeamSetup;
  weather?: WeatherCondition;
  pitch?: PitchCondition;
  /** true = venue netral, tanpa keunggulan kandang. Default false. */
  neutralVenue?: boolean;
  refereeStrictness?: "strict" | "normal" | "lenient";
  rules?: {
    extraTime?: boolean;
    penalties?: boolean;
    /** Default 5. */
    maxSubs?: number;
  };
  substitutions?: PlannedSubstitution[];
  tacticChanges?: PlannedTacticChange[];
}

export interface MatchEvent {
  id: number;
  minute: number;
  stoppage?: number;
  phase: MatchPhase;
  type: MatchEventType;
  teamId: string;
  playerId?: string;
  assistPlayerId?: string;
  keeperId?: string;
  /** xG final tembakan ini (= probabilitas golnya). Hanya untuk event tembakan. */
  xG?: number;
  chanceType?: ChanceType;
  /** Zona 0–100; x = arah menyerang (100 = garis gawang lawan). */
  zone?: { x: number; y: number };
  zoneFrom?: { x: number; y: number };
  detail?: Record<string, number | string>;
  momentumAfter: number;
  scoreAfter: [number, number];
}

export interface TeamMatchStats {
  goals: number;
  shots: number;
  shotsOnTarget: number;
  /** Jumlah xG semua tembakan tim (xG final per tembakan). */
  xG: number;
  possessionPct: number;
  passes: number;
  passesCompleted: number;
  passingAccuracy: number;
  corners: number;
  fouls: number;
  offsides: number;
  yellowCards: number;
  redCards: number;
  subsUsed: number;
}

export interface MatchStats {
  home: TeamMatchStats;
  away: TeamMatchStats;
}

export interface PenaltyShootoutResult {
  home: number;
  away: number;
  winner: "home" | "away";
  kicks: { teamId: string; playerId: string; scored: boolean }[];
}

export interface MatchResult {
  events: MatchEvent[];
  stats: MatchStats;
  /** Rating pasca-laga 1–10 per ID pemain yang bermain. */
  playerRatings: Record<string, number>;
  score: [number, number];
  winner: "home" | "away" | "draw";
  penaltyShootout?: PenaltyShootoutResult;
  seed: number;
  engineVersion: string;
  /** Menit pertandingan yang dimainkan (90 + stoppage [+ 30 bila ET]). */
  durationMinutes: number;
}

/* ------------------------------------------------------------------ */
/* Formasi bawaan — slot (x = kiri→kanan, y = belakang→depan, 0–100).   */
/* ------------------------------------------------------------------ */

export const FORMATIONS: Record<string, FormationSlot[]> = {
  "4-4-2": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 15, y: 25, position: "DF", detail: "LB" },
    { x: 38, y: 22, position: "DF", detail: "CB" },
    { x: 62, y: 22, position: "DF", detail: "CB" },
    { x: 85, y: 25, position: "DF", detail: "RB" },
    { x: 15, y: 55, position: "MF", detail: "LM" },
    { x: 38, y: 52, position: "MF", detail: "CM" },
    { x: 62, y: 52, position: "MF", detail: "CM" },
    { x: 85, y: 55, position: "MF", detail: "RM" },
    { x: 38, y: 85, position: "FW", detail: "ST" },
    { x: 62, y: 85, position: "FW", detail: "ST" },
  ],
  "3-5-2": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 25, y: 22, position: "DF", detail: "CB" },
    { x: 50, y: 20, position: "DF", detail: "CB" },
    { x: 75, y: 22, position: "DF", detail: "CB" },
    { x: 12, y: 45, position: "MF", detail: "LWB" },
    { x: 35, y: 55, position: "MF", detail: "CM" },
    { x: 50, y: 45, position: "MF", detail: "CDM" },
    { x: 65, y: 55, position: "MF", detail: "CM" },
    { x: 88, y: 45, position: "MF", detail: "RWB" },
    { x: 38, y: 85, position: "FW", detail: "ST" },
    { x: 62, y: 85, position: "FW", detail: "ST" },
  ],
  "4-3-3": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 15, y: 25, position: "DF", detail: "LB" },
    { x: 38, y: 22, position: "DF", detail: "CB" },
    { x: 62, y: 22, position: "DF", detail: "CB" },
    { x: 85, y: 25, position: "DF", detail: "RB" },
    { x: 50, y: 45, position: "MF", detail: "CDM" },
    { x: 35, y: 58, position: "MF", detail: "CM" },
    { x: 65, y: 58, position: "MF", detail: "CM" },
    { x: 15, y: 82, position: "FW", detail: "LW" },
    { x: 50, y: 88, position: "FW", detail: "ST" },
    { x: 85, y: 82, position: "FW", detail: "RW" },
  ],
  "4-2-3-1": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 15, y: 25, position: "DF", detail: "LB" },
    { x: 38, y: 22, position: "DF", detail: "CB" },
    { x: 62, y: 22, position: "DF", detail: "CB" },
    { x: 85, y: 25, position: "DF", detail: "RB" },
    { x: 38, y: 42, position: "MF", detail: "CDM" },
    { x: 62, y: 42, position: "MF", detail: "CDM" },
    { x: 20, y: 68, position: "MF", detail: "LAM" },
    { x: 50, y: 72, position: "MF", detail: "CAM" },
    { x: 80, y: 68, position: "MF", detail: "RAM" },
    { x: 50, y: 88, position: "FW", detail: "ST" },
  ],
  "5-3-2": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 10, y: 32, position: "DF", detail: "LWB" },
    { x: 32, y: 22, position: "DF", detail: "CB" },
    { x: 50, y: 20, position: "DF", detail: "CB" },
    { x: 68, y: 22, position: "DF", detail: "CB" },
    { x: 90, y: 32, position: "DF", detail: "RB" },
    { x: 30, y: 55, position: "MF", detail: "CM" },
    { x: 50, y: 52, position: "MF", detail: "CM" },
    { x: 70, y: 55, position: "MF", detail: "CM" },
    { x: 38, y: 85, position: "FW", detail: "ST" },
    { x: 62, y: 85, position: "FW", detail: "ST" },
  ],
  "3-4-3": [
    { x: 50, y: 5, position: "GK", detail: "GK" },
    { x: 25, y: 22, position: "DF", detail: "CB" },
    { x: 50, y: 20, position: "DF", detail: "CB" },
    { x: 75, y: 22, position: "DF", detail: "CB" },
    { x: 15, y: 55, position: "MF", detail: "LM" },
    { x: 38, y: 52, position: "MF", detail: "CM" },
    { x: 62, y: 52, position: "MF", detail: "CM" },
    { x: 85, y: 55, position: "MF", detail: "RM" },
    { x: 15, y: 82, position: "FW", detail: "LW" },
    { x: 50, y: 88, position: "FW", detail: "ST" },
    { x: 85, y: 82, position: "FW", detail: "RW" },
  ],
};

/* ------------------------------------------------------------------ */
/* Role — atribut key (bobot 3) & preferable (bobot 1), per R3 §3.1.   */
/* ------------------------------------------------------------------ */

type RoleSpec = {
  line: LineCode;
  key: (keyof PlayerAttributes)[];
  pref: (keyof PlayerAttributes)[];
};

export const ROLE_SPECS: Record<string, RoleSpec> = {
  "Sweeper Keeper": {
    line: "GK",
    key: ["reflexes", "handling", "positioning", "distribution"],
    pref: ["oneOnOne", "communication", "diving"],
  },
  "Ball Playing Defender": {
    line: "DF",
    key: ["passing", "ballControl", "positioning", "tackling"],
    pref: ["vision", "composure", "heading"],
  },
  "Central Defender": {
    line: "DF",
    key: ["tackling", "marking", "positioning", "heading"],
    pref: ["strength", "jumping", "concentration"],
  },
  "Wide Centre Back": {
    line: "DF",
    key: ["tackling", "positioning", "pace", "heading"],
    pref: ["passing", "strength", "anticipation"],
  },
  "Full Back": {
    line: "DF",
    key: ["tackling", "positioning", "stamina", "pace"],
    pref: ["crossing", "workRate", "marking"],
  },
  "Wing Back": {
    line: "DF",
    key: ["pace", "stamina", "crossing", "workRate"],
    pref: ["tackling", "dribbling", "positioning"],
  },
  "Inverted Full Back": {
    line: "DF",
    key: ["passing", "positioning", "tackling", "vision"],
    pref: ["composure", "decisions", "firstTouch"],
  },
  "Defensive Midfielder": {
    line: "MF",
    key: ["tackling", "positioning", "workRate", "stamina"],
    pref: ["passing", "anticipation", "strength"],
  },
  "Deep Lying Playmaker": {
    line: "MF",
    key: ["passing", "vision", "composure", "firstTouch"],
    pref: ["anticipation", "decisions", "teamwork"],
  },
  "Box to Box Midfielder": {
    line: "MF",
    key: ["stamina", "workRate", "passing", "tackling"],
    pref: ["finishing", "positioning", "strength"],
  },
  Mezzala: {
    line: "MF",
    key: ["positioning", "passing", "dribbling", "stamina"],
    pref: ["vision", "acceleration", "decisions"],
  },
  "Advanced Playmaker": {
    line: "MF",
    key: ["passing", "vision", "firstTouch", "ballControl"],
    pref: ["decisions", "anticipation", "composure"],
  },
  "Shadow Striker": {
    line: "MF",
    key: ["finishing", "positioning", "pace", "dribbling"],
    pref: ["anticipation", "composure", "workRate"],
  },
  Winger: {
    line: "MF",
    key: ["crossing", "dribbling", "pace", "ballControl"],
    pref: ["positioning", "acceleration", "workRate"],
  },
  "Inside Forward": {
    line: "FW",
    key: ["dribbling", "finishing", "positioning", "pace"],
    pref: ["acceleration", "firstTouch", "composure"],
  },
  "Inverted Winger": {
    line: "FW",
    key: ["dribbling", "passing", "pace", "vision"],
    pref: ["finishing", "firstTouch", "positioning"],
  },
  "Pressing Forward": {
    line: "FW",
    key: ["workRate", "aggression", "stamina", "anticipation"],
    pref: ["finishing", "tackling", "teamwork"],
  },
  "Advanced Forward": {
    line: "FW",
    key: ["finishing", "positioning", "pace", "composure"],
    pref: ["heading", "firstTouch", "acceleration"],
  },
  "Target Forward": {
    line: "FW",
    key: ["heading", "strength", "jumping", "firstTouch"],
    pref: ["finishing", "balance", "aggression"],
  },
  "False Nine": {
    line: "FW",
    key: ["passing", "vision", "positioning", "dribbling"],
    pref: ["finishing", "composure", "firstTouch"],
  },
};

/** Filosofi kanonis (6) + pemetaan dari PhilosophyId spek §6. */
export type CanonicalPhilosophy =
  | "possession"
  | "gegenpressing"
  | "counter-attack"
  | "direct"
  | "low-block"
  | "positional-play";

export function canonicalPhilosophy(p: PhilosophyId): CanonicalPhilosophy | "custom" {
  switch (p) {
    case "possession":
    case "tiki-taka":
      return "possession";
    case "gegenpressing":
    case "high-press":
      return "gegenpressing";
    case "counter-attack":
      return "counter-attack";
    case "direct":
      return "direct";
    case "low-block":
    case "mid-block":
      return "low-block";
    case "positional-play":
    case "vertical-tiki-taka":
      return "positional-play";
    default:
      return "custom";
  }
}

/**
 * Matriks filosofi vs filosofi (R3 §5.1, angka pertama tiap sel =
 * pengali menciptakan peluang saat menyerang melawan filosofi lawan).
 * Setiap keunggulan punya harga: tidak ada baris yang > 1,00 di semua
 * kolom. Penyimpangan dari 1,00 diskalakan oleh
 * MATCH_TUNING.philosophyMatrixScale demi T-09 (tidak ada filosofi
 * dominan). "custom" selalu netral (1,00).
 */
const PHILOSOPHY_MATRIX_RAW: Record<CanonicalPhilosophy, Record<CanonicalPhilosophy, number>> = {
  possession: {
    possession: 1.0,
    gegenpressing: 0.92,
    "counter-attack": 1.04,
    direct: 1.02,
    "low-block": 0.94,
    "positional-play": 1.01,
  },
  gegenpressing: {
    possession: 1.06,
    gegenpressing: 1.0,
    "counter-attack": 0.96,
    direct: 1.03,
    "low-block": 0.97,
    "positional-play": 0.95,
  },
  "counter-attack": {
    possession: 1.05,
    gegenpressing: 1.04,
    "counter-attack": 1.0,
    direct: 1.0,
    "low-block": 0.93,
    "positional-play": 1.03,
  },
  direct: {
    possession: 1.03,
    gegenpressing: 1.01,
    "counter-attack": 1.02,
    direct: 1.0,
    "low-block": 1.05,
    "positional-play": 1.02,
  },
  "low-block": {
    possession: 0.98,
    gegenpressing: 0.96,
    "counter-attack": 0.99,
    direct: 1.0,
    "low-block": 1.0,
    "positional-play": 0.99,
  },
  "positional-play": {
    possession: 1.01,
    gegenpressing: 0.95,
    "counter-attack": 1.03,
    direct: 1.02,
    "low-block": 0.96,
    "positional-play": 1.0,
  },
};

export function philosophyMultiplier(
  attacker: PhilosophyId,
  defender: PhilosophyId,
): number {
  const a = canonicalPhilosophy(attacker);
  const d = canonicalPhilosophy(defender);
  if (a === "custom" || d === "custom") return 1;
  const raw = PHILOSOPHY_MATRIX_RAW[a][d];
  const s = MATCH_TUNING.philosophyMatrixScale;
  return 1 + (raw - 1) * s;
}

/** xG dasar per jenis peluang, untuk finisher rata-rata (R3 §4.5). */
export const CHANCE_XG: Record<ChanceType, number> = {
  PENALTY: 0.77,
  TAP_IN: 0.62,
  ONE_ON_ONE: 0.48,
  BIG_CHANCE_CENTRAL: 0.38,
  HEADER_CENTRAL: 0.22,
  SHOT_INSIDE_BOX: 0.14,
  CUTBACK_SHOT: 0.28,
  COUNTER_SHOT: 0.24,
  LONG_SHOT: 0.05,
  HEADER_FAR: 0.07,
  SHOT_TIGHT_ANGLE: 0.07,
  FREE_KICK_DIRECT: 0.08,
  SET_PIECE_SHOT: 0.11,
};

/** Bobot pemilihan jenis peluang dalam open play (jumlah ~100). */
const CHANCE_WEIGHTS: [ChanceType, number][] = [
  ["LONG_SHOT", 42],
  ["SHOT_INSIDE_BOX", 21],
  ["BIG_CHANCE_CENTRAL", 5],
  ["ONE_ON_ONE", 1.2],
  ["TAP_IN", 1.2],
  ["HEADER_CENTRAL", 7],
  ["CUTBACK_SHOT", 4.5],
  ["COUNTER_SHOT", 3.5],
  ["SHOT_TIGHT_ANGLE", 10],
  ["SET_PIECE_SHOT", 3],
  ["FREE_KICK_DIRECT", 2],
];

/* ------------------------------------------------------------------ */
/* RNG deterministik + util                                             */
/* ------------------------------------------------------------------ */

/** Kode stream numerik — kunci RNG per (seed, menit, stream, index). */
const STREAM = {
  SEQ: 1,
  POSSESSION: 2,
  PRESS: 3,
  LANE: 4,
  ADVANCE: 5,
  CREATE: 6,
  CHANCE_TYPE: 7,
  SHOOTER: 8,
  SHOT: 9,
  OUTCOME: 10,
  CORNER: 11,
  FOUL: 12,
  CARD: 13,
  INJURY: 14,
  INJURY_MINUTE: 15,
  STOPPAGE: 16,
  PENALTY: 17,
  REBOUND: 18,
  OFFSIDE: 19,
  MINOR: 20,
} as const;

function hash32(a: number, b: number, c: number, d: number): number {
  let h = 2166136261 >>> 0;
  h = Math.imul(h ^ (a >>> 0), 16777619);
  h = Math.imul(h ^ (b >>> 0), 16777619);
  h = Math.imul(h ^ (c >>> 0), 16777619);
  h = Math.imul(h ^ (d >>> 0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

/** mulberry32 — PRNG 32-bit deterministik (debuff.jp / R3 §1.7). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Satu undian deterministik untuk (seed, menit, stream, index).
 * Dipakai untuk undian tunggal yang tidak boleh bergeser bila jumlah
 * undian lain di tick yang sama berubah.
 */
export function rngFor(seed: number, minute: number, stream: number, index: number): number {
  return mulberry32(hash32(seed, minute, stream, index))();
}

/** Stream PRNG deterministik untuk satu tick+stream (beberapa undian berurutan). */
function streamRng(seed: number, minute: number, stream: number): () => number {
  return mulberry32(hash32(seed, minute, stream, 0));
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Bradley–Terry berbobot (R3 §6.1): satu-satunya rumus kontes. */
export function contest(a: number, b: number, n = 1.0, odds = 1.0): number {
  const an = Math.pow(Math.max(a, 0.01), n);
  const bn = Math.pow(Math.max(b, 0.01), n);
  const oa = odds * an;
  return oa / (oa + bn);
}

/** Atribut 1–99 -> skala 1–20 ala FM (R3 memakai skala 20). */
function to20(v: number): number {
  return clamp(v, 1, 99) / 99 * 20;
}

function getAttr(attrs: Partial<PlayerAttributes>, key: keyof PlayerAttributes): number {
  const v = attrs[key];
  return typeof v === "number" && Number.isFinite(v) ? clamp(v, 1, 99) : 60;
}

/* ------------------------------------------------------------------ */
/* Rating efektif (R3 §3.1–3.2)                                         */
/* ------------------------------------------------------------------ */

/**
 * roleFit 0–1: rata-rata tertimbang atribut key (bobot 3) + preferable
 * (bobot 1) untuk role tersebut, pada skala 1–20 lalu dibagi 20.
 * Role tak dikenal -> 0,7 netral.
 */
export function computeRoleFit(
  attributes: Partial<PlayerAttributes>,
  role: string,
): number {
  const spec = ROLE_SPECS[role];
  if (!spec) return 0.7;
  let sum = 0;
  let wsum = 0;
  for (const k of spec.key) {
    sum += 3 * to20(getAttr(attributes, k));
    wsum += 3;
  }
  for (const k of spec.pref) {
    sum += 1 * to20(getAttr(attributes, k));
    wsum += 1;
  }
  return clamp(sum / wsum / 20, 0, 1);
}

/** Familiaritas posisi: 1,00 natural | 0,92 lini sebelah | 0,80 dua lini | 0,65 GK<->lapangan. */
export function positionFamiliarity(playerPosition: LineCode, role: string): number {
  const spec = ROLE_SPECS[role];
  if (!spec) return 0.92;
  const natural = spec.line;
  if (playerPosition === natural) return 1.0;
  const order: LineCode[] = ["GK", "DF", "MF", "FW"];
  const dist = Math.abs(order.indexOf(playerPosition) - order.indexOf(natural));
  if (playerPosition === "GK" || natural === "GK") return 0.65;
  return dist === 1 ? 0.92 : 0.8;
}

export interface EffectiveRatingInput {
  overall: number;
  attributes: Partial<PlayerAttributes>;
  role: string;
  position: LineCode;
  /** 0–100. */
  fitness: number;
  /** 0–100, 50 = netral (dipetakan ke skala R3 −10..+10). */
  morale: number;
  /** 0–100. */
  sharpness: number;
  /** 0–100. */
  chemistry: number;
  /** Energi saat ini, 0–100 (turun selama laga). */
  energy: number;
}

/** Faktor kelelahan dari energi (R3 §3.2, dikalibrasi agar pergantian akhir laga terasa). */
export function fatigueFactor(energy: number): number {
  if (energy > 75) return 1.0;
  if (energy > 50) return 0.9;
  if (energy > 25) return 0.82;
  return 0.7;
}

/**
 * Pengali roleFit: roleFit 0,5 -> ~0,90; roleFit 1,0 -> 1,15;
 * roleFit 0,2 -> 0,75. Spesialis dengan overall lebih rendah harus bisa
 * mengalahkan bintang yang salah role (R3 T-07).
 */
export function roleFitFactorOf(roleFit: number): number {
  return 0.65 + 0.5 * clamp(roleFit, 0, 1);
}

/**
 * Rating efektif pemain pada satu menit. Semua pengali dikalikan lalu
 * dijepit agar produk total tidak keluar dari 0,55–1,15 × overall (R3 §3.2).
 */
export function effectiveRating(p: EffectiveRatingInput): number {
  const roleFit = computeRoleFit(p.attributes, p.role);
  const roleFitFactor = roleFitFactorOf(roleFit);
  const fitnessFactor = 0.7 + 0.3 * (clamp(p.fitness, 0, 100) / 100);
  const moraleFactor = 1 + 0.012 * ((clamp(p.morale, 0, 100) - 50) / 5);
  const sharpnessFactor = 0.9 + 0.1 * (clamp(p.sharpness, 0, 100) / 100);
  const chemistryFactor = 0.96 + 0.08 * (clamp(p.chemistry, 0, 100) / 100);
  const factor = clamp(
    roleFitFactor *
      positionFamiliarity(p.position, p.role) *
      fitnessFactor *
      moraleFactor *
      sharpnessFactor *
      chemistryFactor *
      fatigueFactor(p.energy),
    0.55,
    1.15,
  );
  return clamp(p.overall, 1, 99) * factor;
}

/** Faktor finishing penembak (skala 20; 12 -> 1,00 — lihat koreksi di header). */
export function finishingFactor(shooter: MatchPlayerInput): number {
  const fin = to20(getAttr(shooter.attributes, "finishing"));
  const comp = to20(getAttr(shooter.attributes, "composure"));
  const avg = (fin + comp) / 2;
  // Slope kalibrasi 0,03/poin: f(12)=1,00; f(18)=1,18; f(6)=0,82.
  return 1 + MATCH_TUNING.finishingSlope * (avg - 12);
}

/** Faktor kiper (skala 20; 12 -> 1,00). */
export function goalkeeperFactor(keeper: MatchPlayerInput): number {
  const avg =
    (to20(getAttr(keeper.attributes, "reflexes")) +
      to20(getAttr(keeper.attributes, "handling")) +
      to20(getAttr(keeper.attributes, "positioning"))) /
    3;
  // Slope kalibrasi 0,03/poin: g(12)=1,00; g(18)=0,82; g(6)=1,18.
  return 1 - MATCH_TUNING.goalkeeperSlope * (avg - 12);
}

/* ------------------------------------------------------------------ */
/* Instruksi tim + agregat                                             */
/* ------------------------------------------------------------------ */

export function defaultTeamInstructions(): TeamInstructions {
  return {
    inPossession: {
      width: "Sedang",
      tempo: "Sedang",
      passingDirectness: "Campuran",
      buildUp: "Campuran",
      workBallIntoBox: false,
      earlyCrosses: false,
    },
    inTransition: {
      counterPress: false,
      counterAttack: false,
      regroup: true,
      gkDistribution: "Campuran",
    },
    outOfPossession: {
      defensiveLine: "Sedang",
      lineOfEngagement: "Sedang",
      pressingIntensity: "Sedang",
      offsideTrap: false,
      tackling: "Normal",
    },
  };
}

export function mergeInstructions(partial?: PartialTeamInstructions): TeamInstructions {
  const base = defaultTeamInstructions();
  if (!partial) return base;
  return {
    inPossession: { ...base.inPossession, ...(partial.inPossession ?? {}) },
    inTransition: { ...base.inTransition, ...(partial.inTransition ?? {}) },
    outOfPossession: { ...base.outOfPossession, ...(partial.outOfPossession ?? {}) },
  };
}

function laneOf(x: number): Lane {
  if (x < 33) return "left";
  if (x > 66) return "right";
  return "center";
}

function lineOfSlot(y: number, position: LineCode): LineCode {
  if (position === "GK") return "GK";
  if (y < 35) return "DF";
  if (y < 70) return "MF";
  return "FW";
}

/** Bobot fase per lini (role hanya menggeser sedikit lewat ROLE_PHASE_BONUS). */
const LINE_PHASE: Record<LineCode, { buildUp: number; control: number; attack: number; defence: number; pressing: number }> = {
  GK: { buildUp: 0.2, control: 0.1, attack: 0, defence: 0.2, pressing: 0 },
  DF: { buildUp: 0.7, control: 0.3, attack: 0.15, defence: 1.0, pressing: 0.6 },
  MF: { buildUp: 0.8, control: 1.0, attack: 0.6, defence: 0.6, pressing: 0.9 },
  FW: { buildUp: 0.2, control: 0.4, attack: 1.0, defence: 0.15, pressing: 0.7 },
};

/** Bonus fase kecil per role (tarikan pada budget tetap — R3 §3.3). */
const ROLE_PHASE_BONUS: Record<string, Partial<{ buildUp: number; control: number; attack: number; defence: number; pressing: number }>> = {
  "Ball Playing Defender": { buildUp: 0.25 },
  "Deep Lying Playmaker": { control: 0.2, buildUp: 0.2 },
  "Advanced Playmaker": { control: 0.2, attack: 0.15 },
  "Box to Box Midfielder": { pressing: 0.15, attack: 0.1 },
  "Pressing Forward": { pressing: 0.25 },
  "Target Forward": { attack: 0.1 },
  "Advanced Forward": { attack: 0.1 },
  "Wing Back": { attack: 0.2, defence: -0.15 },
  Winger: { attack: 0.15 },
  "Inside Forward": { attack: 0.15 },
  "Sweeper Keeper": { buildUp: 0.2 },
  Mezzala: { attack: 0.15, control: 0.1 },
  "Shadow Striker": { attack: 0.2 },
};

export interface TeamAggregates {
  buildUp: number;
  control: number;
  attack: number;
  defence: number;
  pressing: number;
  gk: number;
  setPiece: number;
  laneAttack: Record<Lane, number>;
  laneDefence: Record<Lane, number>;
}

interface PlayerState {
  input: MatchPlayerInput;
  energy: number;
  onPitch: boolean;
  minutesPlayed: number;
  goals: number;
  assists: number;
  saves: number;
  yellowCards: number;
  redCard: boolean;
  injured: boolean;
  injuredOut: boolean;
  slot: FormationSlot;
  roleFit: number;
}

interface TeamState {
  setup: TeamSetup;
  players: PlayerState[];
  bench: PlayerState[];
  philosophy: PhilosophyId;
  instructions: TeamInstructions;
  aggregates: TeamAggregates;
  subsUsed: number;
  redCards: number;
  /** Menit terakhir efek team-talk half-time masih berlaku. */
  talkBoostUntil: number;
}

interface MatchState {
  setup: MatchSetup;
  seed: number;
  minute: number;
  phase: MatchPhase;
  score: [number, number];
  events: MatchEvent[];
  momentum: number;
  home: TeamState;
  away: TeamState;
  stoppageFirstHalf: number;
  stoppageSecondHalf: number;
  stoppageExtra1: number;
  stoppageExtra2: number;
  durationMinutes: number;
  penaltyShootout?: PenaltyShootoutResult;
  /** Cedera yang sudah di-roll di awal (pemain index global -> menit). */
  injuries: Map<number, { minute: number; severity: number }>;
}

function effOf(p: PlayerState, talkBoost: boolean): number {
  const inp = p.input;
  // Team-talk half-time: +0,02 pada moraleFactor ~= +8 poin moral skala 0–100.
  const morale = clamp((inp.morale ?? 50) + (talkBoost ? 8 : 0), 0, 100);
  const eff = effectiveRating({
    overall: inp.overall,
    attributes: inp.attributes,
    role: inp.role,
    position: inp.position,
    fitness: inp.fitness ?? 90,
    morale,
    sharpness: inp.sharpness ?? 70,
    chemistry: inp.chemistry ?? 70,
    energy: p.energy,
  });
  return p.injured && !p.injuredOut ? eff * 0.8 : eff;
}

/** Pengali cuaca pada agregat / kontes yang relevan (R3 §5.4). */
function weatherFactors(weather: WeatherCondition, pitch: PitchCondition) {
  const f = {
    passing: 1,
    controlPossession: 1,
    attackDirect: 1,
    finishing: 1,
    gkHandling: 1,
    energyDrain: 1,
    tempo: 1,
    injury: 1,
    firstTouch: 1,
  };
  switch (weather) {
    case "light-rain":
      f.passing = 0.97;
      f.firstTouch = 0.97;
      f.tempo = 1.05;
      break;
    case "heavy-rain":
      f.passing = 0.92;
      f.firstTouch = 0.92;
      f.finishing = 0.95;
      f.gkHandling = 0.94;
      f.energyDrain = 1.2;
      f.controlPossession = 0.92; // merugikan possession; direct +7% attack
      f.attackDirect = 1.07;
      break;
    case "windy":
      f.passing = 0.9;
      f.firstTouch = 0.95;
      break;
    case "hot":
      f.energyDrain = 1.3;
      f.tempo = 0.95;
      break;
    case "cold":
      f.energyDrain = 1.05;
      f.injury = 1.25;
      f.tempo = 0.95;
      break;
    default:
      break;
  }
  if (pitch === "poor") {
    f.firstTouch *= 0.94;
    f.passing *= 0.95;
    f.injury *= 1.1;
  }
  return f;
}

function computeAggregates(
  team: TeamState,
  weather: WeatherCondition,
  pitch: PitchCondition,
  minute: number,
): TeamAggregates {
  const wf = weatherFactors(weather, pitch);
  const onPitch = team.players.filter((p) => p.onPitch);
  const talkBoost = minute >= 46 && minute <= team.talkBoostUntil;
  const gk = onPitch.find((p) => p.input.position === "GK" && !p.redCard);
  const gkEff = gk ? effOf(gk, talkBoost) : 40;
  const outfield = onPitch.filter((p) => p.input.position !== "GK");
  // Effective rating tiap pemain dihitung SEKALI per agregat (fungsi ini
  // dipanggil tiap menit — lihat tick()).
  const effs = outfield.map((p) => ({ p, eff: effOf(p, talkBoost) }));

  const agg = { buildUp: 0, control: 0, attack: 0, defence: 0, pressing: 0 };
  const wsum = { buildUp: 0, control: 0, attack: 0, defence: 0, pressing: 0 };
  const laneAtk: Record<Lane, { s: number; n: number }> = {
    left: { s: 0, n: 0 },
    center: { s: 0, n: 0 },
    right: { s: 0, n: 0 },
  };
  const laneDef: Record<Lane, { s: number; n: number }> = {
    left: { s: 0, n: 0 },
    center: { s: 0, n: 0 },
    right: { s: 0, n: 0 },
  };
  let setPieceSum = 0;
  let setPieceN = 0;

  for (const { p, eff } of effs) {
    const line = lineOfSlot(p.slot.y, p.input.position);
    const base = LINE_PHASE[line];
    const bonus = ROLE_PHASE_BONUS[p.input.role] ?? {};
    const w = {
      buildUp: Math.max(0, base.buildUp + (bonus.buildUp ?? 0)),
      control: Math.max(0, base.control + (bonus.control ?? 0)),
      attack: Math.max(0, base.attack + (bonus.attack ?? 0)),
      defence: Math.max(0, base.defence + (bonus.defence ?? 0)),
      pressing: Math.max(0, base.pressing + (bonus.pressing ?? 0)),
    };
    (Object.keys(agg) as (keyof typeof agg)[]).forEach((k) => {
      agg[k] += eff * w[k];
      wsum[k] += w[k];
    });
    const lane = laneOf(p.slot.x);
    laneAtk[lane].s += eff * w.attack;
    laneAtk[lane].n += w.attack;
    laneDef[lane].s += eff * w.defence;
    laneDef[lane].n += w.defence;
    setPieceSum += to20(getAttr(p.input.attributes, "setPieces"));
    setPieceN += 1;
  }

  const mean = (s: number, n: number, fallback: number) => (n > 0 ? s / n : fallback);
  const teamMean = effs.length > 0
    ? effs.reduce((s, { eff }) => s + eff, 0) / effs.length
    : 60;

  const ins = team.instructions;
  // --- Modifier instruksi (R3 §5.2): geser probabilitas, bukan angka mentah.
  let buildUp = mean(agg.buildUp, wsum.buildUp, teamMean);
  let control = mean(agg.control, wsum.control, teamMean);
  let attack = mean(agg.attack, wsum.attack, teamMean);
  let defence = mean(agg.defence, wsum.defence, teamMean);
  let pressing = mean(agg.pressing, wsum.pressing, teamMean);

  buildUp *= wf.passing;
  control *= wf.passing * wf.firstTouch;
  if (canonicalPhilosophy(team.philosophy) === "possession") {
    control *= wf.controlPossession;
  }
  if (
    canonicalPhilosophy(team.philosophy) === "direct" ||
    ins.inPossession.passingDirectness === "Langsung"
  ) {
    attack *= wf.attackDirect;
  }
  // Familiaritas formasi < 50: penalti kecil pada control & buildUp.
  const fam = team.setup.formationFamiliarity ?? 80;
  if (fam < 50) {
    control *= 0.97;
    buildUp *= 0.97;
  }
  // Pressing.
  if (ins.outOfPossession.pressingIntensity === "Ekstrem") pressing *= 1.08;
  else if (ins.outOfPossession.pressingIntensity === "Tinggi") pressing *= 1.04;
  else if (ins.outOfPossession.pressingIntensity === "Rendah") pressing *= 0.94;
  if (ins.inTransition.counterPress) pressing *= 1.03;
  if (ins.outOfPossession.tackling === "Agresif") pressing *= 1.02;
  // Garis bertahan.
  if (
    ins.outOfPossession.defensiveLine === "Tinggi" ||
    ins.outOfPossession.defensiveLine === "Sangat Tinggi"
  ) {
    pressing *= 1.03;
    defence *= 0.99;
  } else if (ins.outOfPossession.defensiveLine === "Rendah") {
    defence *= 1.03;
    attack *= 0.97;
  }
  // Passing.
  if (ins.inPossession.passingDirectness === "Pendek") {
    buildUp *= 1.05;
    control *= 1.03;
  } else if (ins.inPossession.passingDirectness === "Langsung") {
    buildUp *= 1.05;
    control *= 0.96;
  }
  // Kapten di lapangan: +1,5% force tim.
  const captainOnPitch = team.setup.captainId
    ? onPitch.some((p) => p.input.id === team.setup.captainId)
    : false;
  const capMult = captainOnPitch ? MATCH_TUNING.captainBoost : 1;
  buildUp *= capMult;
  control *= capMult;
  attack *= capMult;
  defence *= capMult;
  pressing *= capMult;
  // Kartu merah: bermain dengan 10 orang — agregat turun ~6%.
  const redMult = team.redCards > 0 ? Math.pow(0.94, team.redCards) : 1;
  buildUp *= redMult;
  control *= redMult;
  attack *= redMult;
  defence *= redMult;
  pressing *= redMult;

  // --- Agregat per jalur, dengan modifier width.
  const laneAttack: Record<Lane, number> = { left: 0, center: 0, right: 0 };
  const laneDefence: Record<Lane, number> = { left: 0, center: 0, right: 0 };
  (Object.keys(laneAtk) as Lane[]).forEach((lane) => {
    laneAttack[lane] = mean(laneAtk[lane].s, laneAtk[lane].n, attack) * capMult * redMult;
    laneDefence[lane] = mean(laneDef[lane].s, laneDef[lane].n, defence) * capMult * redMult;
  });
  if (ins.inPossession.width === "Lebar") {
    laneAttack.left *= 1.06;
    laneAttack.right *= 1.06;
    laneAttack.center *= 0.95;
  } else if (ins.inPossession.width === "Sempit") {
    laneAttack.center *= 1.06;
    laneAttack.left *= 0.94;
    laneAttack.right *= 0.94;
  }

  return {
    buildUp,
    control,
    attack,
    defence,
    pressing,
    gk: gkEff * wf.gkHandling,
    setPiece: setPieceN > 0 ? setPieceSum / setPieceN : 10,
    laneAttack,
    laneDefence,
  };
}

/* ------------------------------------------------------------------ */
/* Persiapan pertandingan                                               */
/* ------------------------------------------------------------------ */

function toPlayerState(input: MatchPlayerInput, slot: FormationSlot): PlayerState {
  return {
    input,
    energy: input.fitness ?? 90,
    onPitch: true,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    saves: 0,
    yellowCards: 0,
    redCard: false,
    injured: false,
    injuredOut: false,
    slot,
    roleFit: computeRoleFit(input.attributes, input.role),
  };
}

function toBenchState(input: MatchPlayerInput): PlayerState {
  const s = toPlayerState(input, {
    x: 50,
    y: 50,
    position: input.position,
    detail: input.detail ?? input.position,
  });
  s.onPitch = false;
  return s;
}

const LINE_RANK: Record<LineCode, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };

function slotsFor(team: TeamSetup): FormationSlot[] {
  if (team.customSlots && team.customSlots.length === 11) return team.customSlots;
  return FORMATIONS[team.formationId ?? "4-4-2"] ?? FORMATIONS["4-4-2"];
}

function prepareTeam(input: TeamSetup): TeamState {
  if (input.xi.length !== 11) {
    throw new Error(`[match-engine] XI tim ${input.id} harus 11 pemain (dapat ${input.xi.length}).`);
  }
  if (!input.xi.some((p) => p.position === "GK")) {
    throw new Error(`[match-engine] XI tim ${input.id} tidak punya kiper.`);
  }
  const slots = slotsFor(input);
  // Pasangkan pemain ke slot berdasarkan lini (GK -> DF -> MF -> FW),
  // stabil berdasarkan urutan input. Formasi yang tidak cocok dengan
  // komposisi lini XI menurunkan familiarity lewat slot yang ditempati.
  const playersSorted = input.xi
    .map((p, i) => ({ p, i }))
    .sort((a, b) => LINE_RANK[a.p.position] - LINE_RANK[b.p.position] || a.i - b.i);
  const slotsSorted = slots
    .map((s, i) => ({ s, i }))
    .sort((a, b) => LINE_RANK[a.s.position] - LINE_RANK[b.s.position] || a.i - b.i);
  const players = playersSorted.map(({ p }, idx) => toPlayerState(p, slotsSorted[idx].s));
  const team: TeamState = {
    setup: input,
    players,
    bench: (input.bench ?? []).map(toBenchState),
    philosophy: input.philosophy,
    instructions: mergeInstructions(input.instructions),
    aggregates: {
      buildUp: 60, control: 60, attack: 60, defence: 60, pressing: 60, gk: 60,
      setPiece: 10, laneAttack: { left: 60, center: 60, right: 60 },
      laneDefence: { left: 60, center: 60, right: 60 },
    },
    subsUsed: 0,
    redCards: 0,
    talkBoostUntil: 60,
  };
  return team;
}

function prepareMatch(setup: MatchSetup, seed: number): MatchState {
  const home = prepareTeam(setup.home);
  const away = prepareTeam(setup.away);
  const weather = setup.weather ?? "clear";
  const pitch = setup.pitch ?? "good";
  const wf = weatherFactors(weather, pitch);
  const maxMinute = setup.rules?.extraTime ? 120 : 90;

  const state: MatchState = {
    setup,
    seed: seed >>> 0,
    minute: 0,
    phase: "FIRST_HALF",
    score: [0, 0],
    events: [],
    momentum: 0,
    home,
    away,
    stoppageFirstHalf: 1 + Math.floor(rngFor(seed >>> 0, 45, STREAM.STOPPAGE, 0) * 3),
    stoppageSecondHalf: 2 + Math.floor(rngFor(seed >>> 0, 90, STREAM.STOPPAGE, 0) * 4),
    stoppageExtra1: 1 + Math.floor(rngFor(seed >>> 0, 105, STREAM.STOPPAGE, 0) * 2),
    stoppageExtra2: 1 + Math.floor(rngFor(seed >>> 0, 120, STREAM.STOPPAGE, 0) * 2),
    durationMinutes: 90,
    injuries: new Map(),
  };
  home.aggregates = computeAggregates(home, weather, pitch, 0);
  away.aggregates = computeAggregates(away, weather, pitch, 0);

  // Cedera di-roll sekali per pemain per laga (R3 §5.7) — menit & severity
  // ditentukan di sini, dieksekusi saat menitnya tiba.
  const allPlayers = [...home.players, ...away.players];
  allPlayers.forEach((p, idx) => {
    const fitness = p.input.fitness ?? 90;
    const pInjury =
      MATCH_TUNING.injuryBaseRate * (fitness < 70 ? 2 : 1) * wf.injury;
    if (rngFor(state.seed, 0, STREAM.INJURY, idx) < pInjury) {
      const minute = 1 + Math.floor(rngFor(state.seed, 0, STREAM.INJURY_MINUTE, idx) * maxMinute);
      const severity = 1 + Math.floor(rngFor(state.seed, 0, STREAM.INJURY, idx + 100) * 5);
      state.injuries.set(idx, { minute, severity });
    }
  });
  return state;
}

/* ------------------------------------------------------------------ */
/* Event log                                                            */
/* ------------------------------------------------------------------ */

function emit(
  state: MatchState,
  type: MatchEventType,
  teamId: string,
  patch: Partial<MatchEvent> = {},
): MatchEvent {
  let minute = state.minute;
  let stoppage: number | undefined;
  if (state.phase === "FIRST_HALF" && minute > 45) {
    stoppage = minute - 45;
    minute = 45;
  } else if (state.phase === "SECOND_HALF" && minute > 90) {
    stoppage = minute - 90;
    minute = 90;
  } else if (state.phase === "EXTRA_TIME_1" && minute > 105) {
    stoppage = minute - 105;
    minute = 105;
  } else if (state.phase === "EXTRA_TIME_2" && minute > 120) {
    stoppage = minute - 120;
    minute = 120;
  }
  const ev: MatchEvent = {
    id: state.events.length,
    minute,
    ...(stoppage !== undefined ? { stoppage } : {}),
    phase: state.phase,
    type,
    teamId,
    momentumAfter: state.momentum,
    scoreAfter: [state.score[0], state.score[1]],
    ...patch,
  };
  state.events.push(ev);
  return ev;
}

function isHomeTeam(state: MatchState, team: TeamState): boolean {
  return team === state.home;
}

function shiftMomentum(state: MatchState, team: TeamState, delta: number): void {
  state.momentum = clamp(state.momentum + (isHomeTeam(state, team) ? delta : -delta), -100, 100);
}

function weightedPick<T>(items: [T, number][], rand: () => number): T {
  const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (total <= 0) return items[0][0];
  let r = rand() * total;
  for (const [item, w] of items) {
    r -= Math.max(0, w);
    if (r <= 0) return item;
  }
  return items[items.length - 1][0];
}

function poisson(lambda: number, rand: () => number): number {
  if (lambda <= 0) return 0;
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rand();
  } while (p > l && k < 20);
  return k - 1;
}

/* ------------------------------------------------------------------ */
/* Tick 1 menit (R3 §4.1)                                               */
/* ------------------------------------------------------------------ */

interface MinuteCounters {
  sequencesWonHome: number;
  sequencesWonAway: number;
  passesHome: number;
  passesCompletedHome: number;
  passesAway: number;
  passesCompletedAway: number;
}

function drainEnergy(state: MatchState): void {
  const wf = weatherFactors(state.setup.weather ?? "clear", state.setup.pitch ?? "good");
  for (const team of [state.home, state.away]) {
    const ins = team.instructions;
    let intensity = 1;
    if (ins.outOfPossession.pressingIntensity === "Ekstrem") intensity *= 1.4;
    else if (ins.outOfPossession.pressingIntensity === "Tinggi") intensity *= 1.2;
    else if (ins.outOfPossession.pressingIntensity === "Rendah") intensity *= 0.85;
    if (ins.inPossession.tempo === "Cepat") intensity *= 1.25;
    else if (ins.inPossession.tempo === "Sangat Cepat") intensity *= 1.5;
    for (const p of team.players) {
      if (!p.onPitch) continue;
      p.minutesPlayed += 1;
      const stamina = getAttr(p.input.attributes, "stamina");
      const drain =
        (0.15 + 0.45 * (1 - stamina / 99)) * 1.3 * intensity * wf.energyDrain;
      p.energy = clamp(p.energy - drain, 0, 100);
    }
  }
}

function tick(state: MatchState, minute: number): void {
  state.minute = minute;
  applyPlannedInterventions(state, minute);
  applyInjuriesDue(state, minute);
  drainEnergy(state);
  // Agregat dihitung ulang tiap menit: effective rating adalah fungsi
  // energi saat itu (R3 §3.1), dan energi turun selama laga. Tanpa ini,
  // pergantian di menit 70 akan memicu hitung ulang yang tiba-tiba
  // menerapkan penalti lelah ke seluruh tim dan merugikan tim yang
  // mengganti pemain.
  recomputeTeam(state, state.home);
  recomputeTeam(state, state.away);

  const counters: MinuteCounters = {
    sequencesWonHome: 0,
    sequencesWonAway: 0,
    passesHome: 0,
    passesCompletedHome: 0,
    passesAway: 0,
    passesCompletedAway: 0,
  };

  const tempoMean =
    (tempoOf(state.home) + tempoOf(state.away)) / 2;
  const rand = streamRng(state.seed, minute, STREAM.SEQ);
  const seqCount = clamp(1 + poisson(Math.max(0, tempoMean - 1), rand), 1, 4);
  for (let k = 0; k < seqCount; k += 1) {
    playSequence(state, minute, k, counters);
  }

  // Event POSSESSION agregat menit itu (R3 §2.4).
  emit(state, "POSSESSION", state.home.setup.id, {
    detail: {
      sequences: counters.sequencesWonHome + counters.sequencesWonAway,
      sequencesWon: counters.sequencesWonHome,
      passes: counters.passesHome,
      passesCompleted: counters.passesCompletedHome,
    },
  });
  emit(state, "POSSESSION", state.away.setup.id, {
    detail: {
      sequences: counters.sequencesWonHome + counters.sequencesWonAway,
      sequencesWon: counters.sequencesWonAway,
      passes: counters.passesAway,
      passesCompleted: counters.passesCompletedAway,
    },
  });

  state.momentum *= 0.98;
}

function tempoOf(team: TeamState): number {
  const t = team.instructions.inPossession.tempo;
  return MATCH_TUNING.tempoSequencesPerMinute[t] ?? 2.0;
}

/* ------------------------------------------------------------------ */
/* Satu possession sequence (R3 §4.1, §6 bag. 3)                        */
/* ------------------------------------------------------------------ */

function playSequence(
  state: MatchState,
  minute: number,
  k: number,
  counters: MinuteCounters,
): void {
  const rand = mulberry32(hash32(state.seed, minute, 200, k));
  const home = state.home;
  const away = state.away;

  // a. Siapa menguasai bola — kontes control.
  const homeControl = home.aggregates.control * (state.setup.neutralVenue ? 1 : MATCH_TUNING.homeControlMult);
  const pHome = contest(homeControl, away.aggregates.control, MATCH_TUNING.contestExponent, 1);
  const att = rand() < pHome ? home : away;
  const def = att === home ? away : home;
  if (att === home) counters.sequencesWonHome += 1;
  else counters.sequencesWonAway += 1;

  // Catat operan sequence ini.
  const wf = weatherFactors(state.setup.weather ?? "clear", state.setup.pitch ?? "good");
  const passes = 2 + Math.floor(rand() * 4);
  const acc = clamp(
    0.78 + 0.06 * ((att.aggregates.buildUp - def.aggregates.pressing) / 30) +
      (wf.passing - 1) * 0.5,
    0.6,
    0.92,
  );
  const completed = Math.round(passes * acc);
  if (att === home) {
    counters.passesHome += passes;
    counters.passesCompletedHome += completed;
  } else {
    counters.passesAway += passes;
    counters.passesCompletedAway += completed;
  }

  // b. Lolos dari pressing — buildUp vs pressing.
  if (rand() > contest(att.aggregates.buildUp, def.aggregates.pressing, MATCH_TUNING.contestExponent, MATCH_TUNING.pressOdds)) {
    maybeFoul(state, def, att, rand);
    maybeCounter(state, def, att, minute, k, rand);
    return;
  }

  // c. Maju lewat jalur — pilih jalur ∝ kekuatan jalur penyerang.
  const lane = weightedPick<Lane>(
    (Object.keys(att.aggregates.laneAttack) as Lane[]).map(
      (l) => [l, Math.max(1, att.aggregates.laneAttack[l])] as [Lane, number],
    ),
    rand,
  );
  if (
    rand() >
    contest(att.aggregates.laneAttack[lane], def.aggregates.laneDefence[lane], MATCH_TUNING.contestExponent, 1)
  ) {
    maybeFoul(state, def, att, rand);
    maybeCounter(state, def, att, minute, k, rand);
    return;
  }

  // Offside — naik bila garis lawan tinggi / offside trap aktif.
  const offsideP =
    MATCH_TUNING.offsideBaseRate +
    (def.instructions.outOfPossession.defensiveLine === "Tinggi" ||
    def.instructions.outOfPossession.defensiveLine === "Sangat Tinggi"
      ? 0.015
      : 0) +
    (def.instructions.outOfPossession.offsideTrap ? 0.02 : 0);
  if (rand() < offsideP) {
    const striker = pickShooter(att, lane, rand);
    emit(state, "OFFSIDE", att.setup.id, {
      playerId: striker?.input.id,
      zone: shotZone("SHOT_INSIDE_BOX", lane, rand),
    });
    return;
  }

  // d. Buat peluang.
  const chance = createChance(state, att, def, lane, rand, false);
  if (!chance) {
    if (rand() < MATCH_TUNING.cornerFromFailedCreate) {
      resolveCorner(state, att, def, minute);
    }
    return;
  }

  // e. Selesaikan tembakan.
  resolveShot(state, att, def, chance, minute, rand, false);
}

function maybeCounter(
  state: MatchState,
  def: TeamState,
  att: TeamState,
  minute: number,
  k: number,
  rand: () => number,
): void {
  if (!def.instructions.inTransition.counterAttack) return;
  if (rand() > 0.35) return;
  const lane: Lane = weightedPick(
    (["left", "center", "right"] as Lane[]).map(
      (l) => [l, Math.max(1, def.aggregates.laneAttack[l])] as [Lane, number],
    ),
    rand,
  );
  const chance = createChance(state, def, att, lane, rand, true);
  if (chance) resolveShot(state, def, att, chance, minute, rand, false);
}

interface Chance {
  type: ChanceType;
  shooter: PlayerState;
  assister?: PlayerState;
  xgBase: number;
  zone: { x: number; y: number };
  zoneFrom: { x: number; y: number };
}

function createChance(
  state: MatchState,
  att: TeamState,
  def: TeamState,
  lane: Lane,
  rand: () => number,
  isCounter: boolean,
): Chance | null {
  const t = MATCH_TUNING;
  let pCreate = contest(
    att.aggregates.attack,
    def.aggregates.defence,
    t.createExponent,
    t.createOdds,
  );
  pCreate *= philosophyMultiplier(att.philosophy, def.philosophy);
  const weather = state.setup.weather ?? "clear";
  if (weather === "heavy-rain") pCreate *= 0.97;
  if (weather === "hot") pCreate *= 0.99;
  // Kandang/tandang (R3 §3.2: pengali λ kandang ~1,25, dibagi create & gol).
  if (!state.setup.neutralVenue) {
    pCreate *= isHomeTeam(state, att) ? t.homeCreateMult : t.awayCreateMult;
  }
  // Tempo: cepat = lebih banyak peluang, kualitas sedikit lebih rendah.
  const tempo = att.instructions.inPossession.tempo;
  if (tempo === "Lambat") pCreate *= 1.03;
  else if (tempo === "Cepat" || tempo === "Sangat Cepat") pCreate *= 0.97;
  // Garis tinggi lawan: ruang di belakang -> peluang counter lebih mudah.
  if (
    isCounter &&
    (def.instructions.outOfPossession.defensiveLine === "Tinggi" ||
      def.instructions.outOfPossession.defensiveLine === "Sangat Tinggi")
  ) {
    pCreate *= 1.05;
  }
  pCreate = clamp(pCreate, 0, 0.98);
  if (rand() > pCreate) return null;

  // Pilih jenis peluang.
  const weights: [ChanceType, number][] = CHANCE_WEIGHTS.map(([c, w]) => [c, w]);
  const ins = att.instructions.inPossession;
  const scale = (type: ChanceType, f: number) => {
    const e = weights.find(([c]) => c === type);
    if (e) e[1] *= f;
  };
  if (ins.workBallIntoBox) {
    scale("LONG_SHOT", 0.4);
    scale("BIG_CHANCE_CENTRAL", 1.5);
    scale("TAP_IN", 1.5);
  }
  if (ins.earlyCrosses) {
    scale("HEADER_CENTRAL", 1.6);
    scale("HEADER_FAR", 1.4);
  }
  if (ins.passingDirectness === "Langsung") {
    scale("LONG_SHOT", 1.3);
    scale("HEADER_CENTRAL", 1.2);
  }
  if (isCounter || att.instructions.inTransition.counterAttack) {
    scale("COUNTER_SHOT", isCounter ? 4 : 1.6);
  }
  const type = weightedPick(weights, rand);
  const shooter = pickShooter(att, lane, rand);
  if (!shooter) return null;
  const assister = pickAssister(att, shooter, rand);
  const zone = shotZone(type, lane, rand);
  const zoneFrom = {
    x: clamp(zone.x - 15 - rand() * 20, 20, 90),
    y: clamp(zone.y + (rand() - 0.5) * 30, 5, 95),
  };
  return { type, shooter, assister, xgBase: CHANCE_XG[type], zone, zoneFrom };
}

function shotZone(type: ChanceType, lane: Lane, rand: () => number): { x: number; y: number } {
  const yBase = lane === "left" ? 25 : lane === "right" ? 75 : 50;
  const y = clamp(yBase + (rand() - 0.5) * 20, 5, 95);
  switch (type) {
    case "TAP_IN":
      return { x: 93 + rand() * 4, y };
    case "ONE_ON_ONE":
    case "BIG_CHANCE_CENTRAL":
      return { x: 86 + rand() * 8, y: clamp(50 + (rand() - 0.5) * 24, 30, 70) };
    case "HEADER_CENTRAL":
    case "CUTBACK_SHOT":
    case "SHOT_INSIDE_BOX":
      return { x: 82 + rand() * 10, y };
    case "LONG_SHOT":
    case "FREE_KICK_DIRECT":
      return { x: 68 + rand() * 10, y };
    case "COUNTER_SHOT":
      return { x: 84 + rand() * 10, y };
    default:
      return { x: 80 + rand() * 12, y };
  }
}

function pickShooter(att: TeamState, lane: Lane, rand: () => number): PlayerState | undefined {
  const candidates = att.players.filter((p) => p.onPitch && p.input.position !== "GK");
  if (candidates.length === 0) return undefined;
  const items: [PlayerState, number][] = candidates.map((p) => {
    const fin = to20(getAttr(p.input.attributes, "finishing"));
    const pos = to20(getAttr(p.input.attributes, "positioning"));
    const pace = to20(getAttr(p.input.attributes, "pace"));
    const lineMult = p.input.position === "FW" ? 1.3 : p.input.position === "MF" ? 1.0 : 0.5;
    const laneBonus = laneOf(p.slot.x) === lane ? 1.3 : 1;
    // roleFit memengaruhi siapa yang dipilih menembak (T-07).
    const roleMult = roleFitFactorOf(p.roleFit);
    return [p, Math.max(0.5, (fin * 2 + pos + pace * 0.5) * lineMult * laneBonus * roleMult)];
  });
  return weightedPick(items, rand);
}

function pickAssister(att: TeamState, shooter: PlayerState, rand: () => number): PlayerState | undefined {
  const candidates = att.players.filter(
    (p) => p.onPitch && p.input.position !== "GK" && p !== shooter,
  );
  if (candidates.length === 0) return undefined;
  const items: [PlayerState, number][] = candidates.map((p) => {
    const pas = to20(getAttr(p.input.attributes, "passing"));
    const vis = to20(getAttr(p.input.attributes, "vision"));
    return [p, Math.max(0.5, pas + vis)];
  });
  return weightedPick(items, rand);
}

/* ------------------------------------------------------------------ */
/* Menyelesaikan tembakan (R3 §4.5)                                     */
/* ------------------------------------------------------------------ */

function resolveShot(
  state: MatchState,
  att: TeamState,
  def: TeamState,
  chance: Chance,
  minute: number,
  rand: () => number,
  isRebound: boolean,
): void {
  const t = MATCH_TUNING;
  const keeper = def.players.find((p) => p.onPitch && p.input.position === "GK");
  const keeperInput: MatchPlayerInput | undefined = keeper?.input;
  const gkF = keeperInput ? goalkeeperFactor(keeperInput) : 1.15;
  const weather = state.setup.weather ?? "clear";
  const wf = weatherFactors(weather, state.setup.pitch ?? "good");

  // Tekanan bek: makin kuat pertahanan lawan relatif terhadap serangan,
  // makin kecil probabilitas gol.
  const pressure = clamp(
    0.7 + 0.25 * (1 - contest(def.aggregates.defence, att.aggregates.attack, 1, 1)),
    0.7,
    0.95,
  );
  const finF = finishingFactor(chance.shooter.input);
  const roleF = roleFitFactorOf(chance.shooter.roleFit);
  let pGoal =
    chance.xgBase * finF * roleF * pressure * gkF * wf.finishing;
  if (weather === "windy" && chance.type === "LONG_SHOT") pGoal *= 0.85 * 1.05;
  if (weather === "heavy-rain" && chance.type === "SHOT_INSIDE_BOX") pGoal *= 1.03;
  if (!state.setup.neutralVenue) {
    pGoal *= isHomeTeam(state, att) ? t.homeGoalMult : t.awayGoalMult;
  }
  // Garis tinggi lawan: peluang counter sedikit lebih mematikan.
  if (chance.type === "COUNTER_SHOT") pGoal *= 1.02;
  pGoal = clamp(pGoal, 0.01, 0.95);

  // xG yang dicatat = probabilitas gol final (jangkar T-02).
  const xG = Math.round(pGoal * 1000) / 1000;
  const zone = chance.zone;
  const common = {
    playerId: chance.shooter.input.id,
    assistPlayerId: chance.assister?.input.id,
    keeperId: keeperInput?.id,
    xG,
    chanceType: chance.type,
    zone,
    zoneFrom: chance.zoneFrom,
    detail: {
      xGBase: chance.xgBase,
      finishingFactor: Math.round(finF * 100) / 100,
      gkFactor: Math.round(gkF * 100) / 100,
      pressure: Math.round(pressure * 100) / 100,
    },
  };

  if (rand() < pGoal) {
    state.score[isHomeTeam(state, att) ? 0 : 1] += 1;
    chance.shooter.goals += 1;
    if (chance.assister) chance.assister.assists += 1;
    shiftMomentum(state, att, 14);
    emit(state, "GOAL", att.setup.id, common);
    return;
  }

  // Bukan gol — tentukan outcome.
  const wSave = 0.42 * (2 - gkF);
  const outcome = weightedPick<string>(
    [
      ["SAVE", wSave],
      ["BLOCKED", 0.26],
      ["OFF_TARGET", 0.3],
      ["WOODWORK", 0.02],
    ],
    rand,
  );
  if (outcome === "SAVE") {
    if (keeper) keeper.saves += 1;
    shiftMomentum(state, def, 2);
    emit(state, "SAVE", att.setup.id, common);
    if (rand() < t.cornerFromSave) {
      resolveCorner(state, att, def, minute);
    } else if (!isRebound && rand() < t.reboundRate) {
      resolveRebound(state, att, def, chance, rand);
    }
  } else if (outcome === "BLOCKED") {
    emit(state, "BLOCKED", att.setup.id, common);
    if (!isRebound && rand() < t.reboundRate) {
      resolveRebound(state, att, def, chance, rand);
    }
  } else if (outcome === "WOODWORK") {
    shiftMomentum(state, att, 2);
    emit(state, "WOODWORK", att.setup.id, common);
  } else {
    emit(state, "OFF_TARGET", att.setup.id, common);
  }
}

function resolveRebound(
  state: MatchState,
  att: TeamState,
  def: TeamState,
  original: Chance,
  rand: () => number,
): void {
  const shooter = pickShooter(att, laneOf(original.zone.y), rand);
  if (!shooter) return;
  const chance: Chance = {
    type: "TAP_IN",
    shooter,
    xgBase: CHANCE_XG.TAP_IN,
    zone: { x: 93 + rand() * 4, y: original.zone.y },
    zoneFrom: original.zone,
  };
  resolveShot(state, att, def, chance, state.minute, rand, true);
}

function resolveCorner(
  state: MatchState,
  att: TeamState,
  def: TeamState,
  minute: number,
): void {
  // Salt unik per pemanggilan (jumlah event saat ini) agar dua corner di
  // menit yang sama tidak memakai stream RNG yang identik.
  const cornerRand = mulberry32(hash32(state.seed, minute, STREAM.CORNER, state.events.length));
  emit(state, "CORNER", att.setup.id, {
    zone: { x: 98, y: cornerRand() < 0.5 ? 5 : 95 },
  });
  // Kontes udara: sundulan penyerang vs pertahanan + kiper lawan.
  const winHeader = cornerRand() < contest(att.aggregates.attack, def.aggregates.defence, 1, 0.8);
  if (!winHeader) return;
  if (cornerRand() > MATCH_TUNING.cornerShotRate) return;
  const candidates = att.players.filter((p) => p.onPitch && p.input.position !== "GK");
  if (candidates.length === 0) return;
  const shooter = weightedPick(
    candidates.map((p) => {
      const head = to20(getAttr(p.input.attributes, "heading"));
      const jump = to20(getAttr(p.input.attributes, "jumping"));
      return [p, Math.max(0.5, head + jump)] as [PlayerState, number];
    }),
    cornerRand,
  );
  const type: ChanceType = cornerRand() < 0.6 ? "HEADER_CENTRAL" : "HEADER_FAR";
  const chance: Chance = {
    type,
    shooter,
    xgBase: CHANCE_XG[type],
    zone: { x: 90 + cornerRand() * 5, y: 40 + cornerRand() * 20 },
    zoneFrom: { x: 98, y: 5 },
  };
  resolveShot(state, att, def, chance, minute, cornerRand, false);
}

/* ------------------------------------------------------------------ */
/* Foul, kartu, cedera                                                  */
/* ------------------------------------------------------------------ */

function maybeFoul(
  state: MatchState,
  def: TeamState,
  att: TeamState,
  rand: () => number,
): void {
  let foulP = MATCH_TUNING.foulRate;
  if (def.instructions.outOfPossession.tackling === "Agresif") foulP *= 1.4;
  else if (def.instructions.outOfPossession.tackling === "Hati-hati") foulP *= 0.6;
  if (rand() > foulP) return;

  const candidates = def.players.filter((p) => p.onPitch && p.input.position !== "GK");
  if (candidates.length === 0) return;
  const fouler = weightedPick(
    candidates.map((p) => {
      const agg = to20(getAttr(p.input.attributes, "aggression"));
      const tack = to20(getAttr(p.input.attributes, "tackling"));
      return [p, Math.max(0.5, agg + tack)] as [PlayerState, number];
    }),
    rand,
  );
  emit(state, "FOUL", def.setup.id, { playerId: fouler.input.id });

  // Lokasi foul: di kotak (penalti — jarang, ~0,2/laga), di sepertiga
  // akhir (free kick), lainnya.
  const loc = rand();
  if (loc < 0.01) {
    emit(state, "PENALTY", att.setup.id, { playerId: fouler.input.id });
    const taker = pickPenaltyTaker(att, rand);
    if (taker) {
      const chance: Chance = {
        type: "PENALTY",
        shooter: taker,
        xgBase: CHANCE_XG.PENALTY,
        zone: { x: 94, y: 50 },
        zoneFrom: { x: 88, y: 50 },
      };
      resolveShot(state, att, def, chance, state.minute, rand, false);
    }
    return;
  }
  if (loc < 0.3) {
    emit(state, "FREE_KICK", att.setup.id, { playerId: fouler.input.id });
    if (rand() < 0.45) {
      const taker = pickSetPieceTaker(att, rand);
      if (taker) {
        const chance: Chance = {
          type: "FREE_KICK_DIRECT",
          shooter: taker,
          xgBase: CHANCE_XG.FREE_KICK_DIRECT,
          zone: { x: 78 + rand() * 8, y: 40 + rand() * 20 },
          zoneFrom: { x: 70, y: 50 },
        };
        resolveShot(state, att, def, chance, state.minute, rand, false);
      }
    }
  }

  // Kartu.
  const refMult =
    state.setup.refereeStrictness === "strict"
      ? 1.3
      : state.setup.refereeStrictness === "lenient"
        ? 0.7
        : 1;
  if (rand() < MATCH_TUNING.directRedPerFoul) {
    applyRedCard(state, def, fouler);
    return;
  }
  if (rand() < MATCH_TUNING.yellowPerFoul * refMult) {
    fouler.yellowCards += 1;
    if (fouler.yellowCards >= 2) {
      emit(state, "CARD_YELLOW", def.setup.id, {
        playerId: fouler.input.id,
        detail: { secondYellow: 1 },
      });
      applyRedCard(state, def, fouler);
    } else {
      emit(state, "CARD_YELLOW", def.setup.id, { playerId: fouler.input.id });
    }
  }
}

function applyRedCard(state: MatchState, team: TeamState, player: PlayerState): void {
  player.redCard = true;
  player.onPitch = false;
  team.redCards += 1;
  emit(state, "CARD_RED", team.setup.id, { playerId: player.input.id });
  // Kiper diusir: ganti dengan kiper cadangan bila ada & jatah masih ada.
  if (player.input.position === "GK") {
    const gkBench = team.bench.find((b) => b.input.position === "GK");
    const maxSubs = maxSubsFor(state);
    if (gkBench && team.subsUsed < maxSubs) {
      applySubstitution(state, team, player.input.id, gkBench.input.id, "RED_CARD_GK", true);
    }
  }
  recomputeTeam(state, team);
}

function pickPenaltyTaker(team: TeamState, rand: () => number): PlayerState | undefined {
  const candidates = team.players.filter((p) => p.onPitch && p.input.position !== "GK");
  if (candidates.length === 0) return undefined;
  return weightedPick(
    candidates.map((p) => {
      const fin = to20(getAttr(p.input.attributes, "finishing"));
      const comp = to20(getAttr(p.input.attributes, "composure"));
      const set = to20(getAttr(p.input.attributes, "setPieces"));
      return [p, Math.max(0.5, fin + comp + set)] as [PlayerState, number];
    }),
    rand,
  );
}

function pickSetPieceTaker(team: TeamState, rand: () => number): PlayerState | undefined {
  const candidates = team.players.filter((p) => p.onPitch && p.input.position !== "GK");
  if (candidates.length === 0) return undefined;
  return weightedPick(
    candidates.map((p) => {
      const set = to20(getAttr(p.input.attributes, "setPieces"));
      const pas = to20(getAttr(p.input.attributes, "passing"));
      return [p, Math.max(0.5, set * 2 + pas)] as [PlayerState, number];
    }),
    rand,
  );
}

/* ------------------------------------------------------------------ */
/* Intervensi: pergantian & ubah taktik (hanya memengaruhi masa depan)  */
/* ------------------------------------------------------------------ */

function maxSubsFor(state: MatchState): number {
  const base = state.setup.rules?.maxSubs ?? MATCH_TUNING.defaultMaxSubs;
  // +1 jatah pergantian bila extra time dimainkan (aturan kompetisi umum).
  return state.phase === "EXTRA_TIME_1" || state.phase === "EXTRA_TIME_2"
    ? base + 1
    : base;
}

function recomputeTeam(state: MatchState, team: TeamState): void {
  team.aggregates = computeAggregates(
    team,
    state.setup.weather ?? "clear",
    state.setup.pitch ?? "good",
    state.minute,
  );
}

function applySubstitution(
  state: MatchState,
  team: TeamState,
  outId: string,
  inId: string,
  reason: string,
  /** true bila pemain keluar sudah tidak di lapangan (cedera/kartu merah). */
  forceOut = false,
): boolean {
  const out = team.players.find((p) => p.input.id === outId && (forceOut || p.onPitch));
  const inIdx = team.bench.findIndex((p) => p.input.id === inId);
  if (!out || inIdx < 0) return false;
  if (team.subsUsed >= maxSubsFor(state)) return false;
  const sub = team.bench.splice(inIdx, 1)[0];
  out.onPitch = false;
  sub.onPitch = true;
  sub.slot = out.slot;
  sub.energy = sub.input.fitness ?? 90;
  sub.minutesPlayed = 0;
  team.players.push(sub);
  team.subsUsed += 1;
  recomputeTeam(state, team);
  emit(state, "SUBSTITUTION", team.setup.id, {
    playerId: sub.input.id,
    detail: { outPlayerId: outId, reason },
  });
  return true;
}

function applyPlannedInterventions(state: MatchState, minute: number): void {
  const setup = state.setup;
  for (const sub of setup.substitutions ?? []) {
    if (sub.minute !== minute) continue;
    const team = sub.teamId === state.home.setup.id ? state.home : state.away;
    applySubstitution(state, team, sub.outPlayerId, sub.inPlayerId, sub.reason ?? "PLANNED");
  }
  for (const change of setup.tacticChanges ?? []) {
    if (change.minute !== minute) continue;
    const team = change.teamId === state.home.setup.id ? state.home : state.away;
    if (change.philosophy) team.philosophy = change.philosophy;
    if (change.instructions) {
      team.instructions = {
        inPossession: { ...team.instructions.inPossession, ...(change.instructions.inPossession ?? {}) },
        inTransition: { ...team.instructions.inTransition, ...(change.instructions.inTransition ?? {}) },
        outOfPossession: { ...team.instructions.outOfPossession, ...(change.instructions.outOfPossession ?? {}) },
      };
    }
    recomputeTeam(state, team);
    emit(state, "TACTIC_CHANGE", team.setup.id, {
      detail: { philosophy: team.philosophy },
    });
  }
}

function applyInjuriesDue(state: MatchState, minute: number): void {
  for (const [idx, injury] of state.injuries) {
    if (injury.minute !== minute) continue;
    const team = idx < 11 ? state.home : state.away;
    const player = team.players[idx < 11 ? idx : idx - 11];
    if (!player || !player.onPitch || player.injured) continue;
    player.injured = true;
    emit(state, "INJURY", team.setup.id, {
      playerId: player.input.id,
      detail: { severity: injury.severity },
    });
    // Cedera memaksa keluar bila severity >= 3; bila ringan, lanjut dengan penalti.
    if (injury.severity >= 3) {
      player.injuredOut = true;
      const replacement = pickInjuryReplacement(team, player);
      if (replacement && team.subsUsed < maxSubsFor(state)) {
        applySubstitution(state, team, player.input.id, replacement.input.id, "INJURY");
      } else {
        // Tidak ada cadangan yang cocok: tim bermain dengan pemain seadanya.
        player.onPitch = false;
        recomputeTeam(state, team);
      }
    }
  }
}

function pickInjuryReplacement(team: TeamState, injured: PlayerState): PlayerState | undefined {
  if (team.bench.length === 0) return undefined;
  let best: PlayerState | undefined;
  let bestScore = -Infinity;
  for (const b of team.bench) {
    const sameLine = b.input.position === injured.input.position ? 10 : 0;
    const score = computeRoleFit(b.input.attributes, injured.input.role) * 100 + sameLine + b.input.overall * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Babak, extra time, adu penalti                                       */
/* ------------------------------------------------------------------ */

function playHalf(state: MatchState, startMinute: number, endMinute: number, stoppage: number): void {
  for (let m = startMinute; m <= endMinute + stoppage; m += 1) {
    tick(state, m);
  }
}

function playPenalties(state: MatchState): void {
  state.phase = "PENALTIES";
  state.minute = state.durationMinutes;
  emit(state, "PENALTY_SHOOTOUT_START", state.home.setup.id, {});
  const kicks: PenaltyShootoutResult["kicks"] = [];
  let homeGoals = 0;
  let awayGoals = 0;
  const takers = (team: TeamState): PlayerState[] => {
    const onPitch = team.players.filter((p) => p.onPitch && p.input.position !== "GK");
    return [...onPitch].sort((a, b) => {
      const scoreA = to20(getAttr(a.input.attributes, "setPieces")) + to20(getAttr(a.input.attributes, "finishing")) + to20(getAttr(a.input.attributes, "composure"));
      const scoreB = to20(getAttr(b.input.attributes, "setPieces")) + to20(getAttr(b.input.attributes, "finishing")) + to20(getAttr(b.input.attributes, "composure"));
      return scoreB - scoreA;
    });
  };
  const homeTakers = takers(state.home);
  const awayTakers = takers(state.away);
  const shoot = (team: TeamState, opp: TeamState, taker: PlayerState, round: number, idx: number): boolean => {
    const keeper = opp.players.find((p) => p.onPitch && p.input.position === "GK");
    const gkF = keeper ? goalkeeperFactor(keeper.input) : 1.15;
    const pGoal = clamp(0.77 * finishingFactor(taker.input) * gkF, 0.5, 0.9);
    const roll = rngFor(state.seed, 100 + round, STREAM.PENALTY, idx);
    const scored = roll < pGoal;
    const missedWide = !scored && rngFor(state.seed, 100 + round, STREAM.PENALTY, idx + 50) < 0.3;
    emit(state, scored ? "PENALTY_GOAL" : missedWide ? "PENALTY_MISSED" : "PENALTY_SAVED", team.setup.id, {
      playerId: taker.input.id,
      keeperId: keeper?.input.id,
      xG: Math.round(pGoal * 1000) / 1000,
      chanceType: "PENALTY",
      detail: { round },
    });
    kicks.push({ teamId: team.setup.id, playerId: taker.input.id, scored });
    return scored;
  };

  let round = 1;
  let decided = false;
  while (!decided && round <= 11) {
    const hTaker = homeTakers[(round - 1) % Math.max(1, homeTakers.length)];
    const aTaker = awayTakers[(round - 1) % Math.max(1, awayTakers.length)];
    if (hTaker && shoot(state.home, state.away, hTaker, round, round * 2)) homeGoals += 1;
    if (aTaker && shoot(state.away, state.home, aTaker, round, round * 2 + 1)) awayGoals += 1;
    // Setelah masing-masing menendang 5x, adu penalti selesai bila skor
    // berbeda; bila seri, lanjut sudden death per ronde.
    if (round >= 5 && homeGoals !== awayGoals) decided = true;
    round += 1;
  }
  state.penaltyShootout = {
    home: homeGoals,
    away: awayGoals,
    winner: homeGoals > awayGoals ? "home" : "away",
    kicks,
  };
}

/* ------------------------------------------------------------------ */
/* Lipatan statistik dari events[] (satu-satunya sumber kebenaran)      */
/* ------------------------------------------------------------------ */

const SHOT_TYPES: MatchEventType[] = ["GOAL", "SAVE", "BLOCKED", "OFF_TARGET", "WOODWORK"];
const ON_TARGET_TYPES: MatchEventType[] = ["GOAL", "SAVE", "WOODWORK"];

function emptyTeamStats(): TeamMatchStats {
  return {
    goals: 0,
    shots: 0,
    shotsOnTarget: 0,
    xG: 0,
    possessionPct: 50,
    passes: 0,
    passesCompleted: 0,
    passingAccuracy: 0,
    corners: 0,
    fouls: 0,
    offsides: 0,
    yellowCards: 0,
    redCards: 0,
    subsUsed: 0,
  };
}

/** Semua statistik dihitung dengan melipat `events[]` — bukan counter terpisah. */
export function foldEvents(events: MatchEvent[], homeId: string, awayId: string): MatchStats {
  const home = emptyTeamStats();
  const away = emptyTeamStats();
  const byId = (id: string) => (id === homeId ? home : id === awayId ? away : undefined);
  let seqHome = 0;
  let seqAway = 0;
  for (const ev of events) {
    const s = byId(ev.teamId);
    if (!s) continue;
    if (SHOT_TYPES.includes(ev.type)) {
      s.shots += 1;
      s.xG += ev.xG ?? 0;
      if (ON_TARGET_TYPES.includes(ev.type)) s.shotsOnTarget += 1;
      if (ev.type === "GOAL") s.goals += 1;
    }
    switch (ev.type) {
      case "CORNER":
        s.corners += 1;
        break;
      case "FOUL":
        s.fouls += 1;
        break;
      case "OFFSIDE":
        s.offsides += 1;
        break;
      case "CARD_YELLOW":
        s.yellowCards += 1;
        break;
      case "CARD_RED":
        s.redCards += 1;
        break;
      case "SUBSTITUTION":
        s.subsUsed += 1;
        break;
      case "POSSESSION": {
        const d = ev.detail ?? {};
        const won = typeof d.sequencesWon === "number" ? d.sequencesWon : 0;
        if (ev.teamId === homeId) seqHome += won;
        else seqAway += won;
        s.passes += typeof d.passes === "number" ? d.passes : 0;
        s.passesCompleted += typeof d.passesCompleted === "number" ? d.passesCompleted : 0;
        break;
      }
      default:
        break;
    }
  }
  const totalSeq = seqHome + seqAway;
  home.possessionPct = totalSeq > 0 ? Math.round((seqHome / totalSeq) * 1000) / 10 : 50;
  away.possessionPct = totalSeq > 0 ? Math.round((seqAway / totalSeq) * 1000) / 10 : 50;
  for (const s of [home, away]) {
    s.xG = Math.round(s.xG * 100) / 100;
    s.passingAccuracy =
      s.passes > 0 ? Math.round((s.passesCompleted / s.passes) * 1000) / 10 : 0;
  }
  return { home, away };
}

/* ------------------------------------------------------------------ */
/* Rating pemain pasca-laga (R3 §7) — output, bukan input engine.       */
/* ------------------------------------------------------------------ */

function hashPlayerSeed(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i += 1) {
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function computePlayerRatings(state: MatchState, stats: MatchStats): Record<string, number> {
  const all = [...state.home.players, ...state.away.players];
  const played = all.filter((p) => p.minutesPlayed > 0);
  if (played.length === 0) return {};
  const effOverall = (p: PlayerState) =>
    clamp(p.input.overall, 1, 99) * roleFitFactorOf(p.roleFit);
  const matchAvg = played.reduce((s, p) => s + effOverall(p), 0) / played.length;
  const homeWon = state.score[0] > state.score[1];
  const awayWon = state.score[1] > state.score[0];
  const ratings: Record<string, number> = {};
  for (const p of played) {
    const isHome = state.home.players.includes(p);
    const oppScore = isHome ? state.score[1] : state.score[0];
    let r = 6.0 + 0.7 * ((effOverall(p) - matchAvg) / 20);
    r += p.goals * 0.9 + p.assists * 0.6;
    if (p.input.position === "GK") {
      if (oppScore === 0) r += 0.8;
      r += Math.min(p.saves * 0.15, 0.6);
    } else if (p.input.position === "DF") {
      if (oppScore === 0) r += 0.6;
    }
    r -= p.yellowCards * 0.3;
    if (p.redCard) r -= 1.0;
    if (isHome ? homeWon : awayWon) r += 0.4;
    else if (isHome ? awayWon : homeWon) r -= 0.2;
    if (p.input.position === "MF") {
      const poss = isHome ? stats.home.possessionPct : stats.away.possessionPct;
      if (poss > 55) r += 0.3;
      else if (poss < 45) r -= 0.2;
    }
    if (p.minutesPlayed < 30) r -= 0.3;
    else if (p.minutesPlayed < 75) r -= 0.2;
    // Ayunan konsistensi deterministik dari ID pemain (±0,3).
    r += (hashPlayerSeed(p.input.id) / 4294967296 - 0.5) * 0.6;
    ratings[p.input.id] = Math.round(clamp(r, 1, 10) * 10) / 10;
  }
  return ratings;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                          */
/* ------------------------------------------------------------------ */

function finalize(state: MatchState): MatchResult {
  const stats = foldEvents(state.events, state.home.setup.id, state.away.setup.id);
  const playerRatings = computePlayerRatings(state, stats);
  const winner =
    state.score[0] > state.score[1]
      ? "home"
      : state.score[1] > state.score[0]
        ? "away"
        : state.penaltyShootout
          ? state.penaltyShootout.winner
          : "draw";
  return {
    events: state.events,
    stats,
    playerRatings,
    score: [state.score[0], state.score[1]],
    winner,
    ...(state.penaltyShootout ? { penaltyShootout: state.penaltyShootout } : {}),
    seed: state.seed,
    engineVersion: ENGINE_VERSION,
    durationMinutes: state.durationMinutes,
  };
}

/**
 * Simulasikan satu pertandingan penuh secara deterministik.
 *
 * @param setup snapshot kedua tim + kondisi laga (tidak dimutasi).
 * @param seed bilangan bulat 32-bit per pertandingan.
 */
export function simulateMatch(setup: MatchSetup, seed: number): MatchResult {
  const state = prepareMatch(setup, seed);
  emit(state, "KICK_OFF", state.home.setup.id, {});

  state.phase = "FIRST_HALF";
  playHalf(state, 1, 45, state.stoppageFirstHalf);
  emit(state, "HALF_TIME", state.home.setup.id, {});
  // Half-time: pemulihan energi + efek team talk 15 menit berikutnya.
  for (const team of [state.home, state.away]) {
    for (const p of team.players) {
      if (p.onPitch) p.energy = clamp(p.energy + MATCH_TUNING.halfTimeRecovery, 0, 100);
    }
    team.talkBoostUntil = 60;
  }
  state.phase = "SECOND_HALF";
  playHalf(state, 46, 90, state.stoppageSecondHalf);
  state.durationMinutes = 90 + state.stoppageSecondHalf;

  const drawn = state.score[0] === state.score[1];
  if (drawn && setup.rules?.extraTime) {
    emit(state, "EXTRA_TIME_START", state.home.setup.id, {});
    state.phase = "EXTRA_TIME_1";
    playHalf(state, 91, 105, state.stoppageExtra1);
    state.phase = "EXTRA_TIME_2";
    playHalf(state, 106, 120, state.stoppageExtra2);
    state.durationMinutes = 120 + state.stoppageExtra2;
  }
  if (state.score[0] === state.score[1] && setup.rules?.penalties) {
    playPenalties(state);
  }
  state.minute = state.durationMinutes;
  emit(state, "FULL_TIME", state.home.setup.id, {});
  return finalize(state);
}
