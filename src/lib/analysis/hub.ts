// COACHLINE — Data Hub: agregasi riwayat + rekomendasi berbasis data.
//
// Semua rekomendasi dihitung dari statistik TERSIMPAN yang nyata
// (MatchStats engine / event log). Setiap rekomendasi mencantumkan
// angka ukurnya. Bila tidak ada pertandingan dengan detail lengkap,
// hub menampilkan W/D/L + gol dari hasil tersimpan saja dan berkata
// jujur bahwa rekomendasi belum bisa dibuat — bukan rekomendasi karangan.

import type { StoredMatchResult } from "@/app/play/types";
import type { MatchDetail } from "@/lib/analysis/types";
import type { MatchState } from "@/lib/engine/live/types";
import { averageStats } from "./aggregate";
import type { TeamMatchAverages } from "./aggregate";

export interface HubSummary {
  totalMatches: number;
  matchesWithDetail: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Rata-rata tim SENDIRI (team index 0 = tim pertama di tiap detail). */
  homeAverages: TeamMatchAverages | null;
  /** Rata-rata LAWAN dari pertandingan yang sama. */
  opponentAverages: TeamMatchAverages | null;
}

export interface HubRecommendation {
  id: string;
  title: string;
  /** Angka ukur yang mendasarinya — SELALU dari data nyata. */
  evidence: string;
  action: string;
  severity: "high" | "medium" | "low";
}

export interface HubTrend {
  metric: string;
  /** Nilai 3 laga terakhir vs 3 laga sebelumnya (atau semua bila <6). */
  recent: number;
  previous: number;
  direction: "up" | "down" | "flat";
  goodWhenUp: boolean;
}

/**
 * Agregasi hub. CATATAN: "tim sendiri" di sini = tim index 0 dari tiap
 * pertandingan (home). Untuk Quick Match itu tim yang dipilih sebagai
 * kandang; untuk Career Match itu tim kandang fixture — belum tentu
 * klub manajer. UI menampilkan label ini jujur.
 */
export function aggregateHub(
  results: StoredMatchResult[],
  details: Map<string, MatchDetail>,
): HubSummary {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  const states: MatchState[] = [];
  for (const r of results) {
    const [h, a] = r.score;
    goalsFor += h;
    goalsAgainst += a;
    if (h > a) wins += 1;
    else if (h === a) draws += 1;
    else losses += 1;
    const d = details.get(r.matchId);
    if (d) states.push(d.state);
  }
  return {
    totalMatches: results.length,
    matchesWithDetail: states.length,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    homeAverages: averageStats(states, 0),
    opponentAverages: averageStats(states, 1),
  };
}

/**
 * Rekomendasi pertandingan berikutnya dari kelemahan yang TERUKUR.
 * Ambang batas eksplisit di bawah — ubah hanya dengan alasan.
 */
