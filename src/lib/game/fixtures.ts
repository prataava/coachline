// COACHLINE Phase 3 — Kalender fixture nyata + klasemen musim berjalan
// (INTEGRATE-A, F4). Menggantikan klasemen acak (`generateLeagueTable`)
// dan lawan acak (`pickNextOpponent`) di career-store lama — kedua fungsi
// itu dipertahankan hanya demi kompatibilitas test lama, hub TIDAK lagi
// memakainya.
//
// Jadwal: round-robin GANDA deterministik (metode circle) dari klub-klub
// liga yang dipilih — 20 klub = 38 pekan, tiap pasangan bertemu 2×
// (sekali kandang, sekali tandang). Pekan 1 = Sabtu pertama pada/setelah
// 15 Agu 2026, tiap pekan +7 hari. Ini JADWAL GAME (bukan jadwal resmi
// liga) — UI wajib melabelinya demikian.
//
// Klasemen: mulai 0 poin semua. Hasil NYATA (laga yang dimainkan manajer,
// `CareerGame.results`) selalu dihitung. Laga antar klub lain pada pekan
// yang sudah lewat disimulasikan DETERMINISTIK dari seed fixture (stabil
// per musim — tidak berubah bila di-render ulang, hanya bertambah saat
// pekan baru lewat). Laga manajer yang belum dimainkan TIDAK pernah
// disimulasikan — klasemen manajer hanya berubah dari hasil nyata.
import {
  hashString,
  parseIsoDateUtc,
  seededRandom,
  type CareerMatchResult,
} from "./career-store";

/** Sabtu pertama musim game (pekan 1). Bukan tanggal resmi liga. */
export const SEASON_START_DATE = "2026-08-15";
export const SEASON_START_ISO = `${SEASON_START_DATE}T00:00:00`;

export interface SeasonFixture {
  /** Stabil: `${season}|r${round}|${homeClubId}-vs-${awayClubId}`. */
  id: string;
  round: number;
  /** ISO date (YYYY-MM-DD), selalu hari Sabtu. */
  date: string;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  season: string;
}

