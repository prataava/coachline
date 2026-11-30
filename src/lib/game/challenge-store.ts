// COACHLINE Phase 3 — Challenge Mode store (CHALLENGE-TRAINING).
//
// Skenario challenge yang BISA DIMAINKAN: tiap skenario memakai klub +
// skuad NYATA dari database 2026/27 (7.977 pemain / 250 klub / 13 liga),
// kondisi awal yang transparan, objectives terukur, dan evaluasi
// menang/kalah dari hasil SIMULASI pertandingan deterministik memakai
// match engine Phase 1 (simulateMatch — cepat, ~23 ms/laga, bukan laga
// 3D penuh). BUKAN hasil Quick Match yang dimainkan user: challenge
// dimainkan dengan menekan "Mainkan Pekan Berikutnya" dan tiap pekan
// disimulasikan engine — jadi hasilnya berasal dari engine, bukan dari
// angka acak.
//
// Model musim: klasemen awal = 28 pekan sudah dimainkan (dihasilkan
// deterministik dari seed + kekuatan skuad, DILABELI SIMULASI di UI),
// lalu challenge memainkan pekan-pekan sisa (8–10 pekan) round-robin.
// Semua fungsi simulasi di sini MURNI (kecuali yang eksplisit baca/tulis
// localStorage) agar bisa diuji.
//
// Aturan jujur: atribut pemain 1–99 adalah ESTIMASI GAME, bukan data
// resmi. Hasil liga lain & klasemen awal adalah SIMULASI mesin game,
// bukan hasil nyata. Key BARU "coachline:game:challenge:*" — JANGAN
// menimpa key lama.

import {
  FORMATIONS,
  simulateMatch,
  type MatchPlayerInput,
  type MatchResult,
  type TeamSetup,
} from "@/lib/engine/match-engine";
import { autoPickLineupForFormations } from "@/lib/play/lineup";
import type { Club, Player, PlayerAttributes } from "@/lib/data/types";
import { hashString, seededRandom } from "./career-store";

// ---------------------------------------------------------------------------
// Skenario
// ---------------------------------------------------------------------------

export type ChallengeScenarioId =
  | "avoid-relegation"
  | "injury-crisis"
  | "win-league"
  | "underdog-champion"
  | "financial-crisis"
  | "clean-sheet-streak"
  | "top-scorer-race"
  | "comeback";

export type ObjectiveKind =
  | "position-max"
  | "wins-min"
  | "goals-min"
  | "balance-min"
  | "u21goals-min"
  | "clean-sheets-min"
  | "player-goals-min";

export interface ObjectiveDef {
  id: string;
  text: string;
  kind: ObjectiveKind;
  target: number;
}

export interface ChallengeScenarioMeta {
  id: ChallengeScenarioId;
  title: string;
  tagline: string;
  desc: string;
  difficulty: "Mudah" | "Normal" | "Sulit" | "Legendaris";
  /** Jumlah pekan sisa yang dimainkan. */
  rounds: number;
  /** Aturan pemilihan klub (data nyata) — ditampilkan transparan di UI. */
  clubRule: string;
  initialConditions: string[];
  objectives: ObjectiveDef[];
}

