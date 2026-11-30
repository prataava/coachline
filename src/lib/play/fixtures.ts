// COACHLINE — Play Center: fixture Career Match.
//
// CareerState Phase 1 TIDAK menyimpan daftar fixture — jadi fixture
// diturunkan secara deterministik dari data liga yang sebenarnya:
// semua klub satu liga diurutkan berdasarkan ID, klub manajer dikeluarkan,
// lalu setiap lawan menjadi satu pekan (Pekan 1..N). Ini BUKAN data
// karangan: lawan, liga, dan pekan berasal dari DB riset 2026/27.
// Hasil fixture yang sudah dimainkan dibaca dari match-results store
// (satu fixtureId = satu hasil — anti double-counting).

import type { Club } from "@/lib/data/types";

export interface CareerFixture {
  /** Stabil: `${clubId}-vs-${opponentId}-w${week}`. */
  id: string;
  week: number;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  stadium: string;
  /** true bila pekan ini adalah pekan berjalan di career. */
  isCurrentWeek: boolean;
}

/**
 * Turunkan fixture liga untuk klub manajer. Urutan deterministik
 * (diurutkan berdasarkan ID klub) sehingga pekan yang sama selalu
 * menghasilkan lawan yang sama.
 */
export function deriveFixtures(
  managerClub: Club,
  leagueClubs: Club[],
  currentWeek: number,
): CareerFixture[] {
  const opponents = leagueClubs
    .filter((c) => c.id !== managerClub.id)
    .sort((a, b) => a.id.localeCompare(b.id));
  return opponents.map((opp, i) => {
    const week = i + 1;
    // Kandang/tandang selang-seling agar jadwal terasa seperti liga.
    const homeFirst = week % 2 === 1;
    const home = homeFirst ? managerClub : opp;
    const away = homeFirst ? opp : managerClub;
    return {
      id: `${managerClub.id}-vs-${opp.id}-w${week}`,
      week,
      homeClubId: home.id,
      awayClubId: away.id,
      homeName: home.name,
      awayName: away.name,
      stadium: home.stadium,
      isCurrentWeek: week === currentWeek,
    };
  });
}