export interface FixtureTableRow {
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

export function addDaysIso(iso: string, days: number): string {
  // UTC penuh (lihat parseIsoDateUtc di career-store): pola local→UTC
  // menggeser semua tanggal fixture sehari di WIB (audit live 3 Des
  // 2026 — pekan 1 jadi 13 Agu, bukan 15 Agu).
  const d = parseIsoDateUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Sabtu pertama pada/setelah tanggal tertentu. */
export function firstSaturdayOnOrAfter(iso: string): string {
  const d = parseIsoDateUtc(iso);
  const add = (6 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

function roundDate(round: number, seasonStart: string): string {
  return addDaysIso(firstSaturdayOnOrAfter(seasonStart), (round - 1) * 7);
}

/**
 * Round-robin ganda deterministik (circle method). Klub diurutkan
 * berdasarkan ID agar jadwal stabil. Putaran kedua = putaran pertama
 * dengan kandang/tandang dibalik. Klub ganjil mendapat bye (tidak ada
 * fixture pada pekan bye-nya).
 */
export function buildSeasonFixtures(
  clubs: { id: string; name: string }[],
  season = "2026/27",
  seasonStart: string = SEASON_START_DATE,
): SeasonFixture[] {
  const sorted = [...clubs].sort((a, b) => a.id.localeCompare(b.id));
  if (sorted.length < 2) return [];
  const teams: ({ id: string; name: string } | null)[] = [...sorted];
  const hasBye = teams.length % 2 === 1;
  if (hasBye) teams.push(null);
  const n = teams.length;
  const rounds = n - 1;
  const fixtures: SeasonFixture[] = [];
  const rotation = [...teams];
  const byName = new Map(sorted.map((c) => [c.id, c.name]));
  void byName;

  const pushRound = (round: number, flipHomeAway: boolean) => {
    for (let i = 0; i < n / 2; i++) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (!a || !b) continue; // pekan bye
      const home = flipHomeAway ? b : a;
      const away = flipHomeAway ? a : b;
      fixtures.push({
        id: `${season}|r${round}|${home.id}-vs-${away.id}`,
        round,
        date: roundDate(round, seasonStart),
        homeClubId: home.id,
        awayClubId: away.id,
        homeName: home.name,
        awayName: away.name,
        season,
      });
    }
  };

  for (let r = 0; r < rounds; r++) {
    pushRound(r + 1, false);
    // Rotasi circle: tim pertama diam, sisanya bergeser searah jarum jam.
    const last = rotation.pop() as { id: string; name: string } | null;
    rotation.splice(1, 0, last);
  }
  for (let r = 0; r < rounds; r++) {
    pushRound(rounds + r + 1, true);
    const last = rotation.pop() as { id: string; name: string } | null;
    rotation.splice(1, 0, last);
  }
  fixtures.sort((a, b) => a.round - b.round || a.date.localeCompare(b.date));
  return fixtures;
}

export function fixturesForClub(
  fixtures: SeasonFixture[],
  clubId: string,
): SeasonFixture[] {
  return fixtures.filter(
    (f) => f.homeClubId === clubId || f.awayClubId === clubId,
  );
}

/**
 * ID fixture yang sudah dimainkan, dari hasil nyata karier game
 * (`game.results`). Dipakai pemanggil untuk membangun set yang
 * diteruskan ke `nextFixture` / `upcomingFixtures` agar "laga berikut"
 * tidak pernah menampilkan laga yang sudah dimainkan.
 */
export function fixtureIdsFromResults(
  results: CareerMatchResult[],
): Set<string> {
  return new Set(results.map((r) => r.fixtureId));
}

/**
 * Fixture klub berikutnya pada/setelah tanggal game (termasuk hari ini),
 * MENGECUALIKAN laga yang sudah dimainkan (audit live #13, 3 Des 2026).
 * `playedFixtureIds` = gabungan ID fixture yang sudah ada hasilnya —
 * dari `game.results` (format game) + match-results store legacy
 * (format legacy) — karena satu laga yang sudah dimainkan tidak boleh
 * muncul lagi sebagai "laga berikut" walau tanggalnya belum lewat.
 *
 * BATAS PENYATUAN ID (Wave 2 Batch 2): ID legacy
 * (`{club}-vs-{lawan}-w{pekan}`, dari `deriveFixtures`) dan ID game
 * (`{season}|r{round}|{home}-vs-{away}`) SENGAJA tidak disatukan —
 * settlement Batch 1 mengunci idempotency pada `matchId` + `fixtureId`,
 * dan hasil lama yang tersimpan memakai formatnya masing-masing.
 * Kedua format sudah bisa di-parse (`parseFixtureClubsForGame`), dan
 * pengecualian laga yang dimainkan bekerja lewat set gabungan di atas.
 * Untuk karier hasil migrasi, laga legacy yang sudah dimainkan TIDAK
 * bisa dipetakan andal ke fixture game (jadwal legacy = single
 * round-robin per lawan, jadwal game = double round-robin 38 pekan),
 * jadi fixture game melawan lawan yang sama bisa tampil sebagai belum
 * dimainkan — itu batas yang diketahui, bukan bug pengecualian.
 */
export function nextFixture(
  fixtures: SeasonFixture[],
  clubId: string,
  currentDate: string,
  playedFixtureIds?: ReadonlySet<string>,
): SeasonFixture | null {
  const mine = fixturesForClub(fixtures, clubId)
    .filter(
      (f) => f.date >= currentDate && !playedFixtureIds?.has(f.id),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.round - b.round);
  return mine[0] ?? null;
}

/** Fixture klub pada tanggal tertentu (bila ada). */
export function fixtureOnDate(
  fixtures: SeasonFixture[],
  clubId: string,
  date: string,
): SeasonFixture | null {
  return (
    fixturesForClub(fixtures, clubId).find((f) => f.date === date) ?? null
  );
}

/** true bila klub punya fixture pada tanggal game ini. */
export function isMatchDay(
  fixtures: SeasonFixture[],
  clubId: string,
  currentDate: string,
): boolean {
  return fixtureOnDate(fixtures, clubId, currentDate) !== null;
}

/**
 * N fixture berikutnya (termasuk hari ini), terurut tanggal —
 * MENGECUALIKAN laga yang sudah dimainkan (lihat `nextFixture`).
 */
export function upcomingFixtures(
  fixtures: SeasonFixture[],
  clubId: string,
  currentDate: string,
  count = 5,
  playedFixtureIds?: ReadonlySet<string>,
): SeasonFixture[] {
  return fixturesForClub(fixtures, clubId)
    .filter(
      (f) => f.date >= currentDate && !playedFixtureIds?.has(f.id),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.round - b.round)
    .slice(0, count);
}

/** Lawan pada fixture tertentu (dari sudut klub manajer). */
export function opponentOf(
  fixture: SeasonFixture,
  clubId: string,
): { id: string; name: string; home: boolean } | null {
  if (fixture.homeClubId === clubId) {
    return { id: fixture.awayClubId, name: fixture.awayName, home: true };
  }
  if (fixture.awayClubId === clubId) {
    return { id: fixture.homeClubId, name: fixture.homeName, home: false };
  }
  return null;
}

/** Hasil simulasi deterministik untuk satu fixture (klub lain saja). */
export function simulatedFixtureResult(fixture: SeasonFixture): {
  homeGoals: number;
  awayGoals: number;
} {
  const rnd = seededRandom(hashString(`fixture-result|${fixture.id}`));
  // Distribusi gol kasar 0–3 (rata-rata ~1,3/tim) — cukup untuk tabel.
  const goals = () => {
    const x = rnd();
    if (x < 0.22) return 0;
    if (x < 0.55) return 1;
    if (x < 0.82) return 2;
    return 3;
  };
  return { homeGoals: goals(), awayGoals: goals() };
}

function emptyRow(club: { id: string; name: string }): FixtureTableRow {
  return {
    clubId: club.id,
    name: club.name,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  };
}

function applyResult(
  rows: Map<string, FixtureTableRow>,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): void {
  const home = rows.get(homeClubId);
  const away = rows.get(awayClubId);
  if (!home || !away) return;
  home.played += 1;
  away.played += 1;
  home.goalsFor += homeGoals;
  home.goalsAgainst += awayGoals;
  away.goalsFor += awayGoals;
  away.goalsAgainst += homeGoals;
  if (homeGoals > awayGoals) {
    home.won += 1;
    away.lost += 1;
    home.points += 3;
  } else if (homeGoals < awayGoals) {
    away.won += 1;
    home.lost += 1;
    away.points += 3;
  } else {
    home.drawn += 1;
    away.drawn += 1;
    home.points += 1;
    away.points += 1;
  }
}

export function sortTableRows(rows: FixtureTableRow[]): FixtureTableRow[] {
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.name.localeCompare(b.name),
  );
}

/**
 * Klasemen dari jadwal + hasil nyata. `managerClubId` = klub manajer:
 * fixture yang melibatkannya HANYA dihitung bila ada hasil nyata di
 * `results` (idempotent per fixtureId). Fixture antar klub lain yang
 * tanggalnya sudah lewat dihitung dari hasil simulasi deterministik.
 * `legacyTable` (opsional, dari migrasi karier lama) dipakai sebagai
 * titik awal — barisnya dijumlahkan sebelum hasil baru diterapkan.
 */
export function computeLeagueTable(
  clubs: { id: string; name: string }[],
  fixtures: SeasonFixture[],
  results: CareerMatchResult[],
  currentDate: string,
  managerClubId: string | null,
  legacyTable?: Record<
    string,
    { played: number; won: number; drawn: number; lost: number; goalsFor: number; goalsAgainst: number; points: number }
  >,
): FixtureTableRow[] {
  const rows = new Map<string, FixtureTableRow>();
  for (const club of clubs) {
    const row = emptyRow(club);
    const legacy = legacyTable?.[club.id];
    if (legacy) {
      row.played = legacy.played;
      row.won = legacy.won;
      row.drawn = legacy.drawn;
      row.lost = legacy.lost;
      row.goalsFor = legacy.goalsFor;
      row.goalsAgainst = legacy.goalsAgainst;
      row.points = legacy.points;
    }
    rows.set(club.id, row);
  }
  const realByFixture = new Map(results.map((r) => [r.fixtureId, r]));
  for (const fixture of fixtures) {
    // Batch 1 ROOT: hasil HARI INI ikut dihitung (date <= currentDate).
    // Dulu `date >= currentDate` dikecualikan, jadi hasil laga hari ini
    // baru tampil setelah Continue — klasemen hub tidak pernah bergerak
    // di hari pertandingan.
    if (fixture.date > currentDate) continue; // pekan belum lewat
    const real = realByFixture.get(fixture.id);
    if (real) {
      applyResult(rows, real.homeClubId, real.awayClubId, real.homeGoals, real.awayGoals);
      continue;
    }
    const involvesManager =
      managerClubId !== null &&
      (fixture.homeClubId === managerClubId || fixture.awayClubId === managerClubId);
    if (involvesManager) continue; // laga manajer yang belum dimainkan: jangan disimulasi
    const sim = simulatedFixtureResult(fixture);
    applyResult(rows, fixture.homeClubId, fixture.awayClubId, sim.homeGoals, sim.awayGoals);
  }
  return sortTableRows([...rows.values()]);
}