export const CHALLENGE_SCENARIOS: ChallengeScenarioMeta[] = [
  {
    id: "avoid-relegation",
    title: "Avoid Relegation",
    tagline: "Selamat dari degradasi di 10 pekan terakhir.",
    desc: "Kamu mengambil alih juru kunci liga dengan 10 pekan tersisa. Timmu terpaut 2 poin dari zona aman. Setiap poin berarti — kalahkan rival langsungmu dan bertahanlah di kasta ini.",
    difficulty: "Sulit",
    rounds: 10,
    clubRule:
      "Klub dengan reputasi terendah di liga yang dipilih (juru kunci).",
    initialConditions: [
      "Klasemen awal (28 pekan, SIMULASI): peringkat 18, terpaut 2 poin dari peringkat 17.",
      "Skuad penuh dari database nyata musim 2026/27 — tanpa pemain tambahan.",
      "10 pekan sisa dimainkan round-robin melawan klub liga yang sama.",
    ],
    objectives: [
      {
        id: "survive",
        text: "Finis di peringkat 17 ke atas (di luar zona degradasi)",
        kind: "position-max",
        target: 17,
      },
    ],
  },
  {
    id: "injury-crisis",
    title: "Injury Crisis",
    tagline: "Lima pemain terbaik cedera — menangkan laga dengan pemain muda & cadangan.",
    desc: "Badai cedera menghantam skuadmu: 5 pemain dengan overall tertinggi absen sepanjang challenge. Turunkan pemain muda dan cadangan, dan buktikan kedalaman skuadmu cukup untuk 8 pekan.",
    difficulty: "Sulit",
    rounds: 8,
    clubRule:
      "Klub papan tengah di liga yang dipilih (reputasi paling dekat median).",
    initialConditions: [
      "5 pemain dengan overall tertinggi CEDERA dan tidak bisa dimainkan selama challenge (nama mereka terdaftar transparan di hub).",
      "Cedera baru bisa muncul dari event pertandingan (engine) — pemain yang cedera di laga ikut absen.",
      "Klasemen awal (28 pekan, SIMULASI): peringkat 10.",
      "Starting XI dipilih otomatis dari pemain yang fit — pemain muda & cadangan mendapat menit bermain.",
    ],
    objectives: [
      {
        id: "wins",
        text: "Menangkan minimal 3 dari 8 laga",
        kind: "wins-min",
        target: 3,
      },
      {
        id: "goals",
        text: "Cetak minimal 8 gol dalam 8 laga",
        kind: "goals-min",
        target: 8,
      },
    ],
  },
  {
    id: "win-league",
    title: "Win the League",
    tagline: "Ke pacuan gelar di 10 pekan terakhir — finis di puncak.",
    desc: "Kamu melatih tim terkuat di liga. Dengan 10 pekan tersisa kamu duduk di peringkat 2, terpaut 3 poin dari pemuncak. Menangkan laga-lagamu — dan berharap sang pemuncak terpeleset.",
    difficulty: "Normal",
    rounds: 10,
    clubRule:
      "Klub dengan reputasi tertinggi di liga yang dipilih.",
    initialConditions: [
      "Klasemen awal (28 pekan, SIMULASI): peringkat 2, terpaut 3 poin dari pemuncak klasemen.",
      "Skuad penuh dari database nyata musim 2026/27.",
      "10 pekan sisa dimainkan round-robin melawan klub liga yang sama.",
    ],
    objectives: [
      {
        id: "champions",
        text: "Finis di peringkat 1 (juara liga)",
        kind: "position-max",
        target: 1,
      },
    ],
  },
  {
    id: "underdog-champion",
    title: "Underdog Champion",
    tagline: "Klub kecil, mimpi besar — menangkan liga melawan segala prediksi.",
    desc: "Tim kecil dengan anggaran pas-pasan duduk di peringkat 3, terpaut 5 poin dari puncak. Skuadmu sedang dalam momentum panas (moral & ketajaman dinaikkan — efek transparan 'tim sedang panas'). Bisakah dongeng ini berakhir dengan trofi?",
    difficulty: "Legendaris",
    rounds: 10,
    clubRule:
      "Klub dengan reputasi terendah di liga yang dipilih.",
    initialConditions: [
      "Klasemen awal (28 pekan, SIMULASI): peringkat 3, terpaut 5 poin dari pemuncak klasemen.",
      "Efek momentum (transparan, mekanik game): moral +25 dan ketajaman +20 untuk seluruh skuad selama challenge.",
      "Skuad penuh dari database nyata musim 2026/27.",
    ],
    objectives: [
      {
        id: "champions",
        text: "Finis di peringkat 1 (juara liga) sebagai tim underdog",
        kind: "position-max",
        target: 1,
      },
    ],
  },
  {
    id: "financial-crisis",
    title: "Financial Crisis",
    tagline: "Anggaran nol — jual bintangmu, mainkan akademi, dan tetap kompetitif.",
    desc: "Kas klub kering. Demi bertahan, pemain termahalmu TERJUAL di awal challenge dan dananya masuk kas klub. Dua pemain akademi (U21, estimasi game) dipromosikan ke skuad utama. Buktikan tim ini tetap bisa bersaing tanpa belanja.",
    difficulty: "Sulit",
    rounds: 10,
    clubRule:
      "Klub dengan kondisi keuangan terendah di liga yang dipilih.",
    initialConditions: [
      "Pemain dengan nilai pasar tertinggi DIJUAL di awal challenge (nama + nilai tertera transparan) — dananya masuk kas klub.",
      "Anggaran transfer €0 — tidak ada pembelian selama challenge.",
      "2 pemain akademi U21 (estimasi game, BUKAN pemain nyata) dipromosikan ke skuad utama.",
      "Klasemen awal (28 pekan, SIMULASI): peringkat 12.",
    ],
    objectives: [
      {
        id: "top10",
        text: "Finis di peringkat 10 ke atas",
        kind: "position-max",
        target: 10,
      },
      {
        id: "balance",
        text: "Kas klub minimal €15 jt di akhir challenge",
        kind: "balance-min",
        target: 15_000_000,
      },
      {
        id: "u21goals",
        text: "Pemain U21 mencetak minimal 3 gol",
        kind: "u21goals-min",
        target: 3,
      },
    ],
  },
  {
    id: "clean-sheet-streak",
    title: "Clean Sheet Streak",
    tagline: "Delapan pekan tanpa kebobolan — benteng pertahananmu diuji.",
    desc: "Kamu mengambil alih tim papan tengah dengan pertahanan yang rapuh. Tugasmu: jaga gawang tetap perawan. Setiap clean sheet membawa poin, dan empat clean sheet dalam delapan laga berarti pertahananmu sudah berubah.",
    difficulty: "Normal",
    rounds: 8,
    clubRule:
      "Klub papan tengah di liga yang dipilih (reputasi paling dekat median).",
    initialConditions: [
      "Klasemen awal (28 pekan, SIMULASI): peringkat 10.",
      "Skuad penuh dari database nyata musim 2026/27 — tanpa pemain tambahan.",
      "8 pekan sisa dimainkan round-robin melawan klub liga yang sama.",
    ],
    objectives: [
      {
        id: "cleansheets",
        text: "Raih minimal 4 clean sheet dalam 8 laga",
        kind: "clean-sheets-min",
        target: 4,
      },
      {
        id: "wins",
        text: "Menangkan minimal 3 dari 8 laga",
        kind: "wins-min",
        target: 3,
      },
    ],
  },
  {
    id: "top-scorer-race",
    title: "Top Scorer Race",
    tagline: "Striker utamamu memburu gelar top scorer — layani dia dengan gol.",
    desc: "Striker terbaik klubmu sedang dalam perburuan gelar top scorer. Sepuluh pekan tersisa: buat dia mencetak gol demi gol, dan pastikan tim tetap menang selagi dia bersinar.",
    difficulty: "Sulit",
    rounds: 10,
    clubRule:
      "Klub papan tengah di liga yang dipilih (reputasi paling dekat median).",
    initialConditions: [
      "Striker target = penyerang (FW) dengan Finishing tertinggi di skuad klub — namanya tertera transparan di detail skenario & hub.",
      "Klasemen awal (28 pekan, SIMULASI): peringkat 8.",
      "Skuad penuh dari database nyata musim 2026/27.",
    ],
    objectives: [
      {
        id: "strikergoals",
        text: "Striker target mencetak minimal 6 gol dalam 10 laga",
        kind: "player-goals-min",
        target: 6,
      },
      {
        id: "wins",
        text: "Menangkan minimal 4 dari 10 laga",
        kind: "wins-min",
        target: 4,
      },
    ],
  },
  {
    id: "comeback",
    title: "Comeback",
    tagline: "Dari papan bawah ke zona Eropa — bangkit di 10 pekan terakhir.",
    desc: "Musimmu nyaris hancur: tim duduk di peringkat 14 dengan 10 pekan tersisa. Tapi jarak ke zona Eropa hanya 6 poin. Menangkan laga demi laga dan selesaikan dongeng kebangkitan ini di enam besar.",
    difficulty: "Sulit",
    rounds: 10,
    clubRule:
      "Klub reputasi kedua terendah di liga yang dipilih.",
    initialConditions: [
      "Klasemen awal (28 pekan, SIMULASI): peringkat 14.",
      "Skuad penuh dari database nyata musim 2026/27 — tanpa pemain tambahan.",
      "10 pekan sisa dimainkan round-robin melawan klub liga yang sama.",
    ],
    objectives: [
      {
        id: "topeurope",
        text: "Finis di peringkat 6 ke atas (zona Eropa)",
        kind: "position-max",
        target: 6,
      },
    ],
  },
];

