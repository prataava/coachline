// Unit test engine live COACHLINE — set-piece & aturan:
// corner, throw-in, goal kick, free kick, penalti, pelanggaran + kartu,
// adu penalti.

import { describe, expect, it } from "vitest";
import {
  createLiveMatch,
  getState,
  liveStep,
  __debug,
} from "../../src/lib/engine/live";
import type { LiveMatch } from "../../src/lib/engine/live";
import { stepSeconds, testConfig } from "./live-helpers";

function stepUntil(
  m: LiveMatch,
  pred: (s: ReturnType<typeof getState>) => boolean,
  maxSeconds: number,
): ReturnType<typeof getState> {
  let s = getState(m);
  let elapsed = 0;
  while (!pred(s) && elapsed < maxSeconds) {
    liveStep(m, 500);
    elapsed += 0.5;
    s = getState(m);
  }
  return s;
}

describe("bola keluar: corner / throw-in / goal kick", () => {
  it("bola melewati garis gawang (sentuhan terakhir bek) -> corner + dieksekusi", () => {
    const m = createLiveMatch(testConfig({ seed: 51 }));
    stepSeconds(m, 2);
    // Bola melaju keluar melewati garis gawang DI LUAR mulut gawang
    // (y=20), sentuhan terakhir bek lawan -> corner.
    __debug.setBall(m, 103, 20, 0, 6, 0, 0, 1);
    const s = stepUntil(
      m,
      (st) => st.events.some((e) => e.type === "corner"),
      5,
    );
    expect(s.events.some((e) => e.type === "corner")).toBe(true);
    expect(s.stats.corners[0]).toBeGreaterThanOrEqual(1);
    // Corner dieksekusi: bola kembali hidup di dalam lapangan.
    const s2 = stepUntil(
      m,
      (st) => st.ball.ownerId !== null || st.ball.x < 100,
      8,
    );
    expect(s2.ball.x).toBeLessThan(105);
  });

  it("bola melewati garis samping -> throw-in + dieksekusi", () => {
    const m = createLiveMatch(testConfig({ seed: 53 }));
    stepSeconds(m, 2);
    __debug.setBall(m, 60, 66, 0, 0, 6, 0, 1);
    const s = stepUntil(
      m,
      (st) => st.events.some((e) => e.type === "throwin"),
      5,
    );
    expect(s.events.some((e) => e.type === "throwin")).toBe(true);
    const s2 = stepUntil(m, (st) => st.ball.ownerId !== null, 8);
    expect(s2.ball.ownerId).not.toBeNull();
  });

  it("bola melewati garis gawang (sentuhan terakhir penyerang) -> goal kick", () => {
    const m = createLiveMatch(testConfig({ seed: 55 }));
    stepSeconds(m, 2);
    __debug.setBall(m, 103, 20, 0, 6, 0, 0, 0);
    const s = stepUntil(
      m,
      (st) => st.events.some((e) => e.type === "goalkick"),
      5,
    );
    expect(s.events.some((e) => e.type === "goalkick")).toBe(true);
    const s2 = stepUntil(m, (st) => st.ball.ownerId !== null, 8);
    expect(s2.ball.ownerId).not.toBeNull();
  });
});

describe("pelanggaran + kartu (tekel AI alami)", () => {
  it(
    "tekel agresif + pressing tinggi menghasilkan foul dan kartu",
    () => {
    let fouls = 0;
    let cards = 0;
    for (const seed of [61, 62, 63]) {
      const cfg = testConfig({ seed, durationMinutes: 4 });
      cfg.tactics.pressing = 1.0;
      cfg.tactics.tackling = "aggressive";
      cfg.awayTactics = { ...cfg.tactics };
      const m = createLiveMatch(cfg);
      stepUntil(m, (st) => st.phase === "ended", 400);
      const s = getState(m);
      fouls += s.stats.fouls[0] + s.stats.fouls[1];
      cards += s.events.filter(
        (e) => e.type === "yellow" || e.type === "red",
      ).length;
    }
    expect(fouls).toBeGreaterThanOrEqual(1);
    expect(cards).toBeGreaterThanOrEqual(1);
    },
    60000,
  );

  it("free kick dieksekusi setelah pelanggaran (bukan lompat hasil)", () => {
    let sawFreekickExecution = false;
    for (const seed of [61, 62, 63, 64, 65]) {
      const cfg = testConfig({ seed, durationMinutes: 4 });
      cfg.tactics.pressing = 1.0;
      cfg.tactics.tackling = "aggressive";
      cfg.awayTactics = { ...cfg.tactics };
      const m = createLiveMatch(cfg);
      const s = stepUntil(
        m,
        (st) => st.events.some((e) => e.type === "freekick"),
        400,
      );
      if (!s.events.some((e) => e.type === "freekick")) continue;
      // Setelah free kick, bola harus kembali hidup (bukan diam di titik).
      const s2 = stepUntil(m, (st) => st.ball.ownerId !== null, 10);
      if (s2.ball.ownerId !== null) {
        sawFreekickExecution = true;
        break;
      }
    }
    expect(sawFreekickExecution).toBe(true);
  });
});

describe("penalti in-play", () => {
  it("penalti dieksekusi lewat fisika: gol / penyelamatan / meleset, lalu lanjut main", () => {
    let resolved = 0;
    for (const seed of [71, 72, 73, 74, 75]) {
      const m = createLiveMatch(testConfig({ seed }));
      stepSeconds(m, 2);
      __debug.awardPenalty(m, 0);
      const s = stepUntil(
        m,
        (st) => {
          const ev = st.events.filter((e) => e.type === "goal" || e.type === "save" || e.type === "goalkick" || e.type === "corner");
          // Penalti selesai bila ada gol/save, atau bola keluar setelahnya.
          return ev.length > 0 && st.events.some((e) => e.type === "penalty");
        },
        12,
      );
      const goal = s.events.some((e) => e.type === "goal");
      const save = s.events.some((e) => e.type === "save");
      const out = s.events.some((e) => e.type === "goalkick" || e.type === "corner");
      if (goal || save || out) resolved += 1;
      // Permainan berlanjut (bukan macet di penalti).
      const s2 = getState(m);
      expect(["playing", "extratime", "halftime", "fulltime"]).toContain(s2.phase);
    }
    expect(resolved).toBeGreaterThanOrEqual(4);
  });
});

describe("adu penalti", () => {
  it("knockout seri sampai akhir ET -> shootout selesai dengan pemenang", () => {
    const m = createLiveMatch(
      testConfig({ seed: 81, durationMinutes: 2, knockout: true }),
    );
    // Lompat ke ujung ET babak 4 dengan skor seri.
    __debug.setHalf(m, 4);
    __debug.setClock(m, 199);
    __debug.setScore(m, 0, 0);
    const s = stepUntil(m, (st) => st.phase === "penalties", 10);
    expect(s.phase).toBe("penalties");
    const end = stepUntil(m, (st) => st.phase === "ended", 180);
    expect(end.phase).toBe("ended");
    const kicks = (m as unknown as { shootout: { kicks: { result: string }[] } }).shootout.kicks;
    const decided = kicks.filter((k) => k.result !== "pending");
    expect(decided.length).toBeGreaterThanOrEqual(6);
    expect(
      end.events.some((e) => e.description.includes("Adu penalti selesai")),
    ).toBe(true);
    // Skor akhir shootout menentukan pemenang (tidak seri).
    expect(end.score[0]).not.toBe(end.score[1]);
  });
});
