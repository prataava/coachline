// COACHLINE — Coach Mode: Opponent Watch.
//
// Engine live v1 TIDAK melaporkan perubahan taktik lawan secara langsung
// (tactics away tidak pernah dimutasi engine; AI lawan belum punya
// "filosofi" per klub — lihat README engine). Modul ini mendeteksi
// perubahan perilaku lawan dari STATISTIK LIVE yang terlihat di
// MatchState, memakai jendela bergulir 5 menit sim — dan memberi label
// jujur "terdeteksi dari statistik" pada setiap alert, bukan klaim bahwa
// engine melaporkan perubahan taktik.
//
// Cara kerja: halaman match mengambil sampel statistik lawan tiap >=30
// detik sim. Fungsi ini membandingkan laju (per 5 menit) jendela
// terakhir dengan jendela sebelumnya. Ambang dipilih agar noise laga
// pendek tidak memicu alert palsu.

import type { MatchStats } from "@/lib/engine/live/types";

export interface OpponentSample {
  /** Detik sim. */
  clock: number;
  /**
   * Statistik LAWAN — indeks tim lawan (1 - userSide), BUKAN selalu
   * tandang. Bila tim pengguna tandang, ini statistik kandang.
   * Dinamai `opp*` (bukan `away*`) supaya orientasinya eksplisit.
   */
  oppTackles: number;
  oppInterceptions: number;
  oppFouls: number;
  oppPossession: number;
  oppShots: number;
  oppXg: number;
}

/**
 * Ambil sampel statistik lawan.
 * `opponentSide` = indeks tim lawan (0 kandang / 1 tandang), default 1
 * = perilaku lama (lawan diasumsikan tandang). Pemanggil yang tahu sisi
 * tim pengguna mengoper `1 - userSide`.
 */
export function sampleFromStats(
  clockSeconds: number,
  stats: MatchStats,
  opponentSide: 0 | 1 = 1,
): OpponentSample {
  return {
    clock: clockSeconds,
    oppTackles: stats.tackles[opponentSide],
    oppInterceptions: stats.interceptions[opponentSide],
    oppFouls: stats.fouls[opponentSide],
    oppPossession: stats.possession[opponentSide],
    oppShots: stats.shots[opponentSide],
    oppXg: stats.xG[opponentSide],
  };
}

export type OpponentAlertKind =
  | "pressing-up"
  | "aggressive"
  | "possession-up"
  | "attacking-up"
  | "trailing-push";

export interface OpponentAlert {
  /** Kunci dedupe (satu alert per kind per pertandingan, kecuali reset). */
  kind: OpponentAlertKind;
  clock: number;
  title: string;
  detail: string;
  /** Saran respons — label tombol + perintah tweak yang diterapkan. */
  suggestionLabel: string;
  /** ID tweak (lihat TACTICAL_TWEAKS) yang diterapkan bila saran diklik. */
  suggestionTweakId:
    | "direct"
    | "line-drop"
    | "pressing-down"
    | "wider"
    | "urgency-up";
  /** Selalu true: deteksi berasal dari statistik live, bukan laporan engine. */
  inferredFromStats: true;
}

/** Panjang jendela perbandingan (detik sim) = 5 menit. */
const WINDOW_SECONDS = 300;

/** Laju per 5 menit untuk sebuah metrik dalam jendela [from, to]. */
function ratePerWindow(
  samples: OpponentSample[],
  from: number,
  to: number,
  pick: (s: OpponentSample) => number,
): number | null {
  const inWindow = samples.filter((s) => s.clock >= from && s.clock <= to);
  if (inWindow.length < 2) return null;
  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  const span = last.clock - first.clock;
  if (span < 60) return null;
  return ((pick(last) - pick(first)) / span) * WINDOW_SECONDS;
}

/**
 * Rata-rata LEVEL sebuah metrik dalam jendela [from, to] — untuk metrik
 * yang memang berupa level (mis. persentase penguasaan bola), BUKAN
 * counter kumulatif. ratePerWindow TIDAK boleh dipakai untuk level:
 * selisih persentase antar sampel lalu dikali 300/detik menghasilkan
 * angka tak bermakna yang bisa negatif ("penguasaan bola lawan naik
 * dari -70% menjadi -5%").
 */
function levelInWindow(
  samples: OpponentSample[],
  from: number,
  to: number,
  pick: (s: OpponentSample) => number,
): number | null {
  const inWindow = samples.filter((s) => s.clock >= from && s.clock <= to);
  if (inWindow.length < 2) return null;
  const span = inWindow[inWindow.length - 1].clock - inWindow[0].clock;
  if (span < 60) return null;
  return (
    inWindow.reduce((sum, s) => sum + pick(s), 0) / inWindow.length
  );
}

function levelDelta(
  samples: OpponentSample[],
  clock: number,
  pick: (s: OpponentSample) => number,
): { prev: number; curr: number } | null {
  const curr = levelInWindow(samples, clock - WINDOW_SECONDS, clock, pick);
  const prev = levelInWindow(
    samples,
    clock - 2 * WINDOW_SECONDS,
    clock - WINDOW_SECONDS,
    pick,
  );
  if (curr === null || prev === null) return null;
  return { prev, curr };
}

function rateDelta(
  samples: OpponentSample[],
  clock: number,
  pick: (s: OpponentSample) => number,
): { prev: number; curr: number } | null {
  const curr = ratePerWindow(samples, clock - WINDOW_SECONDS, clock, pick);
  const prev = ratePerWindow(
    samples,
    clock - 2 * WINDOW_SECONDS,
    clock - WINDOW_SECONDS,
    pick,
  );
  if (curr === null || prev === null) return null;
  return { prev, curr };
}

