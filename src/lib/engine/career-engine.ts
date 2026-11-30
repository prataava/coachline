// COACHLINE — career engine (Impl-2).
// Logika kontrak + karier awal. Semua angka di sini adalah MEKANIK GAME
// (bukan data resmi): gaji dihitung dari reputasi klub + lisensi pelatih,
// target dewan dari reputasi klub. Lihat R1 untuk jenjang lisensi UEFA
// (C 60 jam → B 120 → A 180 → Pro 360) dan R4 untuk struktur wizard.

import type {
  CareerState,
  Club,
  Contract,
  Formation,
  LicenseLevel,
  Manager,
  Tactic,
  TeamInstructions,
  TrainingSchedule,
} from "@/lib/data/types";

/** Pengali gaji menurut lisensi (UEFA Coaching Convention, R1). */
export const LICENSE_SALARY_MULTIPLIER: Record<LicenseLevel, number> = {
  "Tanpa Lisensi": 0.7,
  "Lisensi C": 0.85,
  "Lisensi B": 1.0,
  "Lisensi A": 1.25,
  "Lisensi Pro": 1.6,
};

/** Poin reputasi awal menurut lisensi. */
export const LICENSE_REPUTATION: Record<LicenseLevel, number> = {
  "Tanpa Lisensi": 20,
  "Lisensi C": 35,
  "Lisensi B": 50,
  "Lisensi A": 65,
  "Lisensi Pro": 80,
};

/** Bonus reputasi menurut pengalaman melatih. */
export const EXPERIENCE_REPUTATION: Record<string, number> = {
  "Tanpa Pengalaman": 0,
  "Akademi / Amatir": 5,
  "Asisten Pelatih Profesional": 8,
  "Pelatih Divisi Bawah": 10,
  "Pelatih Liga Utama": 15,
  "Pelatih Tim Nasional": 18,
};

/** Reputasi awal pelatih (10–95), dihitung dari lisensi + pengalaman. */
export function reputationFromLicenseAndExperience(
  license: LicenseLevel,
  experience: string,
): number {
  const base = LICENSE_REPUTATION[license] ?? 20;
  const bonus = EXPERIENCE_REPUTATION[experience] ?? 0;
  return Math.min(95, Math.max(10, base + bonus));
}

/** Target liga dewan berdasarkan reputasi klub (mekanik game). */
export function boardTargetFor(club: Club): string {
  const r = club.reputation;
  if (r >= 85) return "Juara liga";
  if (r >= 70) return "Finis 4 besar (lolos Liga Champions)";
  if (r >= 55) return "Lolos kompetisi Eropa (finis 5–7 besar)";
  if (r >= 40) return "Papan tengah (finis posisi 8–12)";
  return "Hindari degradasi";
}

function cupTargetFor(club: Club): string {
  const r = club.reputation;
  if (r >= 85) return "Juara piala domestik";
  if (r >= 70) return "Semifinal piala domestik";
  if (r >= 55) return "Perempat final piala domestik";
  if (r >= 40) return "Babak 16 besar piala domestik";
  return "Lolos 2 putaran pertama piala domestik";
}

function youthTargetFor(club: Club): string {
  const r = club.reputation;
  if (r >= 70)
    return "Promosikan 2 pemain akademi ke tim utama musim ini";
  if (r >= 40)
    return "Beri menit bermain kepada 2 pemain muda (U-21) musim ini";
  return "Beri menit bermain kepada 1 pemain muda akademi musim ini";
}

function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/**
 * Kontrak pelatih untuk sebuah klub. Gaji naik seiring reputasi klub dan
 * lisensi pelatih; bonus juara = 25% gaji tahunan, bonus target liga = 10%.
 */
export function generateContract(
  club: Club,
  manager: Manager,
  durationYears = 2,
): Contract {
  const duration = Math.min(3, Math.max(1, Math.round(durationYears)));
  const base = 20000 + club.reputation * 1800;
  const multiplier = LICENSE_SALARY_MULTIPLIER[manager.license] ?? 1.0;
  const salaryPerYear = Math.round((base * multiplier) / 1000) * 1000;
  const leagueTarget = boardTargetFor(club);
  return {
    clubId: club.id,
    salaryPerYear,
    durationYears: duration,
    leagueTarget,
    cupTarget: cupTargetFor(club),
    youthTarget: youthTargetFor(club),
    bonus: `Bonus ${leagueTarget.toLowerCase()}: ${formatEur(
      salaryPerYear * 0.1,
    )}; bonus juara liga: ${formatEur(salaryPerYear * 0.25)}.`,
    releaseClause: `Klausul pemutusan: kompensasi ${formatEur(
      salaryPerYear / 2,
    )} (6 bulan gaji) bila dewan memecat sebelum kontrak berakhir.`,
  };
}