export function buildRecommendations(
  summary: HubSummary,
  states: MatchState[],
): HubRecommendation[] {
  const recs: HubRecommendation[] = [];
  const avg = summary.homeAverages;
  const opp = summary.opponentAverages;
  if (!avg || states.length === 0) return recs;

  if (avg.passAccuracy < 78) {
    recs.push({
      id: "passing",
      title: "Akurasi operan rendah",
      evidence: `Akurasi operan rata-rata ${avg.passAccuracy}% dari ${avg.matches} laga (ambang 78%).`,
      action:
        "Latih Passing & sirkulasi bola; pertimbangkan tempo lebih lambat dan operan pendek di taktik berikutnya.",
      severity: "high",
    });
  }
  if (avg.shots >= 8 && avg.xG < 0.8) {
    recs.push({
      id: "finishing",
      title: "Banyak tembak, sedikit peluang berkualitas",
      evidence: `${avg.shots} tembakan/laga tapi hanya ${avg.xG} xG/laga.`,
      action:
        "Latih Finishing & work ball into box — kurangi tembakan jarak jauh, ciptakan peluang di dalam kotak.",
      severity: "high",
    });
  }
  if (avg.xGConceded > 1.5) {
    recs.push({
      id: "defence-xg",
      title: "Lawan terlalu mudah menciptakan peluang",
      evidence: `xG lawan rata-rata ${avg.xGConceded}/laga (ambang 1,5).`,
      action:
        "Latih marking & garis bertahan; pertimbangkan garis bertahan lebih rendah dan pressing lebih disiplin.",
      severity: "high",
    });
  }
  if (avg.fouls > 12) {
    recs.push({
      id: "discipline",
      title: "Terlalu banyak pelanggaran",
      evidence: `${avg.fouls} pelanggaran/laga (ambang 12).`,
      action:
        "Turunkan agresivitas tekel (tackling 'Hati-hati'/'Normal') dan latih positioning bertahan.",
      severity: "medium",
    });
  }
  if (avg.possession < 45) {
    recs.push({
      id: "possession",
      title: "Sulit menguasai bola",
      evidence: `Penguasaan rata-rata ${avg.possession}% (ambang 45%).`,
      action:
        "Latih penguasaan bola & bangun serangan dari belakang; pertimbangkan formasi dengan gelandang tambahan.",
      severity: "medium",
    });
  }
  if (opp && opp.corners > 5 && avg.corners < 3) {
    recs.push({
      id: "setpiece",
      title: "Kalah duel bola mati",
      evidence: `Lawan rata-rata ${opp.corners} sepak pojok/laga vs ${avg.corners} untuk tim sendiri.`,
      action:
        "Latih marking saat sepak pojok & manfaatkan bola mati menyerang (target man di tiang jauh).",
      severity: "medium",
    });
  }
  // Tembakan lawan dari dalam kotak (dari koordinat event shot).
  const concededShots = states.flatMap((s) =>
    s.events.filter((e) => e.type === "shot" && e.team === 1 && e.x !== undefined),
  );
  if (concededShots.length >= 5) {
    const inBox = concededShots.filter((e) => {
      // Gawang home di x=0 (babak 1) — pakai jarak ke gawang terdekat.
      const d = Math.min(e.x as number, 105 - (e.x as number));
      return d < 16.5;
    }).length;
    const share = Math.round((inBox / concededShots.length) * 100);
    if (share >= 60) {
      recs.push({
        id: "box-defence",
        title: "Lawan terlalu sering menembak dari dalam kotak",
        evidence: `${share}% tembakan lawan (${inBox}/${concededShots.length}) berasal dari dalam kotak penalti.`,
        action:
          "Latih marking sayap & bek tengah — tutup ruang crossing dan blok tembakan di dalam kotak.",
        severity: "high",
      });
    }
  }
  if (recs.length === 0) {
    recs.push({
      id: "all-good",
      title: "Tidak ada kelemahan menonjol",
      evidence: `Dari ${avg.matches} laga: penguasaan ${avg.possession}%, xG ${avg.xG}/laga, akurasi operan ${avg.passAccuracy}%.`,
      action:
        "Pertahankan taktik saat ini; pantau tren setelah 2–3 laga berikutnya.",
      severity: "low",
    });
  }
  return recs.sort((a, b) => {
    const rank = { high: 0, medium: 1, low: 2 };
    return rank[a.severity] - rank[b.severity];
  });
}

/**
 * Tren sederhana: 3 laga terakhir vs sebelumnya.
 * `states` HARUS sudah terurut kronologis (terlama → terbaru) oleh
 * pemanggil — MatchState tidak menyimpan tanggal main.
 */
export function buildTrends(states: MatchState[]): HubTrend[] {
  if (states.length < 2) return [];
  const recent = states.slice(-3);
  const previous = states.slice(0, Math.max(0, states.length - 3));
  const avgOf = (list: MatchState[], f: (s: MatchState) => number) =>
    list.length === 0
      ? 0
      : list.reduce((a, s) => a + f(s), 0) / list.length;
  const mk = (
    metric: string,
    f: (s: MatchState) => number,
    goodWhenUp: boolean,
  ): HubTrend => {
    const r = avgOf(recent, f);
    const p = previous.length > 0 ? avgOf(previous, f) : r;
    const direction =
      Math.abs(r - p) < 0.01 ? "flat" : r > p ? "up" : "down";
    return {
      metric,
      recent: Math.round(r * 100) / 100,
      previous: Math.round(p * 100) / 100,
      direction,
      goodWhenUp,
    };
  };
  return [
    mk("xG", (s) => s.stats.xG[0], true),
    mk("xG lawan", (s) => s.stats.xG[1], false),
    mk("Penguasaan %", (s) => s.stats.possession[0], true),
    mk("Akurasi operan %", (s) => s.stats.passAccuracy[0], true),
  ];
}
