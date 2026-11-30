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
    awayTackles: tackles,
    awayInterceptions: 0,
    awayFouls: fouls,
    awayPossession: poss,
    awayShots: shots,
    awayXg: 0,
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