/** Formasi default 4-3-3 (11 slot, koordinat 0–100). */
export function defaultFormation433(): Formation {
  return {
    id: "4-3-3",
    name: "4-3-3",
    slots: [
      { x: 50, y: 6, position: "GK", detail: "GK" },
      { x: 15, y: 28, position: "DF", detail: "LB" },
      { x: 38, y: 24, position: "DF", detail: "CB" },
      { x: 62, y: 24, position: "DF", detail: "CB" },
      { x: 85, y: 28, position: "DF", detail: "RB" },
      { x: 28, y: 52, position: "MF", detail: "CM" },
      { x: 50, y: 46, position: "MF", detail: "CDM" },
      { x: 72, y: 52, position: "MF", detail: "CM" },
      { x: 18, y: 76, position: "FW", detail: "LW" },
      { x: 50, y: 82, position: "FW", detail: "ST" },
      { x: 82, y: 76, position: "FW", detail: "RW" },
    ],
  };
}

export function defaultTeamInstructions(): TeamInstructions {
  return {
    inPossession: {
      width: "Sedang",
      tempo: "Sedang",
      passingDirectness: "Campuran",
      buildUp: "Dari Belakang",
      workBallIntoBox: false,
      earlyCrosses: false,
    },
    inTransition: {
      counterPress: true,
      counterAttack: true,
      regroup: false,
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

export function defaultTactic(): Tactic {
  return {
    id: "taktik-433",
    name: "4-3-3 Standar",
    formationId: "4-3-3",
    roles: {
      0: "Sweeper Keeper",
      1: "Full Back",
      2: "Central Defender",
      3: "Central Defender",
      4: "Full Back",
      5: "Box to Box Midfielder",
      6: "Deep Lying Playmaker",
      7: "Box to Box Midfielder",
      8: "Inside Forward",
      9: "Advanced Forward",
      10: "Winger",
    },
    individualInstructions: {},
    teamInstructions: defaultTeamInstructions(),
  };
}

/**
 * Jadwal latihan mingguan default (Spek §7):
 * Senin Recovery, Selasa Taktik, Rabu Teknik, Kamis Persiapan Laga,
 * Jumat Set Piece, Sabtu Matchday, Minggu Recovery & Evaluasi.
 */
export function defaultTrainingSchedule(): TrainingSchedule {
  return {
    Senin: [
      {
        id: "senin-recovery",
        category: "recovery",
        focus: "Recovery",
        intensity: 1,
        durationMin: 45,
      },
    ],
    Selasa: [
      {
        id: "selasa-taktik",
        category: "tactical",
        focus: "Pengembangan Taktik",
        intensity: 2,
        durationMin: 90,
      },
    ],
    Rabu: [
      {
        id: "rabu-teknik",
        category: "technical",
        focus: "Latihan Teknik",
        intensity: 2,
        durationMin: 90,
      },
    ],
    Kamis: [
      {
        id: "kamis-persiapan",
        category: "tactical",
        focus: "Persiapan Laga",
        intensity: 2,
        durationMin: 75,
      },
    ],
    Jumat: [
      {
        id: "jumat-setpiece",
        category: "specialized",
        focus: "Latihan Set Piece",
        intensity: 1,
        durationMin: 60,
      },
    ],
    Sabtu: [
      {
        id: "sabtu-matchday",
        category: "tactical",
        focus: "Matchday",
        intensity: 2,
        durationMin: 90,
      },
    ],
    Minggu: [
      {
        id: "minggu-recovery",
        category: "recovery",
        focus: "Recovery & Evaluasi",
        intensity: 1,
        durationMin: 45,
      },
    ],
  };
}

/** CareerState awal setelah kontrak ditandatangani. */
export function initialCareer(
  manager: Manager,
  contract: Contract,
): CareerState {
  const lineup: Record<number, string | null> = {};
  for (let i = 0; i < 11; i++) lineup[i] = null;
  const tactic = defaultTactic();
  return {
    manager,
    contract,
    season: "2026/27",
    lineup,
    bench: [],
    tactics: [tactic],
    activeTacticId: tactic.id,
    trainingSchedule: defaultTrainingSchedule(),
    playerDevelopment: {},
    week: 1,
    log: [
      {
        week: 1,
        text: `${manager.name} resmi menandatangani kontrak ${contract.durationYears} tahun. Target dewan: ${contract.leagueTarget}.`,
      },
    ],
  };
}