export function getScenarioMeta(
  id: ChallengeScenarioId,
): ChallengeScenarioMeta {
  const meta = CHALLENGE_SCENARIOS.find((s) => s.id === id);
  if (!meta) throw new Error(`Skenario challenge tidak dikenal: ${id}`);
  return meta;
}

/** Skenario yang BELUM bisa dimainkan — tampil jujur sebagai "Segera Hadir". */
export interface ComingSoonScenario {
  id: string;
  title: string;
  tagline: string;
  /** Alasan jujur kenapa belum bisa dimainkan (data/sistem yang belum ada). */
  reason: string;
}

export const COMING_SOON_SCENARIOS: ComingSoonScenario[] = [
  {
    id: "world-cup",
    title: "World Cup Challenge",
    tagline: "Bawa tim nasional menjuarai Piala Dunia.",
    reason:
      "Data tim nasional lengkap belum tersedia — database baru berisi 13 liga klub. Tanpa skuad timnas nyata, skenario ini tidak bisa dimainkan dengan jujur.",
  },
  {
    id: "youth-team",
    title: "Build a Youth Team",
    tagline: "Bangun tim dari akademi hingga juara.",
    reason:
      "Sistem akademi & intake pemain muda (rekrutmen, perkembangan tahunan, promosi) belum ada di game. Skenario ini butuh sistem itu dulu.",
  },
  {
    id: "unemployed-to-legend",
    title: "Unemployed to Legend",
    tagline: "Dari tanpa klub hingga legenda manajer.",
    reason:
      "Butuh sistem tawaran pekerjaan & reputasi manajer lintas musim yang terhubung ke Challenge. Sebagian ada di Manager Career, belum terhubung ke mode ini.",
  },
  {
    id: "derby",
    title: "Derby Challenge",
    tagline: "Menangkan semua laga derby musim ini.",
    reason:
      "Data rival & jadwal derby nyata baru sebagian terisi di database (field rival klub belum lengkap untuk semua klub). Jadwal derby tidak bisa disusun dengan jujur.",
  },
  {
    id: "custom",
    title: "Custom Challenge",
    tagline: "Racik skenariomu sendiri.",
    reason:
      "Editor skenario (pilih klub, kondisi awal, objectives, durasi) belum dibangun.",
  },
];

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export const PLAYED_BEFORE = 28;

/** Kekuatan skuad: rata-rata overall 11 pemain terbaik (estimasi game). */
export function squadStrength(squad: Player[]): number {
  if (squad.length === 0) return 65;
  const top = [...squad]
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 11);
  return top.reduce((sum, p) => sum + p.overall, 0) / top.length;
}

// ---------------------------------------------------------------------------
// Pemilihan klub per skenario (murni, dari data nyata Club[])
// ---------------------------------------------------------------------------

