// COACHLINE — Jembatan karier game → karier legacy (FIX-4, V2 §7).
// Arah balik migrasi F1 (migration.ts): CareerGame
// (coachline:game:career:*) → CareerState (coachline:career) agar rute
// legacy Phase 1–2 (Skuad, Taktik) bisa dibuka dari hub oleh karier
// game yang TIDAK punya karier legacy — selama ini halaman itu hanya
// membaca key legacy dan menampilkan "Belum Ada Karier" (dead end).
//
// ATURAN (cermin migrasi F1, dibalik):
// - Konversi MURNI (pure): tidak membaca/menulis storage; pemanggil
//   yang memutuskan kapan memakainya. Karier game TIDAK diubah.
// - Hanya field yang dimiliki CareerGame yang dibawa: manajer, klub,
//   musim/tanggal→minggu, log, klasemen parsial + ledger settlement
//   bawaan migrasi (bila ada). Lineup/taktik mulai KOSONG — karier
//   game tidak menyimpan lineup/taktik; editor legacy yang mengisinya.
// - Kontrak legacy tidak ada di CareerGame: dibuat kontrak sintetis
//   (hanya clubId yang dipakai halaman Skuad/Taktik; gaji 0 = tidak
//   disimpan di karier game, BUKAN gaji sebenarnya — jangan ditampilkan
//   sebagai fakta). Bila pemanggil menyimpan hasil konversi lewat
//   saveCareer, sebuah key legacy (coachline:career) TERBENTUK —
//   pemanggil WAJIB memberi tahu pengguna lewat notice di layar.
import { defaultTrainingSchedule } from "@/lib/engine/career-engine";
import type { CareerGame } from "./career-store";
import type { CareerState, LeagueTableRow } from "@/lib/data/types";

/** Awal musim (1 Juli) untuk musim "YYYY/YY". */
function seasonStartMs(season: string): number {
  const year = Number.parseInt(season.slice(0, 4), 10);
  const startYear = Number.isFinite(year) ? year : 2026;
  return Date.parse(`${startYear}-07-01T00:00:00Z`);
}

function emptyRow(clubId: string, name: string): LeagueTableRow {
  return {
    clubId,
    name,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  };
}

function applyScoreRow(
  table: Record<string, LeagueTableRow>,
  clubId: string,
  name: string,
  goalsFor: number,
  goalsAgainst: number,
): void {
  const row = table[clubId] ?? (table[clubId] = emptyRow(clubId, name));
  row.played += 1;
  row.goalsFor += goalsFor;
  row.goalsAgainst += goalsAgainst;
  if (goalsFor > goalsAgainst) {
    row.won += 1;
    row.points += 3;
  } else if (goalsFor === goalsAgainst) {
    row.drawn += 1;
    row.points += 1;
  } else {
    row.lost += 1;
  }
}

/** Minggu berjalan (1–52) dari tanggal game (ISO YYYY-MM-DD). */
export function weekFromGameDate(season: string, isoDate: string): number {
  const at = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(at)) return 1;
  const diffDays = Math.floor((at - seasonStartMs(season)) / 86_400_000);
  return Math.max(1, Math.min(52, Math.floor(diffDays / 7) + 1));
}

/**
 * Konversi CareerGame → CareerState, atau null bila tidak ada klub
 * (tanpa klub tidak ada skuad/taktik yang bisa ditampilkan — pemanggil
 * tetap menampilkan empty state "Belum Ada Karier" seperti sebelumnya).
 *
 * Batch 1 ROOT: lineup/bench/taktik yang disimpan halaman Skuad/Taktik
 * ke karier game DIBAWA kembali (dulu selalu kosong — perubahan lineup
 * dari karier game hilang saat halaman legacy dibuka). Hasil laga nyata
 * (`game.results`) ikut diterapkan ke klasemen legacy, dan ledger
 * settlement game (`settledMatchIds`) digabung dengan ledger bawaan
 * migrasi — jadi settlement legacy tidak menghitung ulang laga yang
 * sudah di-settlement di sisi game.
 *
 * `clubNames` (opsional): nama klub per clubId untuk baris klasemen —
 * tanpa ini nama baris = clubId (perilaku lama).
 */
export function gameCareerToLegacyCareer(
  game: CareerGame | null | undefined,
  clubNames?: Record<string, string>,
): CareerState | null {
  if (!game || !game.clubId) return null;
  const clubId = game.clubId;
  const week = weekFromGameDate(game.season, game.currentDate);
  const leagueObjective = game.objectives.find((o) => o.id === "obj-league");

  // Klasemen: titik awal = tabel parsial bawaan migrasi, lalu terapkan
  // tiap hasil laga nyata dari karier game (idempotent per hasil —
  // hasil lama tidak tersimpan dua kali karena `results` unik per
  // fixtureId dan tabel ini dibangun ulang dari nol tiap konversi).
  let leagueTable: Record<string, LeagueTableRow> | undefined;
  const baseTable = game.legacyLeagueTable
    ? Object.fromEntries(
        Object.entries(game.legacyLeagueTable).map(([key, row]) => [
          key,
          { clubId: key, name: clubNames?.[key] ?? key, ...row },
        ]),
      )
    : undefined;
  const results = game.results ?? [];
  if (baseTable || results.length > 0) {
    leagueTable = baseTable ?? {};
    for (const r of results) {
      applyScoreRow(
        leagueTable,
        r.homeClubId,
        clubNames?.[r.homeClubId] ?? r.homeClubId,
        r.homeGoals,
        r.awayGoals,
      );
      applyScoreRow(
        leagueTable,
        r.awayClubId,
        clubNames?.[r.awayClubId] ?? r.awayClubId,
        r.awayGoals,
        r.homeGoals,
      );
    }
  }

  // Ledger gabungan: settlement bawaan migrasi + settlement game.
  const settledMatchIds = Array.from(
    new Set([
      ...(game.legacySettledMatchIds ?? []),
      ...(game.settledMatchIds ?? []),
    ]),
  );

  return {
    manager: game.manager,
    contract: {
      clubId,
      // Karier game tidak menyimpan kontrak/gaji manajer.
      salaryPerYear: 0,
      durationYears: 2,
      leagueTarget:
        leagueObjective?.text.replace(/^Target liga:\s*/, "") ??
        "Finis sesuai ekspektasi dewan",
      cupTarget: "—",
      youthTarget: "—",
      bonus: "—",
      releaseClause: "—",
    },
    season: game.season,
    lineup: game.lineup ?? {},
    bench: game.bench ?? [],
    tactics: game.tactics ?? [],
    activeTacticId: game.activeTacticId ?? null,
    trainingSchedule: defaultTrainingSchedule(),
    playerDevelopment: {},
    week,
    log: game.log.map((l) => ({ week, text: l.text })),
    settledMatchIds,
    leagueTable,
    boardConfidence: game.boardConfidence,
  };
}
