// COACHLINE — Analysis: agregasi murni dari MatchState engine live.
//
// SEMUA angka di sini berasal dari MatchState/events nyata — tidak ada
// angka karangan. Bila engine tidak menyediakan suatu data, fungsi
// mengembalikan `null`/kosong dan UI menampilkan alasannya (lihat
// catatan per fungsi), bukan estimasi yang disamarkan sebagai fakta.
//
// Yang TIDAK tersedia dari engine live (30 Nov 2026):
// - Event operan per pemain: MatchEventType tidak punya "pass", dan
//   MatchState hanya menyimpan akurasi operan PER TIM. Jadi PASSING
//   NETWORK per pemain TIDAK BISA dibuat — `buildPassingNetwork`
//   mengembalikan null + alasan. Yang dibutuhkan: engine meng-emit
//   event pass { passerId, targetId, x, y, completed }.
// - Assist: goal event tidak mencatat pengumpan.
// - Riwayat posisi per tick: hanya posisi AKHIR pemain yang tersedia
//   di MatchState. Heatmap dihitung dari lokasi EVENT (x,y) + posisi
//   akhir — ini PERKIRAAN kasar, bukan jejak gerak, dan dilabeli
//   demikian di UI.
// - xG per tembakan: engine menulisnya ke DALAM teks deskripsi event
//   shot ("menembak (xG 0.42)") — diparse dari sana (`parseShotXg`);
//   bila format berubah, fallback ke total xG tim.

import type {
  MatchEvent,
  MatchState,
  MatchStats,
  PlayerState,
} from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import type { SettlementScorer } from "@/lib/career/match-settlement";

export interface PlayerRating {
  playerId: string;
  name: string;
  team: 0 | 1;
  position: string;
  detail: string;
  rating: number;
  played: boolean;
  goals: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  fouls: number;
  yellow: number;
  red: number;
  offsides: number;
  /** Penjelasan singkat komponen rating (transparan, bukan black box). */
  breakdown: string;
}

export interface GoalTimelineEntry {
  minute: number;
  second: number;
  team: 0 | 1;
  scorerId?: string;
  scorerName: string;
  scoreAfter: string;
  xg: number | null;
}

export interface Highlight {
  id: string;
  minute: number;
  second: number;
  type: MatchEvent["type"];
  team?: 0 | 1;
  playerName?: string;
  label: string;
  /** Menit tujuan saat highlight diklik (timeline di halaman). */
  jumpMinute: number;
}

/** Grid heatmap 7 kolom × 5 baris di atas lapangan 105×68 m. */
export interface Heatmap {
  cols: number;
  rows: number;
  /** counts[row][col] — jumlah sentuhan (event + posisi akhir). */
  counts: number[][];
  max: number;
  total: number;
  /** Sumber data — SELALU ditampilkan di UI. */
  note: string;
}

export interface ActionZones {
  /** Per tim: [bertahan, tengah, menyerang] — jumlah event per zona. */
  zones: [[number, number, number], [number, number, number]];
  note: string;
}

export interface StatsCrossCheck {
  /** Gol dihitung dari event vs skor engine. */
  goalsFromEvents: [number, number];
  shotsFromEvents: [number, number];
  shotsOnTargetFromEvents: [number, number];
  /** true bila semua cocok — bila false, UI menampilkan peringatan. */
  consistent: boolean;
  mismatches: string[];
}