export function pickScenarioClub(
  scenarioId: ChallengeScenarioId,
  clubs: Club[],
): Club | null {
  if (clubs.length === 0) return null;
  const sorted = [...clubs];
  switch (scenarioId) {
    case "avoid-relegation":
    case "underdog-champion":
      sorted.sort(
        (a, b) =>
          a.reputation - b.reputation || a.name.localeCompare(b.name),
      );
      return sorted[0];
    case "win-league":
      sorted.sort(
        (a, b) =>
          b.reputation - a.reputation || a.name.localeCompare(b.name),
      );
      return sorted[0];
    case "injury-crisis":
    case "clean-sheet-streak":
    case "top-scorer-race": {
      const byRep = [...clubs].sort((a, b) => a.reputation - b.reputation);
      return byRep[Math.floor(byRep.length / 2)];
    }
    case "comeback": {
      const byRep = [...clubs].sort(
        (a, b) =>
          a.reputation - b.reputation || a.name.localeCompare(b.name),
      );
      return byRep[1] ?? byRep[0] ?? null;
    }
    case "financial-crisis":
      sorted.sort(
        (a, b) =>
          a.finances - b.finances ||
          a.reputation - b.reputation ||
          a.name.localeCompare(b.name),
      );
      return sorted[0];
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Klasemen awal (28 pekan, SIMULASI deterministik)
// ---------------------------------------------------------------------------

export interface LeagueTableRow {
  clubId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

function pointsOf(row: LeagueTableRow): number {
  return row.won * 3 + row.drawn;
}

/**
 * Atur poin satu baris klasemen ke target PERSIS (bila dalam jangkauan
 * 0..3×played) dengan menggeser W/D/L — jumlah laga tetap 28.
 * Turun: menang→kalah (−3), lalu seri→kalah (−1). Naik: kalah→menang
 * (+3) / seri→menang (+2) / kalah→seri (+1) sesuai sisa — tanpa
 * overshoot. Versi lama hanya menggeser menang/kalah (±3) sehingga
 * target sering meleset 1–2 poin dan posisi skenario bergeser.
 */
export function setRowPoints(row: LeagueTableRow, targetPoints: number): void {
  const maxPoints = row.played * 3;
  const target = clamp(targetPoints, 0, maxPoints);
  const wonBefore = row.won;
  while (pointsOf(row) > target && row.won > 0) {
    row.won -= 1;
    row.lost += 1;
  }
  while (pointsOf(row) > target && row.drawn > 0) {
    row.drawn -= 1;
    row.lost += 1;
  }
  while (pointsOf(row) < target) {
    if (row.lost > 0 && pointsOf(row) + 3 <= target) {
      row.won += 1;
      row.lost -= 1;
    } else if (row.drawn > 0 && pointsOf(row) + 2 <= target) {
      row.won += 1;
      row.drawn -= 1;
    } else if (row.lost > 0) {
      row.drawn += 1;
      row.lost -= 1;
    } else {
      break;
    }
  }
  const wonDelta = row.won - wonBefore;
  row.points = pointsOf(row);
  // Selisih gol menyesuaikan kasar dengan perubahan menang/kalah.
  row.goalsFor = Math.max(0, row.goalsFor + wonDelta);
}

export function sortTable(rows: LeagueTableRow[]): LeagueTableRow[] {
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.name.localeCompare(b.name),
  );
}

export function tablePosition(
  rows: LeagueTableRow[],
  clubId: string,
): number {
  const sorted = sortTable(rows);
  const idx = sorted.findIndex((r) => r.clubId === clubId);
  return idx >= 0 ? idx + 1 : -1;
}

/**
 * Klasemen awal 28 pekan: poin tiap klub dari kekuatan skuad (estimasi
 * game) + noise deterministik dari seed. Lalu klub user dipaksa ke posisi
 * skenario (tukar baris + sesuaikan selisih poin) — SEMUA angka tetap
 * konsisten (W+D+L = 28, poin = 3W+D).
 */
export function buildInitialTable(
  clubs: Club[],
  squads: Record<string, Player[]>,
  seed: number,
  userClubId: string,
  targetPosition: number,
  targetGapToLeader: number | null,
): LeagueTableRow[] {
  const rows: LeagueTableRow[] = clubs.map((club) => {
    const strength = squadStrength(squads[club.id] ?? []);
    const rnd = seededRandom(hashString(`table|${seed}|${club.id}`));
    // Poin per laga ~0,6 + (strength-60)*0,06 → tim 78 ≈ 1,68/laga ≈ 47/28.
    const ppg = 0.6 + (strength - 60) * 0.06 + (rnd() - 0.5) * 0.35;
    const targetPoints = Math.round(clamp(ppg, 0.2, 2.6) * PLAYED_BEFORE);
    const drawn = clamp(Math.round(PLAYED_BEFORE * 0.24 + (rnd() - 0.5) * 4), 0, PLAYED_BEFORE);
    let won = clamp(Math.round((targetPoints - drawn) / 3), 0, PLAYED_BEFORE - drawn);
    let lost = PLAYED_BEFORE - won - drawn;
    if (lost < 0) {
      lost = 0;
      won = PLAYED_BEFORE - drawn;
    }
    const gf = Math.max(0, Math.round(won * 1.9 + drawn * 1.1 + rnd() * 6));
    const ga = Math.max(0, Math.round(lost * 1.9 + drawn * 1.1 + rnd() * 6));
    return {
      clubId: club.id,
      name: club.name,
      played: PLAYED_BEFORE,
      won,
      drawn,
      lost,
      goalsFor: gf,
      goalsAgainst: ga,
      points: won * 3 + drawn,
    };
  });

  // Tempatkan klub user di posisi skenario: tukar baris dengan klub yang
  // sedang di posisi target (identitas klub tetap, angka yang bertukar).
  const sorted = sortTable(rows);
  const targetIdx = clamp(targetPosition - 1, 0, sorted.length - 1);
  const userRow = rows.find((r) => r.clubId === userClubId);
  const targetRow = sorted[targetIdx];
  if (userRow && targetRow && userRow.clubId !== targetRow.clubId) {
    const tmp = { ...userRow };
    for (const key of ["won", "drawn", "lost", "goalsFor", "goalsAgainst", "points"] as const) {
      userRow[key] = targetRow[key];
      targetRow[key] = tmp[key];
    }
  }

  // Sesuaikan selisih poin ke pemuncak (untuk skenario perebutan gelar).
  if (targetGapToLeader !== null && userRow) {
    const leader = sortTable(rows)[0];
    if (leader && leader.clubId !== userClubId) {
      setRowPoints(userRow, leader.points - targetGapToLeader);
    }
  }
  // Pin posisi user secara ketat: baris di atas user dipaksa > poin user,
  // baris di bawah dipaksa < poin user — tanpa ini, selisih poin / posisi
  // yang dijanjikan bisa bergeser oleh tiebreak selisih gol.
  return pinPosition(rows, userClubId, targetPosition, targetPosition === 18 ? 2 : null);
}

/**
 * Paksa klub user tepat di targetPosition dengan pemisah poin ketat:
 * T baris teratas (di luar user) ≥ poin user + 1, sisanya ≤ poin user − 1.
 * Bila safeGap diberikan (avoid-relegation), baris terlemah di atas user
 * (peringkat 17) dipatok TEPAT di poin user + safeGap, dan baris di
 * atasnya ≥ poin user + safeGap + 1.
 */
function pinPosition(
  rows: LeagueTableRow[],
  userClubId: string,
  targetPosition: number,
  safeGap: number | null,
): LeagueTableRow[] {
  const sorted = sortTable(rows);
  const user = sorted.find((r) => r.clubId === userClubId);
  if (!user) return sorted;
  const p = user.points;
  const t = clamp(targetPosition - 1, 0, sorted.length - 1);
  const others = sorted.filter((r) => r.clubId !== userClubId);
  const above = others.slice(0, t);
  const below = others.slice(t);
  if (safeGap !== null && above.length > 0) {
    const safe = above[above.length - 1];
    setRowPoints(safe, p + safeGap);
    for (const row of above.slice(0, -1)) {
      if (row.points < p + safeGap + 1) setRowPoints(row, p + safeGap + 1);
    }
  } else {
    for (const row of above) {
      if (row.points < p + 1) setRowPoints(row, p + 1);
    }
  }
  for (const row of below) {
    if (row.points > Math.max(0, p - 1)) {
      setRowPoints(row, Math.max(0, p - 1));
    }
  }
  return sortTable(rows);
}

// ---------------------------------------------------------------------------
// Jadwal round-robin (circle method, deterministik)
// ---------------------------------------------------------------------------

export interface Fixture {
  round: number;
  homeId: string;
  awayId: string;
}

export function generateFixtures(
  clubIds: string[],
  rounds: number,
  seed: number,
): Fixture[] {
  const rnd = seededRandom(hashString(`fixtures|${seed}`));
  const order = [...clubIds];
  // Acak urutan awal secara deterministik.
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const teams = [...order];
  const hasBye = teams.length % 2 === 1;
  if (hasBye) teams.push("__BYE__");
  const n = teams.length;
  const fixtures: Fixture[] = [];
  const rotating = [...teams];
  for (let round = 1; round <= rounds; round++) {
    for (let i = 0; i < n / 2; i++) {
      const home = rotating[i];
      const away = rotating[n - 1 - i];
      if (home === "__BYE__" || away === "__BYE__") continue;
      // Selang-seling kandang/tandang tiap pekan agar seimbang.
      if (round % 2 === 0) {
        fixtures.push({ round, homeId: away, awayId: home });
      } else {
        fixtures.push({ round, homeId: home, awayId: away });
      }
    }
    // Rotasi circle method: tim pertama diam, sisanya bergeser.
    const last = rotating.splice(n - 1, 1)[0];
    rotating.splice(1, 0, last);
  }
  return fixtures;
}

// ---------------------------------------------------------------------------
// Setup tim untuk simulasi engine (dipakai ulang Training)
// ---------------------------------------------------------------------------

const FORMATION_ORDER = ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1", "5-3-2"];

export function roleForDetail(position: string, detail: string): string {
  if (position === "GK") return "Sweeper Keeper";
  switch (detail) {
    case "CB":
      return "Central Defender";
    case "LB":
    case "RB":
      return "Full Back";
    case "CDM":
      return "Defensive Midfielder";
    case "CM":
      return "Box to Box Midfielder";
    case "CAM":
      return "Advanced Playmaker";
    case "LM":
    case "RM":
      return "Winger";
    case "LW":
    case "RW":
      return "Inside Forward";
    case "ST":
      return "Advanced Forward";
    default:
      return position === "DF"
        ? "Central Defender"
        : position === "MF"
          ? "Box to Box Midfielder"
          : "Advanced Forward";
  }
}

export function toMatchInput(
  p: Player,
  moraleBoost = 0,
  sharpnessBoost = 0,
): MatchPlayerInput {
  return {
    id: p.id,
    name: p.name,
    overall: p.overall,
    position: p.position,
    detail: p.detail,
    role: roleForDetail(p.position, p.detail),
    attributes: p.attributes,
    fitness: p.fitness,
    morale: clamp(p.morale + moraleBoost, 0, 100),
    sharpness: clamp(p.sharpness + sharpnessBoost, 0, 100),
  };
}

function academyFiller(clubId: string, slotIndex: number, position: string): MatchPlayerInput {
  return {
    id: `academy-${clubId}-${slotIndex}`,
    name: "Pemain Akademi",
    overall: 55,
    position: position as MatchPlayerInput["position"],
    detail: position,
    role: roleForDetail(position, position),
    attributes: {},
  };
}

export interface TeamSetupOptions {
  excludeIds?: Set<string>;
  /** Tambahan pemain (mis. akademi promosi) yang ikut skuad. */
  extraPlayers?: Player[];
  moraleBoost?: number;
  sharpnessBoost?: number;
  philosophy?: "possession" | "counter-attack" | "gegenpressing" | "direct";
}

/**
 * Susun TeamSetup (XI + bench) dari skuad klub untuk simulateMatch.
 * Slot yang tidak bisa diisi pemain dengan posisi yang benar diisi
 * pemain akademi sintetis (overall 55, BUKAN pemain nyata) — ini yang
 * terjadi saat krisis cedera memaksa tim memainkan pemain seadanya.
 */
export function buildSimTeamSetup(
  club: Club,
  squad: Player[],
  opts: TeamSetupOptions = {},
): TeamSetup {
  const available = [...(opts.extraPlayers ?? []), ...squad].filter(
    (p) => !(opts.excludeIds && opts.excludeIds.has(p.id)),
  );
  const slotsList = FORMATION_ORDER.map(
    (f) => FORMATIONS[f] ?? FORMATIONS["4-4-2"],
  );
  const { formationIndex, lineup } = autoPickLineupForFormations(
    available,
    slotsList,
  );
  const formationId = FORMATION_ORDER[formationIndex] ?? "4-4-2";
  const slots = slotsList[formationIndex] ?? FORMATIONS["4-4-2"];
  const byId = new Map(available.map((p) => [p.id, p]));
  const xi: MatchPlayerInput[] = slots.map((slot, i) => {
    const id = lineup[i];
    const player = id ? byId.get(id) : undefined;
    if (player) {
      return toMatchInput(
        player,
        opts.moraleBoost ?? 0,
        opts.sharpnessBoost ?? 0,
      );
    }
    return academyFiller(club.id, i, slot.position);
  });
  const used = new Set(xi.map((p) => p.id));
  const bench: MatchPlayerInput[] = [...available]
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 7)
    .map((p) => toMatchInput(p, opts.moraleBoost ?? 0, opts.sharpnessBoost ?? 0));
  return {
    id: club.id,
    name: club.name,
    xi,
    bench,
    philosophy: opts.philosophy ?? "possession",
    formationId,
  };
}

// ---------------------------------------------------------------------------
// State challenge
// ---------------------------------------------------------------------------

export interface ChallengeObjective {
  id: string;
  text: string;
  kind: ObjectiveKind;
  target: number;
  /** Nilai saat ini (peringkat / menang / gol / saldo / gol U21). */
  current: number;
  done: boolean;
}

export interface ChallengeScorer {
  playerId: string;
  name: string;
  age: number | null;
  teamId: string;
  minute: number;
}

export interface ChallengeMatchResult {
  round: number;
  homeId: string;
  homeName: string;
  awayId: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  scorers: ChallengeScorer[];
  /** Statistik ringkas dari engine (tembakan, xG, penguasaan). */
  homeShots: number;
  awayShots: number;
  homeXg: number;
  awayXg: number;
}

export interface ChallengeGame {
  id: string;
  scenarioId: ChallengeScenarioId;
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  status: "active" | "won" | "lost";
  roundsTotal: number;
  roundPlayed: number;
  table: LeagueTableRow[];
  fixtures: Fixture[];
  results: ChallengeMatchResult[];
  injuredPlayerIds: string[];
  injuredPlayerNames: string[];
  excludedPlayerIds: string[];
  soldPlayer: { id: string; name: string; value: number } | null;
  academyPlayers: Player[];
  /** Kas klub (EUR, estimasi game). */
  balance: number;
  teamBoost: { morale: number; sharpness: number } | null;
  /** Striker target skenario top-scorer-race (FW Finishing tertinggi) — null untuk skenario lain. */
  targetPlayer: { id: string; name: string } | null;
  objectives: ChallengeObjective[];
  log: { round: number; text: string }[];
  seed: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChallengeInput {
  scenarioId: ChallengeScenarioId;
  club: Club;
  leagueName: string;
  /** Semua klub di liga (untuk klasemen + jadwal). */
  clubs: Club[];
  /** Skuad per klub (boleh kosong untuk klub tanpa data — kekuatan 65). */
  squads: Record<string, Player[]>;
  seed?: number;
}

function targetPositionFor(scenarioId: ChallengeScenarioId): number {
  switch (scenarioId) {
    case "avoid-relegation":
      return 18;
    case "injury-crisis":
      return 10;
    case "win-league":
      return 2;
    case "underdog-champion":
      return 3;
    case "financial-crisis":
      return 12;
    case "clean-sheet-streak":
      return 10;
    case "top-scorer-race":
      return 8;
    case "comeback":
      return 14;
    default:
      return 10;
  }
}

function targetGapFor(scenarioId: ChallengeScenarioId): number | null {
  switch (scenarioId) {
    case "win-league":
      return 3;
    case "underdog-champion":
      return 5;
    default:
      return null;
  }
}

let challengeCounter = 0;
function nextChallengeId(): string {
  challengeCounter += 1;
  return `chl-${Date.now().toString(36)}-${challengeCounter}`;
}

export function createChallenge(input: CreateChallengeInput): ChallengeGame {
  const meta = getScenarioMeta(input.scenarioId);
  const seed =
    input.seed ?? hashString(`${input.scenarioId}|${input.club.id}|${Date.now()}`);
  const clubs = input.clubs.length > 0 ? input.clubs : [input.club];
  const table = buildInitialTable(
    clubs,
    input.squads,
    seed,
    input.club.id,
    targetPositionFor(input.scenarioId),
    targetGapFor(input.scenarioId),
  );
  const fixtures = generateFixtures(
    clubs.map((c) => c.id),
    meta.rounds,
    seed,
  );

  const userSquad = input.squads[input.club.id] ?? [];
  const injuredPlayerIds: string[] = [];
  const injuredPlayerNames: string[] = [];
  const excludedPlayerIds: string[] = [];
  let soldPlayer: ChallengeGame["soldPlayer"] = null;
  let balance = 0;
  let academyPlayers: Player[] = [];
  let teamBoost: ChallengeGame["teamBoost"] = null;
  let targetPlayer: ChallengeGame["targetPlayer"] = null;
  const log: ChallengeGame["log"] = [];

  if (input.scenarioId === "injury-crisis") {
    const top = [...userSquad]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 5);
    for (const p of top) {
      injuredPlayerIds.push(p.id);
      injuredPlayerNames.push(p.name);
      excludedPlayerIds.push(p.id);
    }
    log.push({
      round: 0,
      text: `Badai cedera: ${top.map((p) => p.name).join(", ")} absen sepanjang challenge.`,
    });
  }

  if (input.scenarioId === "financial-crisis") {
    const sellable = [...userSquad].sort((a, b) => b.marketValue - a.marketValue)[0];
    if (sellable) {
      soldPlayer = {
        id: sellable.id,
        name: sellable.name,
        value: sellable.marketValue,
      };
      balance = sellable.marketValue;
      excludedPlayerIds.push(sellable.id);
      log.push({
        round: 0,
        text: `${sellable.name} TERJUAL €${sellable.marketValue.toLocaleString("id-ID")} — dana masuk kas klub. Anggaran transfer €0.`,
      });
    }
    // Dua pemain akademi U21 (estimasi game — BUKAN pemain nyata).
    const mkAcademy = (pos: "MF" | "FW", detail: string, i: number): Player => ({
      id: `challenge-academy-${input.club.id}-${i}`,
      name: `Pemain Akademi ${i + 1}`,
      clubId: input.club.id,
      leagueId: input.club.leagueId,
      position: pos,
      detail,
      number: null,
      nationality: input.club.country,
      dob: null,
      age: 18,
      overall: 62,
      potential: 78,
      attributes: {
        passing: 62, shortPassing: 62, longPassing: 58, vision: 60,
        ballControl: 63, dribbling: 62, finishing: pos === "FW" ? 64 : 55,
        firstTouch: 62, crossing: 58, heading: 55, tackling: 55,
        marking: 55, positioning: 60, shooting: pos === "FW" ? 64 : 55,
        setPieces: 55, pace: 72, acceleration: 72, sprintSpeed: 72,
        stamina: 68, strength: 58, agility: 68, balance: 64, jumping: 60,
        naturalFitness: 70, leadership: 50, decisions: 58,
        concentration: 58, composure: 58, anticipation: 58, workRate: 72,
        teamwork: 62, determination: 74, aggression: 55, professionalism: 65,
      },
      fitness: 90,
      morale: 75,
      sharpness: 70,
      marketValue: 500_000,
      salary: 50_000,
      provenance: {
        source: "SIMULASI — pemain akademi fiktif (estimasi game)",
        isSimulated: true,
      },
    });
    academyPlayers = [mkAcademy("MF", "CM", 1), mkAcademy("FW", "ST", 2)];
    log.push({
      round: 0,
      text: "2 pemain akademi U21 dipromosikan ke skuad utama (estimasi game, bukan pemain nyata).",
    });
  }

  if (input.scenarioId === "underdog-champion") {
    teamBoost = { morale: 25, sharpness: 20 };
    log.push({
      round: 0,
      text: "Momentum tim kecil: moral +25 & ketajaman +20 untuk seluruh skuad (efek transparan).",
    });
  }

  if (input.scenarioId === "top-scorer-race") {
    // Striker target = penyerang (FW) dengan Finishing tertinggi di skuad
    // (fallback: Finishing tertinggi di seluruh skuad bila tak ada FW).
    const forwards = userSquad.filter((p) => p.position === "FW");
    const pool = forwards.length > 0 ? forwards : userSquad;
    const best = [...pool].sort(
      (a, b) => b.attributes.finishing - a.attributes.finishing,
    )[0];
    if (best) {
      targetPlayer = { id: best.id, name: best.name };
      log.push({
        round: 0,
        text: `Striker target: ${best.name} (Finishing ${best.attributes.finishing}, tertinggi di skuad) — golnya dihitung untuk objective Top Scorer.`,
      });
    }
  }

  const objectives: ChallengeObjective[] = meta.objectives.map((o) => ({
    id: o.id,
    text: o.text,
    kind: o.kind,
    target: o.target,
    current: 0,
    done: false,
  }));

  const game: ChallengeGame = {
    id: nextChallengeId(),
    scenarioId: input.scenarioId,
    clubId: input.club.id,
    clubName: input.club.name,
    leagueId: input.club.leagueId,
    leagueName: input.leagueName,
    status: "active",
    roundsTotal: meta.rounds,
    roundPlayed: 0,
    table,
    fixtures,
    results: [],
    injuredPlayerIds,
    injuredPlayerNames,
    excludedPlayerIds,
    soldPlayer,
    academyPlayers,
    balance,
    teamBoost,
    targetPlayer,
    objectives,
    log: [
      {
        round: 0,
        text: `Challenge "${meta.title}" dimulai — ${input.club.name} (${input.leagueName}), ${meta.rounds} pekan tersisa.`,
      },
      ...log,
    ],
    seed,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  return refreshObjectives(game);
}

// ---------------------------------------------------------------------------
// Evaluasi objectives (murni — dari klasemen + hasil + saldo)
// ---------------------------------------------------------------------------

function userPosition(game: ChallengeGame): number {
  return tablePosition(game.table, game.clubId);
}

function userResults(game: ChallengeGame): ChallengeMatchResult[] {
  return game.results.filter(
    (r) => r.homeId === game.clubId || r.awayId === game.clubId,
  );
}

function userWins(game: ChallengeGame): number {
  return userResults(game).filter(
    (r) =>
      (r.homeId === game.clubId && r.homeGoals > r.awayGoals) ||
      (r.awayId === game.clubId && r.awayGoals > r.homeGoals),
  ).length;
}

function userGoals(game: ChallengeGame): number {
  return userResults(game).reduce(
    (sum, r) =>
      sum + (r.homeId === game.clubId ? r.homeGoals : r.awayGoals),
    0,
  );
}

function userU21Goals(game: ChallengeGame): number {
  let count = 0;
  for (const r of game.results) {
    for (const s of r.scorers) {
      if (s.teamId === game.clubId && s.age !== null && s.age < 21) {
        count += 1;
      }
    }
  }
  return count;
}

function userCleanSheets(game: ChallengeGame): number {
  return userResults(game).reduce((count, r) => {
    const conceded =
      r.homeId === game.clubId ? r.awayGoals : r.homeGoals;
    return count + (conceded === 0 ? 1 : 0);
  }, 0);
}

function targetPlayerGoals(game: ChallengeGame): number {
  const targetId = game.targetPlayer?.id;
  if (!targetId) return 0;
  let count = 0;
  for (const r of game.results) {
    for (const s of r.scorers) {
      if (s.teamId === game.clubId && s.playerId === targetId) count += 1;
    }
  }
  return count;
}

export function objectiveCurrent(
  game: ChallengeGame,
  kind: ObjectiveKind,
): number {
  switch (kind) {
    case "position-max":
      return userPosition(game);
    case "wins-min":
      return userWins(game);
    case "goals-min":
      return userGoals(game);
    case "balance-min":
      return game.balance;
    case "u21goals-min":
      return userU21Goals(game);
    case "clean-sheets-min":
      return userCleanSheets(game);
    case "player-goals-min":
      return targetPlayerGoals(game);
    default:
      return 0;
  }
}

export function objectiveIsDone(
  game: ChallengeGame,
  kind: ObjectiveKind,
  target: number,
): boolean {
  const current = objectiveCurrent(game, kind);
  // position-max: makin kecil makin baik. Yang lain: makin besar makin baik.
  return kind === "position-max" ? current > 0 && current <= target : current >= target;
}

export function refreshObjectives(game: ChallengeGame): ChallengeGame {
  return {
    ...game,
    objectives: game.objectives.map((o) => ({
      ...o,
      current: objectiveCurrent(game, o.kind),
      done: objectiveIsDone(game, o.kind, o.target),
    })),
  };
}

// ---------------------------------------------------------------------------
// Mainkan satu pekan (simulasi engine Phase 1)
// ---------------------------------------------------------------------------

function applyResultToTable(
  table: LeagueTableRow[],
  homeId: string,
  awayId: string,
  homeGoals: number,
  awayGoals: number,
): LeagueTableRow[] {
  return table.map((row) => {
    if (row.clubId !== homeId && row.clubId !== awayId) return row;
    const isHome = row.clubId === homeId;
    const gf = isHome ? homeGoals : awayGoals;
    const ga = isHome ? awayGoals : homeGoals;
    const won = gf > ga ? 1 : 0;
    const drawn = gf === ga ? 1 : 0;
    const lost = gf < ga ? 1 : 0;
    return {
      ...row,
      played: row.played + 1,
      won: row.won + won,
      drawn: row.drawn + drawn,
      lost: row.lost + lost,
      goalsFor: row.goalsFor + gf,
      goalsAgainst: row.goalsAgainst + ga,
      points: row.points + won * 3 + drawn,
    };
  });
}

/**
 * Mainkan pekan berikutnya: SEMUA laga pekan itu disimulasikan dengan
 * match engine Phase 1 (simulateMatch — deterministik dari seed).
 * Cedera dari event engine untuk klub user ikut dicatat transparan.
 * Di pekan terakhir, status menang/kalah ditetapkan dari objectives.
 */
export function playNextRound(
  game: ChallengeGame,
  squads: Record<string, Player[]>,
  clubsById: Record<string, Club>,
): ChallengeGame {
  if (game.status !== "active") return game;
  if (game.roundPlayed >= game.roundsTotal) return game;
  const round = game.roundPlayed + 1;
  const fixtures = game.fixtures.filter((f) => f.round === round);
  if (fixtures.length === 0) return game;

  const results: ChallengeMatchResult[] = [];
  const newInjuries: string[] = [];
  let table = game.table;

  for (const fixture of fixtures) {
    const homeClub = clubsById[fixture.homeId];
    const awayClub = clubsById[fixture.awayId];
    if (!homeClub || !awayClub) continue;
    const isUserHome = fixture.homeId === game.clubId;
    const isUserAway = fixture.awayId === game.clubId;
    const isUserMatch = isUserHome || isUserAway;
    const userOpts: TeamSetupOptions = isUserMatch
      ? {
          excludeIds: new Set(game.excludedPlayerIds),
          extraPlayers:
            game.scenarioId === "financial-crisis"
              ? game.academyPlayers
              : undefined,
          moraleBoost: game.teamBoost?.morale ?? 0,
          sharpnessBoost: game.teamBoost?.sharpness ?? 0,
          philosophy:
            game.scenarioId === "underdog-champion"
              ? "counter-attack"
              : "possession",
        }
      : {};
    const homeSetup = buildSimTeamSetup(
      homeClub,
      squads[fixture.homeId] ?? [],
      isUserHome ? userOpts : {},
    );
    const awaySetup = buildSimTeamSetup(
      awayClub,
      squads[fixture.awayId] ?? [],
      isUserAway ? userOpts : {},
    );
    const seed = hashString(
      `${game.seed}|round-${round}|${fixture.homeId}-vs-${fixture.awayId}`,
    );
    let result: MatchResult;
    try {
      result = simulateMatch({ home: homeSetup, away: awaySetup }, seed);
    } catch {
      // Engine gagal untuk pasangan ini (mis. skuad tak lengkap):
      // lewati laga, jangan crash challenge.
      continue;
    }
    const [homeGoals, awayGoals] = result.score;
    const scorers: ChallengeScorer[] = [];
    const allPlayers = new Map<string, Player>();
    for (const p of squads[fixture.homeId] ?? []) allPlayers.set(p.id, p);
    for (const p of squads[fixture.awayId] ?? []) allPlayers.set(p.id, p);
    for (const p of game.academyPlayers) allPlayers.set(p.id, p);
    for (const event of result.events) {
      if (event.type === "GOAL" && event.playerId) {
        const scorer = allPlayers.get(event.playerId);
        scorers.push({
          playerId: event.playerId,
          name: scorer?.name ?? "Pemain",
          age: scorer?.age ?? null,
          teamId: event.teamId,
          minute: event.minute,
        });
      }
      // Cedera dari engine untuk klub user → absen di pekan berikutnya.
      if (
        event.type === "INJURY" &&
        event.playerId &&
        isUserMatch &&
        event.teamId === game.clubId &&
        !game.injuredPlayerIds.includes(event.playerId) &&
        !newInjuries.includes(event.playerId)
      ) {
        const hurt = allPlayers.get(event.playerId);
        if (hurt) {
          newInjuries.push(event.playerId);
        }
      }
    }
    results.push({
      round,
      homeId: fixture.homeId,
      homeName: homeClub.name,
      awayId: fixture.awayId,
      awayName: awayClub.name,
      homeGoals,
      awayGoals,
      scorers,
      homeShots: result.stats.home.shots,
      awayShots: result.stats.away.shots,
      homeXg: Math.round(result.stats.home.xG * 100) / 100,
      awayXg: Math.round(result.stats.away.xG * 100) / 100,
    });
    table = applyResultToTable(table, fixture.homeId, fixture.awayId, homeGoals, awayGoals);
  }

  const userResult = results.find(
    (r) => r.homeId === game.clubId || r.awayId === game.clubId,
  );
  const log = [...game.log];
  if (userResult) {
    const isHome = userResult.homeId === game.clubId;
    const gf = isHome ? userResult.homeGoals : userResult.awayGoals;
    const ga = isHome ? userResult.awayGoals : userResult.homeGoals;
    const opp = isHome ? userResult.awayName : userResult.homeName;
    const outcome = gf > ga ? "MENANG" : gf === ga ? "IMBANG" : "KALAH";
    log.push({
      round,
      text: `Pekan ${round}: ${outcome} ${gf}–${ga} vs ${opp} (${isHome ? "kandang" : "tandang"}).`,
    });
  }
  for (const playerId of newInjuries) {
    const hurt = (squads[game.clubId] ?? []).find((p) => p.id === playerId)
      ?? game.academyPlayers.find((p) => p.id === playerId);
    if (hurt) {
      log.push({
        round,
        text: `Cedera baru dari laga: ${hurt.name} absen di pekan berikutnya.`,
      });
    }
  }

  let next: ChallengeGame = {
    ...game,
    roundPlayed: round,
    table: sortTable(table),
    results: [...game.results, ...results],
    injuredPlayerIds: [...game.injuredPlayerIds, ...newInjuries],
    injuredPlayerNames: [
      ...game.injuredPlayerNames,
      ...newInjuries.map(
        (id) =>
          (squads[game.clubId] ?? []).find((p) => p.id === id)?.name ??
          game.academyPlayers.find((p) => p.id === id)?.name ??
          "Pemain",
      ),
    ],
    excludedPlayerIds: [...game.excludedPlayerIds, ...newInjuries],
    log,
    updatedAt: new Date().toISOString(),
  };
  next = refreshObjectives(next);
  if (round >= next.roundsTotal) {
    const won = next.objectives.every((o) => o.done);
    next = {
      ...next,
      status: won ? "won" : "lost",
      log: [
        ...next.log,
        {
          round,
          text: won
            ? `CHALLENGE SELESAI — MENANG! Semua objective tercapai (${next.objectives.length}/${next.objectives.length}).`
            : `CHALLENGE SELESAI — GAGAL. ${next.objectives.filter((o) => o.done).length}/${next.objectives.length} objective tercapai.`,
        },
      ],
    };
  }
  return next;
}

// ---------------------------------------------------------------------------
// localStorage (key BARU — tidak menyentuh key lama)
// ---------------------------------------------------------------------------

export const CHALLENGE_PREFIX = "coachline:game:challenge:";
export const CHALLENGE_SLOTS_KEY = "coachline:game:challenge:slots";
export const MAX_CHALLENGE_SLOTS = 5;

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh: abaikan, jangan crash game.
  }
}

