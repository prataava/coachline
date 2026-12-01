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
import type { CareerState } from "@/lib/data/types";

/** Awal musim (1 Juli) untuk musim "YYYY/YY". */
function seasonStartMs(season: string): number {
  const year = Number.parseInt(season.slice(0, 4), 10);
  const startYear = Number.isFinite(year) ? year : 2026;
  return Date.parse(`${startYear}-07-01T00:00:00Z`);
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
 */
export function gameCareerToLegacyCareer(
  game: CareerGame | null | undefined,
): CareerState | null {
  if (!game || !game.clubId) return null;
  const clubId = game.clubId;
  const week = weekFromGameDate(game.season, game.currentDate);
  const leagueObjective = game.objectives.find((o) => o.id === "obj-league");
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
    lineup: {},
    bench: [],
    tactics: [],
    activeTacticId: null,
    trainingSchedule: defaultTrainingSchedule(),
    playerDevelopment: {},
    week,
    log: game.log.map((l) => ({ week, text: l.text })),
    settledMatchIds: game.legacySettledMatchIds
      ? [...game.legacySettledMatchIds]
      : [],
    leagueTable: game.legacyLeagueTable
      ? Object.fromEntries(
          Object.entries(game.legacyLeagueTable).map(([key, row]) => [
            key,
            { clubId: key, name: key, ...row },
          ]),
        )
      : undefined,
    boardConfidence: game.boardConfidence,
  };
}