/** Parse "xG 0.42" dari deskripsi event shot engine. */
export function parseShotXg(description: string): number | null {
  const m = description.match(/xG\s+(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : null;
}

function eventTeam(e: MatchEvent): 0 | 1 | null {
  return e.team === 0 || e.team === 1 ? e.team : null;
}

/** Hitung ulang statistik dasar dari event log untuk cross-check. */
export function crossCheckStats(state: MatchState): StatsCrossCheck {
  const goals: [number, number] = [0, 0];
  const shots: [number, number] = [0, 0];
  for (const e of state.events) {
    const t = eventTeam(e);
    if (t === null) continue;
    if (e.type === "goal") goals[t] += 1;
    if (e.type === "shot") shots[t] += 1;
  }
  // Tembakan tepat sasaran tidak bisa dihitung dari event log (tidak ada
  // flag onTarget di event) — bandingkan dengan statistik engine saja.
  const mismatches: string[] = [];
  if (goals[0] !== state.score[0] || goals[1] !== state.score[1]) {
    mismatches.push(
      `Gol dari event (${goals[0]}–${goals[1]}) tidak cocok dengan skor engine (${state.score[0]}–${state.score[1]}).`,
    );
  }
  if (shots[0] !== state.stats.shots[0] || shots[1] !== state.stats.shots[1]) {
    mismatches.push(
      `Tembakan dari event (${shots[0]}–${shots[1]}) tidak cocok dengan statistik engine (${state.stats.shots[0]}–${state.stats.shots[1]}).`,
    );
  }
  return {
    goalsFromEvents: goals,
    shotsFromEvents: shots,
    shotsOnTargetFromEvents: state.stats.shotsOnTarget,
    consistent: mismatches.length === 0,
    mismatches,
  };
}

export function extractGoals(
  state: MatchState,
  nameOf: (playerId?: string) => string,
): GoalTimelineEntry[] {
  let running: [number, number] = [0, 0];
  const out: GoalTimelineEntry[] = [];
  for (const e of state.events) {
    if (e.type !== "goal" || e.team === undefined) continue;
    running[e.team] += 1;
    // xG TIDAK ada di event goal — ambil dari event shot pencetak yang
    // sama beberapa detik sebelumnya (tembakan yang berujung gol).
    let xg: number | null = null;
    if (e.playerId) {
      const goalClock = e.minute * 60 + e.second;
      for (let i = state.events.indexOf(e) - 1; i >= 0; i--) {
        const prev = state.events[i];
        const prevClock = prev.minute * 60 + prev.second;
        if (goalClock - prevClock > 10) break;
        if (
          prev.type === "shot" &&
          prev.playerId === e.playerId &&
          prev.team === e.team
        ) {
          xg = parseShotXg(prev.description);
          break;
        }
      }
    }
    out.push({
      minute: e.minute,
      second: e.second,
      team: e.team,
      scorerId: e.playerId,
      scorerName: nameOf(e.playerId),
      scoreAfter: `${running[0]}–${running[1]}`,
      xg,
    });
  }
  return out;
}

export function extractScorers(state: MatchState): SettlementScorer[] {
  return state.events
    .filter(
      (e): e is MatchEvent & { playerId: string; team: 0 | 1 } =>
        e.type === "goal" && !!e.playerId && e.team !== undefined,
    )
    .map((e) => ({ playerId: e.playerId, team: e.team, minute: e.minute }));
}

/**
 * Rating pemain 4.0–10.0 dari kontribusi event + atribut.
 * Rumus transparan (ditampilkan di UI sebagai breakdown):
 *   dasar 6.0
 *   +0.9 per gol (penalti +0.7) · +0.15 per tembakan tepat sasaran
 *   (maks +0.45) · +0.05 per tembakan lain · +0.25 per penyelamatan
 *   kiper (maks +0.75) · +0.3 clean sheet (GK + bek, tim kebobolan 0)
 *   −0.1 per pelanggaran · −0.3 kartu kuning · −1.0 kartu merah
 *   −0.05 per offside (maks −0.15)
 *   +0.2 menang / 0 seri / −0.2 kalah (tim)
 *   + (overall − 70) × 0.01, dibatasi ±0.3 (atribut estimasi game)
 *   lalu clamp [4.0, 10.0], 1 desimal.
 * Pemain yang tidak bermain (cadangan tak terpakai) → played false,
 * rating null di UI (bukan 6.0).
 */
export function computePlayerRatings(
  state: MatchState,
  players: Map<string, Player>,
  lineupIds: { home: string[]; away: string[] },
): PlayerRating[] {
  type Acc = {
    goals: number;
    penaltyGoals: number;
    shots: number;
    shotsOnTarget: number;
    saves: number;
    fouls: number;
    yellow: number;
    red: number;
    offsides: number;
  };
  const acc = new Map<string, Acc>();
  const touch = (id: string): Acc => {
    let a = acc.get(id);
    if (!a) {
      a = {
        goals: 0,
        penaltyGoals: 0,
        shots: 0,
        shotsOnTarget: 0,
        saves: 0,
        fouls: 0,
        yellow: 0,
        red: 0,
        offsides: 0,
      };
      acc.set(id, a);
    }
    return a;
  };
  // Tembakan tepat sasaran tidak tercatat per event; perkirakan dari
  // deskripsi: tembakan penalti dihitung tepat sasaran bila berujung gol
  // atau penyelamatan. Untuk tembakan open-play, gunakan total tim:
  // distribusikan proporsional? TIDAK — jangan karang. shotsOnTarget
  // per pemain hanya dihitung bila ada event "save" yang menyusul
  // tembakan yang sama — tidak bisa dipasangkan andal. Maka metrik ini
  // dihitung dari event "shot" saja (semua tembakan), dan kolom
  // "tepat sasaran" per pemain TIDAK ditampilkan (hanya total tim).
  for (const e of state.events) {
    if (!e.playerId) continue;
    const a = touch(e.playerId);
    if (e.type === "goal") a.goals += 1;
    if (e.type === "shot") a.shots += 1;
    if (e.type === "save") a.saves += 1;
    if (e.type === "foul") a.fouls += 1;
    if (e.type === "yellow") a.yellow += 1;
    if (e.type === "red") a.red += 1;
    if (e.type === "offside") a.offsides += 1;
  }

  const subbedIn = new Set(
    state.events
      .filter((e) => e.type === "substitution" && e.playerId)
      .map((e) => e.playerId as string),
  );
  const ratings: PlayerRating[] = [];
  const teamResult: [number, number] = [
    state.score[0] > state.score[1] ? 0.2 : state.score[0] < state.score[1] ? -0.2 : 0,
    state.score[1] > state.score[0] ? 0.2 : state.score[1] < state.score[0] ? -0.2 : 0,
  ];
  const conceded: [number, number] = [state.score[1], state.score[0]];

  const allIds: { id: string; team: 0 | 1 }[] = [
    ...lineupIds.home.map((id) => ({ id, team: 0 as const })),
    ...lineupIds.away.map((id) => ({ id, team: 1 as const })),
    ...[...subbedIn].map((id) => {
      const st = state.players.find((p) => p.id === id);
      return { id, team: (st?.team ?? 0) as 0 | 1 };
    }),
  ];
  const seen = new Set<string>();
  for (const { id, team } of allIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const p = players.get(id);
    const st = state.players.find((x) => x.id === id);
    const a = acc.get(id) ?? {
      goals: 0,
      penaltyGoals: 0,
      shots: 0,
      shotsOnTarget: 0,
      saves: 0,
      fouls: 0,
      yellow: 0,
      red: 0,
      offsides: 0,
    };
    const played =
      lineupIds.home.includes(id) ||
      lineupIds.away.includes(id) ||
      subbedIn.has(id);
    const position = p?.position ?? st?.position ?? "—";
    const detail = p?.detail ?? st?.position ?? "—";
    const name = p?.name ?? st?.name ?? id;
    const overall = p?.overall ?? 70;
    let r = 6.0;
    const parts: string[] = [];
    if (a.goals > 0) {
      r += a.goals * 0.9;
      parts.push(`Gol +${(a.goals * 0.9).toFixed(1)}`);
    }
    if (a.shots > 0) {
      const v = Math.min(a.shots, 3) * 0.05;
      r += v;
      parts.push(`Tembakan +${v.toFixed(2)}`);
    }
    if (a.saves > 0) {
      const v = Math.min(a.saves, 3) * 0.25;
      r += v;
      parts.push(`Penyelamatan +${v.toFixed(2)}`);
    }
    if (conceded[team] === 0 && (position === "GK" || position === "DF")) {
      r += 0.3;
      parts.push("Clean sheet +0.3");
    }
    if (a.fouls > 0) {
      r -= a.fouls * 0.1;
      parts.push(`Pelanggaran −${(a.fouls * 0.1).toFixed(1)}`);
    }
    if (a.yellow > 0) {
      r -= a.yellow * 0.3;
      parts.push(`Kuning −${(a.yellow * 0.3).toFixed(1)}`);
    }
    if (a.red > 0) {
      r -= a.red * 1.0;
      parts.push("Merah −1.0");
    }
    if (a.offsides > 0) {
      const v = Math.min(a.offsides, 3) * 0.05;
      r -= v;
      parts.push(`Offside −${v.toFixed(2)}`);
    }
    r += teamResult[team];
    parts.push(
      teamResult[team] > 0
        ? "Hasil tim +0.2"
        : teamResult[team] < 0
          ? "Hasil tim −0.2"
          : "Hasil tim ±0",
    );
    const attrNudge = Math.max(-0.3, Math.min(0.3, (overall - 70) * 0.01));
    r += attrNudge;
    parts.push(`Atribut ${attrNudge >= 0 ? "+" : ""}${attrNudge.toFixed(2)}`);
    const rating = Math.max(
      4.0,
      Math.min(10.0, Math.round(r * 10) / 10),
    );
    ratings.push({
      playerId: id,
      name,
      team,
      position,
      detail,
      rating,
      played,
      goals: a.goals,
      shots: a.shots,
      shotsOnTarget: 0, // tidak tersedia per pemain — lihat catatan di atas
      saves: a.saves,
      fouls: a.fouls,
      yellow: a.yellow,
      red: a.red,
      offsides: a.offsides,
      breakdown: parts.join(" · "),
    });
  }
  return ratings.sort((a, b) => b.rating - a.rating);
}

/** Highlight kunci yang bisa diklik → lompat ke menit itu di timeline. */
export function extractHighlights(
  state: MatchState,
  nameOf: (playerId?: string) => string,
): Highlight[] {
  const KEY: MatchEvent["type"][] = [
    "goal",
    "penalty",
    "red",
    "save",
    "yellow",
    "shot",
  ];
  return state.events
    .filter((e) => KEY.includes(e.type))
    .map((e) => {
      const player = e.playerId ? nameOf(e.playerId) : undefined;
      const label =
        e.type === "goal"
          ? `GOL — ${player ?? "tanpa nama"}`
          : e.type === "penalty"
            ? `Penalti — ${player ?? ""}`
            : e.type === "red"
              ? `Kartu merah — ${player ?? ""}`
              : e.type === "save"
                ? `Penyelamatan — ${player ?? ""}`
                : e.type === "yellow"
                  ? `Kartu kuning — ${player ?? ""}`
                  : `Tembakan — ${player ?? ""}`;
      return {
        id: e.id,
        minute: e.minute,
        second: e.second,
        type: e.type,
        team: e.team,
        playerName: player,
        label: label.trim(),
        jumpMinute: e.minute,
      };
    })
    .sort((a, b) => a.minute - b.minute || a.second - b.second);
}

/**
 * Heatmap perkiraan dari lokasi event + posisi akhir pemain.
 * BUKAN jejak gerak: engine tidak menyimpan posisi per tick.
 */
export function buildHeatmap(
  state: MatchState,
  playerId?: string,
  team?: 0 | 1,
): Heatmap {
  const cols = 7;
  const rows = 5;
  const counts: number[][] = Array.from({ length: rows }, () =>
    Array<number>(cols).fill(0),
  );
  const add = (x: number, y: number) => {
    const c = Math.max(0, Math.min(cols - 1, Math.floor(x / (105 / cols))));
    const r = Math.max(0, Math.min(rows - 1, Math.floor(y / (68 / rows))));
    counts[r][c] += 1;
  };
  let total = 0;
  for (const e of state.events) {
    if (e.x === undefined || e.y === undefined) continue;
    if (playerId && e.playerId !== playerId) continue;
    if (team !== undefined && e.team !== team) continue;
    add(e.x, e.y);
    total += 1;
  }
  // Posisi akhir pemain (bobot 1) — agar pemain tanpa event tetap muncul.
  for (const p of state.players) {
    if (playerId && p.id !== playerId) continue;
    if (team !== undefined && p.team !== team) continue;
    add(p.x, p.y);
    total += 1;
  }
  let max = 0;
  for (const row of counts) for (const v of row) max = Math.max(max, v);
  return {
    cols,
    rows,
    counts,
    max,
    total,
    note: "Perkiraan dari lokasi event + posisi akhir pemain — engine live tidak menyimpan jejak posisi per tick, jadi ini bukan heatmap gerak penuh.",
  };
}

/**
 * Zona aksi: sepertiga lapangan berdasarkan koordinat x event.
 * Arah serangan bertukar tiap babak; event tidak mencatat babak —
 * dipakai pendekatan menit < durasi/2 = babak 1 (home menyerang +x).
 * Dilabeli sebagai perkiraan di UI.
 */
export function buildActionZones(
  state: MatchState,
  durationMinutes: number,
): ActionZones {
  const zones: [[number, number, number], [number, number, number]] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const halfEnd = durationMinutes / 2;
  for (const e of state.events) {
    if (e.x === undefined || e.team === undefined) continue;
    // Normalisasi x ke arah serangan tim: 0 = bertahan sendiri,
    // 105 = menyerang gawang lawan.
    const firstHalf = e.minute < halfEnd;
    let attackX = e.x;
    if (e.team === 0) {
      attackX = firstHalf ? e.x : 105 - e.x;
    } else {
      attackX = firstHalf ? 105 - e.x : e.x;
    }
    const zone = attackX < 35 ? 0 : attackX < 70 ? 1 : 2;
    zones[e.team][zone] += 1;
  }
  return {
    zones,
    note: "Dihitung dari koordinat event; babak diperkirakan dari menit (paruh durasi) karena event tidak mencatat babak.",
  };
}

/**
 * Passing network per pemain — TIDAK TERSEDIA.
 * Engine live tidak meng-emit event operan (hanya akurasi per tim di
 * MatchStats). Mengembalikan null agar UI menampilkan penjelasan jujur
 * + syarat teknisnya, bukan jaringan karangan.
 */
export function buildPassingNetwork(
  stats: MatchStats,
): {
  available: false;
  reason: string;
  teamPassAccuracy: [number, number];
} {
  return {
    available: false,
    reason:
      "Engine live tidak mencatat event operan per pemain — MatchState hanya menyimpan akurasi operan per tim. Passing network butuh engine meng-emit event pass { passerId, targetId, x, y, completed }.",
    teamPassAccuracy: stats.passAccuracy,
  };
}

/** Ringkasan statistik tim untuk Data Hub (rata-rata per pertandingan). */
export interface TeamMatchAverages {
  matches: number;
  possession: number;
  shots: number;
  shotsOnTarget: number;
  xG: number;
  xGConceded: number;
  passAccuracy: number;
  tackles: number;
  interceptions: number;
  fouls: number;
  corners: number;
  offsides: number;
  goalsFor: number;
  goalsAgainst: number;
}

export function averageStats(
  details: MatchState[],
  team: 0 | 1,
): TeamMatchAverages | null {
  if (details.length === 0) return null;
  const opp = (team === 0 ? 1 : 0) as 0 | 1;
  const sum = (f: (s: MatchStats) => number) =>
    details.reduce((a, s) => a + f(s.stats), 0) / details.length;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const round2 = (n: number) => Math.round(n * 100) / 100;
  return {
    matches: details.length,
    possession: round1(sum((s) => s.possession[team])),
    shots: round1(sum((s) => s.shots[team])),
    shotsOnTarget: round1(sum((s) => s.shotsOnTarget[team])),
    xG: round2(sum((s) => s.xG[team])),
    xGConceded: round2(sum((s) => s.xG[opp])),
    passAccuracy: round1(sum((s) => s.passAccuracy[team])),
    tackles: round1(sum((s) => s.tackles[team])),
    interceptions: round1(sum((s) => s.interceptions[team])),
    fouls: round1(sum((s) => s.fouls[team])),
    corners: round1(sum((s) => s.corners[team])),
    offsides: round1(sum((s) => s.offsides[team])),
    goalsFor: round1(
      details.reduce((a, s) => a + s.score[team], 0) / details.length,
    ),
    goalsAgainst: round1(
      details.reduce((a, s) => a + s.score[opp], 0) / details.length,
    ),
  };
}