function remove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // abaikan
  }
}

export interface ChallengeSlotSummary {
  id: string;
  scenarioId: ChallengeScenarioId;
  clubName: string;
  status: ChallengeGame["status"];
  roundPlayed: number;
  roundsTotal: number;
  updatedAt: string;
}

export function saveChallenge(game: ChallengeGame): void {
  const saved: ChallengeGame = { ...game, updatedAt: new Date().toISOString() };
  write(`${CHALLENGE_PREFIX}${game.id}`, JSON.stringify(saved));
  const summaries = listChallengeSlots().filter((s) => s.id !== game.id);
  summaries.push({
    id: game.id,
    scenarioId: game.scenarioId,
    clubName: game.clubName,
    status: saved.status,
    roundPlayed: saved.roundPlayed,
    roundsTotal: saved.roundsTotal,
    updatedAt: saved.updatedAt,
  });
  summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  write(
    CHALLENGE_SLOTS_KEY,
    JSON.stringify(summaries.slice(0, MAX_CHALLENGE_SLOTS)),
  );
}

export function loadChallenge(id: string): ChallengeGame | null {
  const raw = read(`${CHALLENGE_PREFIX}${id}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ChallengeGame;
  } catch {
    return null;
  }
}

export function listChallengeSlots(): ChallengeSlotSummary[] {
  const raw = read(CHALLENGE_SLOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ChallengeSlotSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deleteChallenge(id: string): void {
  remove(`${CHALLENGE_PREFIX}${id}`);
  write(
    CHALLENGE_SLOTS_KEY,
    JSON.stringify(listChallengeSlots().filter((s) => s.id !== id)),
  );
}

export function formatEuro(value: number): string {
  return `€${Math.round(value).toLocaleString("id-ID")}`;
}