/**
 * Bandingkan dua jendela 5 menit terakhir dan kembalikan alert baru.
 * `alreadyRaised` = kind yang sudah pernah ditampilkan (dedupe).
 */
export function detectOpponentChanges(
  samples: OpponentSample[],
  clock: number,
  alreadyRaised: Set<OpponentAlertKind>,
): OpponentAlert[] {
  const alerts: OpponentAlert[] = [];
  const raise = (a: OpponentAlert) => {
    if (!alreadyRaised.has(a.kind)) alerts.push(a);
  };

  // 1. Lawan menaikkan pressing: laju tekel+intersepsi naik >=50% (min +3).
  const press = rateDelta(
    samples,
    clock,
    (s) => s.oppTackles + s.oppInterceptions,
  );
  if (press && press.curr >= press.prev * 1.5 && press.curr - press.prev >= 3) {
    raise({
      kind: "pressing-up",
      clock,
      title: "Lawan menaikkan pressing",
      detail: `Tekel + intersepsi lawan naik dari ${press.prev.toFixed(1)} menjadi ${press.curr.toFixed(1)} per 5 menit. Terdeteksi dari statistik live.`,
      suggestionLabel: "Coba umpan lebih langsung",
      suggestionTweakId: "direct",
      inferredFromStats: true,
    });
  }

  // 2. Lawan bermain lebih agresif: laju pelanggaran naik >=100% (min +2).
  const fouls = rateDelta(samples, clock, (s) => s.oppFouls);
  if (fouls && fouls.curr >= fouls.prev * 2 && fouls.curr - fouls.prev >= 2) {
    raise({
      kind: "aggressive",
      clock,
      title: "Lawan bermain lebih agresif",
      detail: `Pelanggaran lawan naik dari ${fouls.prev.toFixed(1)} menjadi ${fouls.curr.toFixed(1)} per 5 menit. Terdeteksi dari statistik live.`,
      suggestionLabel: "Turunkan garis, jaga bola",
      suggestionTweakId: "line-drop",
      inferredFromStats: true,
    });
  }

  // 3. Lawan menguasai bola lebih banyak: penguasaan naik >=12 poin.
  // Penguasaan adalah LEVEL (persentase 0–100), bukan counter — bandingkan
  // rata-rata persentase tiap jendela 5 menit, bukan laju perubahannya
  // (laju persentase bisa negatif dan tak bermakna).
  const poss = levelDelta(samples, clock, (s) => s.oppPossession);
  if (poss && poss.curr - poss.prev >= 12) {
    raise({
      kind: "possession-up",
      clock,
      title: "Lawan menguasai permainan",
      detail: `Penguasaan bola lawan naik dari ${Math.round(poss.prev)}% menjadi ${Math.round(poss.curr)}% dalam 5 menit terakhir. Terdeteksi dari statistik live.`,
      suggestionLabel: "Lebarkan permainan",
      suggestionTweakId: "wider",
      inferredFromStats: true,
    });
  }

  // 4. Lawan lebih menyerang: laju tembakan naik (min +3 per 5 menit).
  const shots = rateDelta(samples, clock, (s) => s.oppShots);
  if (shots && shots.curr - shots.prev >= 3) {
    raise({
      kind: "attacking-up",
      clock,
      title: "Lawan lebih menyerang",
      detail: `Tembakan lawan naik dari ${shots.prev.toFixed(1)} menjadi ${shots.curr.toFixed(1)} per 5 menit. Terdeteksi dari statistik live.`,
      suggestionLabel: "Turunkan garis bertahan",
      suggestionTweakId: "line-drop",
      inferredFromStats: true,
    });
  }

  return alerts;
}

/**
 * Saran berbasis skor (BUKAN deteksi): lawan tertinggal di babak kedua
 * cenderung menaikkan garis. Dipanggil sekali saat kondisi terpenuhi.
 *
 * `userSide` = sisi tim pengguna (0 kandang / 1 tandang), default 0 =
 * perilaku lama. Kondisi memicu dibaca dari sisi pengguna: hanya bila
 * LAWAN yang tertinggal (skor lawan < skor pengguna). Teks detail tetap
 * menampilkan skor dalam urutan kandang-tandang (format standar laga).
 */
export function trailingPushSuggestion(
  clock: number,
  durationMinutes: number,
  homeScore: number,
  awayScore: number,
  half: 1 | 2,
  userSide: 0 | 1 = 0,
): OpponentAlert | null {
  if (half !== 2) return null;
  const userScore = userSide === 0 ? homeScore : awayScore;
  const opponentScore = userSide === 0 ? awayScore : homeScore;
  if (opponentScore >= userScore) return null;
  if (clock < durationMinutes * 30) return null; // baru setelah ~paruh babak 2
  return {
    kind: "trailing-push",
    clock,
    title: "Lawan tertinggal — waspada garis tinggi",
    detail: `Lawan tertinggal ${homeScore}-${awayScore} di babak kedua. Mereka cenderung menaikkan garis untuk mengejar gol — ruang di belakang terbuka. Ini saran berbasis skor, bukan deteksi taktik engine.`,
    suggestionLabel: "Umpan terobosan (lebih langsung)",
    suggestionTweakId: "direct",
    inferredFromStats: true,
  };
}
