// COACHLINE — Coach Mode: feedback shout.
//
// Engine live v1 tidak mengekspos reaksi pemain per individu (activeShout
// bersifat internal). Feedback di sini JUJUR dan terukur: membandingkan
// statistik tim 5 menit SEBELUM shout dengan 5 menit SETELAH shout
// (jendela efek shout di engine = 300 detik sim) dan melaporkan delta
// yang benar-benar terjadi. Bila tidak ada perubahan terukur, itu yang
// dilaporkan — bukan respons positif palsu.

import type { MatchStats } from "@/lib/engine/live/types";
import type { ShoutKind } from "./tweaks";

export interface StatsSnapshot {
  clock: number;
  tackles: number;
  interceptions: number;
  fouls: number;
  shots: number;
  shotsOnTarget: number;
  passAccuracy: number;
  xG: number;
}

export function snapshotHomeStats(
  clockSeconds: number,
  stats: MatchStats,
): StatsSnapshot {
  return {
    clock: clockSeconds,
    tackles: stats.tackles[0],
    interceptions: stats.interceptions[0],
    fouls: stats.fouls[0],
    shots: stats.shots[0],
    shotsOnTarget: stats.shotsOnTarget[0],
    passAccuracy: stats.passAccuracy[0],
    xG: stats.xG[0],
  };
}

export interface ShoutFeedback {
  /** "positif" | "netral" | "negatif" — dari delta metrik yang relevan. */
  verdict: "positif" | "netral" | "negatif";
  /** Kalimat feedback untuk UI. */
  text: string;
  /** Rincian delta (untuk ditampilkan). */
  details: string[];
}

/** Metrik utama yang diharapkan bergerak untuk tiap shout. */
const RELEVANT: Record<
  ShoutKind,
  { key: keyof StatsSnapshot; label: string; goodWhen: "up" | "down" }[]
> = {
  "get-stuck-in": [
    { key: "tackles", label: "tekel", goodWhen: "up" },
    { key: "interceptions", label: "intersepsi", goodWhen: "up" },
  ],
  "calm-down": [{ key: "fouls", label: "pelanggaran", goodWhen: "down" }],
  "push-up": [
    { key: "shots", label: "tembakan", goodWhen: "up" },
    { key: "xG", label: "xG", goodWhen: "up" },
  ],
  focus: [
    { key: "interceptions", label: "intersepsi", goodWhen: "up" },
    { key: "passAccuracy", label: "akurasi umpan", goodWhen: "up" },
  ],
  "demand-more": [
    { key: "tackles", label: "tekel", goodWhen: "up" },
    { key: "shots", label: "tembakan", goodWhen: "up" },
  ],
};

export function describeShoutFeedback(
  kind: ShoutKind,
  before: StatsSnapshot,
  after: StatsSnapshot,
): ShoutFeedback {
  const metrics = RELEVANT[kind];
  const details: string[] = [];
  let good = 0;
  let bad = 0;

  for (const m of metrics) {
    const b = before[m.key];
    const a = after[m.key];
    const delta = a - b;
    const improved =
      m.goodWhen === "up" ? delta > 0 : delta < 0;
    const worsened =
      m.goodWhen === "up" ? delta < 0 : delta > 0;
    if (improved) good++;
    if (worsened) bad++;
    const shown =
      m.key === "xG" || m.key === "passAccuracy"
        ? delta.toFixed(1)
        : `${delta > 0 ? "+" : ""}${delta}`;
    details.push(`${m.label} ${shown} (dari ${m.key === "xG" ? b.toFixed(2) : b} menjadi ${m.key === "xG" ? a.toFixed(2) : a})`);
  }

  const verdict: ShoutFeedback["verdict"] =
    good > bad ? "positif" : bad > good ? "negatif" : "netral";
  const text =
    verdict === "positif"
      ? "Tim merespons dengan baik — statistik 5 menit setelah shout membaik."
      : verdict === "negatif"
        ? "Tim belum merespons — statistik 5 menit setelah shout justru memburuk."
        : "Respons tim datar — tidak ada perubahan terukur dalam 5 menit setelah shout.";
  return { verdict, text, details };
}
