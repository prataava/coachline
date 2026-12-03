// COACHLINE — Unit test Coach Mode (Gelombang 2, agen COACH-MODE).
// Mencakup: definisi tweak (11 didukung engine, swap wingers jujur
// tidak didukung), deteksi Opponent Watch dari statistik, feedback
// shout dari delta statistik, dan reaksi touchline dari kejadian.
import { describe, expect, it } from "vitest";
import {
  SHOUTS,
  TACTICAL_TWEAKS,
  TEAM_TALKS,
  recommendTeamTalk,
  shoutCommand,
  teamTalkCommand,
} from "@/lib/coach/tweaks";
import {
  detectOpponentChanges,
  sampleFromStats,
  trailingPushSuggestion,
  type OpponentSample,
} from "@/lib/coach/opponent-watch";
import {
  describeShoutFeedback,
  type StatsSnapshot,
} from "@/lib/coach/shout-feedback";
import { reactionFromEvents } from "@/components/coach/Touchline";
import type { MatchEvent } from "@/lib/engine/live/types";

describe("Tactical Tweaks (spec §7, 12 tweak)", () => {
  it("berjumlah 12", () => {
    expect(TACTICAL_TWEAKS).toHaveLength(12);
  });

  it("11 tweak didukung engine dengan CoachCommand valid", () => {
    const supported = TACTICAL_TWEAKS.filter((t) => t.supported);
    expect(supported).toHaveLength(11);
    for (const t of supported) {
      expect(t.onCommand, t.id).toBeDefined();
      expect(t.onCommand!.type).toBe("tweak");
      expect(t.offCommand, t.id).toBeDefined();
    }
  });

  it("swap wingers jujur tidak didukung engine v1", () => {
    const swap = TACTICAL_TWEAKS.find((t) => t.id === "swap-wingers");
    expect(swap).toBeDefined();
    expect(swap!.supported).toBe(false);
    expect(swap!.onCommand).toBeUndefined();
    expect(swap!.unsupportedReason).toMatch(/engine v1/);
  });

  it("shout memakai 5 kind engine", () => {
    expect(SHOUTS.map((s) => s.kind)).toEqual([
      "get-stuck-in",
      "calm-down",
      "push-up",
      "focus",
      "demand-more",
    ]);
    expect(shoutCommand("push-up")).toEqual({
      type: "shout",
      payload: { kind: "push-up" },
    });
  });

  it("team talk memakai 3 kind engine + rekomendasi dari skor", () => {
    expect(TEAM_TALKS.map((t) => t.kind)).toEqual([
      "calm",
      "passionate",
      "demanding",
    ]);
    expect(teamTalkCommand("calm")).toEqual({
      type: "teamtalk",
      payload: { kind: "calm" },
    });
    expect(recommendTeamTalk(0, 2)).toBe("demanding");
    expect(recommendTeamTalk(3, 0)).toBe("calm");
    expect(recommendTeamTalk(1, 1)).toBe("passionate");
  });
});

function samplesFrom(
  points: [clock: number, tackles: number, fouls: number, poss: number, shots: number][],
): OpponentSample[] {
  return points.map(([clock, tackles, fouls, poss, shots]) => ({
    clock,
    oppTackles: tackles,
    oppInterceptions: 0,
    oppFouls: fouls,
    oppPossession: poss,
    oppShots: shots,
    oppXg: 0,
  }));
}

describe("Opponent Watch", () => {
  it("mendeteksi lawan menaikkan pressing dari laju tekel", () => {
    // Jendela 1 (0–300 dtk): 4 tekel. Jendela 2 (300–600): 12 tekel.
    const samples = samplesFrom([
      [0, 0, 0, 50, 0],
      [150, 2, 0, 50, 0],
      [300, 4, 1, 50, 1],
      [450, 8, 1, 50, 1],
      [600, 12, 1, 50, 1],
    ]);
    const alerts = detectOpponentChanges(samples, 600, new Set());
    expect(alerts.map((a) => a.kind)).toContain("pressing-up");
    expect(alerts[0].inferredFromStats).toBe(true);
  });

  it("tidak memicu alert dari noise kecil", () => {
    const samples = samplesFrom([
      [0, 0, 0, 50, 0],
      [150, 1, 0, 50, 0],
      [300, 2, 0, 50, 0],
      [450, 3, 0, 50, 0],
      [600, 4, 0, 50, 0],
    ]);
    expect(detectOpponentChanges(samples, 600, new Set())).toEqual([]);
  });

  it("saran lawan tertinggal hanya di babak 2 saat kalah", () => {
    expect(trailingPushSuggestion(2000, 10, 2, 0, 2)).not.toBeNull();
    expect(trailingPushSuggestion(200, 10, 2, 0, 1)).toBeNull();
    expect(trailingPushSuggestion(2000, 10, 0, 0, 2)).toBeNull();
  });

  it("saran lawan tertinggal dibaca dari sisi tim pengguna", () => {
    // Pengguna kandang (default): lawan tertinggal 2-0 -> memicu.
    expect(trailingPushSuggestion(2000, 10, 2, 0, 2, 0)).not.toBeNull();
    // Pengguna kandang, pengguna yang tertinggal 0-2 -> tidak memicu.
    expect(trailingPushSuggestion(2000, 10, 0, 2, 2, 0)).toBeNull();
    // KASUS LIVE 3 Des 2026: pengguna TANDANG, lawan (kandang) unggul
    // 3-2 di babak 2 -> TIDAK boleh memicu "Lawan tertinggal".
    expect(trailingPushSuggestion(2715, 90, 3, 2, 2, 1)).toBeNull();
    // Pengguna tandang, lawan (kandang) tertinggal 0-2 -> memicu,
    // dan skor di detail tetap urutan kandang-tandang (0-2).
    const awayUser = trailingPushSuggestion(2000, 10, 0, 2, 2, 1);
    expect(awayUser).not.toBeNull();
    expect(awayUser!.title).toMatch(/Lawan tertinggal/);
    expect(awayUser!.detail).toMatch(/Lawan tertinggal 0-2/);
    // Pengguna tandang, imbang -> tidak memicu.
    expect(trailingPushSuggestion(2000, 10, 1, 1, 2, 1)).toBeNull();
    // Tanpa argumen userSide = perilaku lama (pengguna kandang).
    expect(trailingPushSuggestion(2000, 10, 2, 0, 2)).not.toBeNull();
    expect(trailingPushSuggestion(2000, 10, 0, 2, 2)).toBeNull();
  });

  it("sampling statistik lawan memakai indeks lawan, bukan selalu tandang", () => {
    const stats = (homeTackles: number, awayTackles: number) => ({
      possession: [55, 45] as [number, number],
      shots: [3, 1] as [number, number],
      shotsOnTarget: [1, 0] as [number, number],
      xG: [0.8, 0.2] as [number, number],
      passAccuracy: [85, 78] as [number, number],
      tackles: [homeTackles, awayTackles] as [number, number],
      interceptions: [2, 5] as [number, number],
      fouls: [4, 6] as [number, number],
      corners: [2, 1] as [number, number],
      offsides: [1, 0] as [number, number],
    });
    // Default (lawan = tandang): membaca indeks 1.
    const def = sampleFromStats(600, stats(9, 4));
    expect(def.oppTackles).toBe(4);
    expect(def.oppPossession).toBe(45);
    // Lawan = kandang (pengguna tandang): membaca indeks 0.
    const home = sampleFromStats(600, stats(9, 4), 0);
    expect(home.oppTackles).toBe(9);
    expect(home.oppPossession).toBe(55);
    expect(home.oppInterceptions).toBe(2);
  });

  it("alert pressing lawan tandang tidak salah membaca tim pengguna", () => {
    // Kandang menaikkan pressing (tekel 0->4->12), tandang datar.
    // Bila pengguna TANDANG, alert pressing-up HARUS memicu dari
    // statistik kandang; bila sampel diambil dari tandang (bug lama),
    // tidak ada alert.
    const mkStats = (homeTackles: number) => ({
      possession: [50, 50] as [number, number],
      shots: [0, 0] as [number, number],
      shotsOnTarget: [0, 0] as [number, number],
      xG: [0, 0] as [number, number],
      passAccuracy: [80, 80] as [number, number],
      tackles: [homeTackles, 1] as [number, number],
      interceptions: [0, 0] as [number, number],
      fouls: [0, 0] as [number, number],
      corners: [0, 0] as [number, number],
      offsides: [0, 0] as [number, number],
    });
    const clocks = [0, 150, 300, 450, 600];
    const homeTackles = [0, 2, 4, 8, 12];
    const oppSamples = clocks.map((c, i) =>
      sampleFromStats(c, mkStats(homeTackles[i]), 0),
    );
    const alerts = detectOpponentChanges(oppSamples, 600, new Set());
    expect(alerts.map((a) => a.kind)).toContain("pressing-up");
    const awaySamples = clocks.map((c, i) =>
      sampleFromStats(c, mkStats(homeTackles[i])),
    );
    expect(detectOpponentChanges(awaySamples, 600, new Set())).toEqual([]);
  });
});

describe("Shout feedback", () => {
  const snap = (over: Partial<StatsSnapshot>): StatsSnapshot => ({
    clock: 0,
    tackles: 5,
    interceptions: 3,
    fouls: 4,
    shots: 2,
    shotsOnTarget: 1,
    passAccuracy: 80,
    xG: 0.5,
    ...over,
  });

  it("positif bila metrik relevan membaik", () => {
    const fb = describeShoutFeedback(
      "get-stuck-in",
      snap({}),
      snap({ tackles: 9, interceptions: 6 }),
    );
    expect(fb.verdict).toBe("positif");
    expect(fb.details.join(" ")).toMatch(/tekel \+4/);
  });

  it("netral bila tidak ada perubahan terukur", () => {
    const fb = describeShoutFeedback("calm-down", snap({}), snap({}));
    expect(fb.verdict).toBe("netral");
  });

  it("negatif bila metrik relevan memburuk", () => {
    const fb = describeShoutFeedback(
      "calm-down",
      snap({}),
      snap({ fouls: 8 }),
    );
    expect(fb.verdict).toBe("negatif");
  });
});

describe("Reaksi touchline", () => {
  const ev = (
    over: Partial<MatchEvent>,
  ): MatchEvent => ({
    id: "ev-1",
    minute: 10,
    second: 0,
    type: "goal",
    team: 0,
    description: "Gol",
    ...over,
  });

  it("gol home = merayakan", () => {
    expect(reactionFromEvents([ev({})], 601)).toBe("celebrating");
  });

  it("kartu kuning untuk home = memprotes", () => {
    expect(
      reactionFromEvents([ev({ type: "yellow", team: 0 })], 601),
    ).toBe("protesting");
  });

  it("tanpa kejadian baru = mengamati", () => {
    expect(reactionFromEvents([ev({})], 900)).toBe("watching");
    expect(reactionFromEvents([], 100)).toBe("watching");
  });
});
