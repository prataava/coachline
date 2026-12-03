// COACHLINE — Unit test: atribusi pencetak gol (Item 5 fix-all).
// Kiper TIDAK PERNAH tercatat sebagai pencetak gol permainan terbuka.
//
// Akar penyebab (live 3 Des 2026: Gabriel Slonina di Quick Match,
// Peter Schmeichel di Classic Match): tepisan kiper ke belakang
// melewati garis gawang sendiri diklasifikasi "goal" oleh
// classifyOutOfBounds, lalu checkOutOfBounds memanggil
// onGoal(m, lastTouchTeam) — gol dikreditkan KE tim kiper dengan
// pencetak kiper itu sendiri. Skor dan pencetak sama-sama salah.
// Perbaikan: tim pencetak ditentukan dari garis gawang yang dilewati,
// pencetak dipilih lewat pickGoalScorer (penembak / pemain lapangan /
// tanpa nama), dan sentuhan terakhir tim bertahan dilabeli
// "gol bunuh diri" tanpa playerId.
import { describe, expect, it } from "vitest";
import {
  __debug,
  GOAL_Y_CENTER,
  createLiveMatch,
  getState,
  liveStep,
} from "@/lib/engine/live";
import type { LiveMatch } from "@/lib/engine/live";
import { buildClassicMatchConfig, getSquad } from "@/lib/data/legends";

/** Classic Match Man Utd 1998/99 (Schmeichel) vs Arsenal 2003/04. */
function makeClassic(seed: number, durationMinutes = 10): LiveMatch {
  const home = getSquad("man-utd-1998-99")!;
  const away = getSquad("arsenal-2003-04")!;
  const m = createLiveMatch(
    buildClassicMatchConfig(home, away, { seed, durationMinutes }),
  );
  liveStep(m, 3000); // lewati kickoff (deadBall timer 1 dtk)
  return m;
}

function gkOf(m: LiveMatch, team: 0 | 1) {
  return __debug
    .players(m)
    .find((p) => p.team === team && p.position === "GK")!;
}

function fwOf(m: LiveMatch, team: 0 | 1) {
  return __debug
    .players(m)
    .find((p) => p.team === team && p.position === "FW")!;
}

/**
 * Pasang bola liar tepat di depan garis gawang tim 0 (x=0), melaju ke
 * dalam gawang. Kiper dipindah ke tengah agar tidak merebut bola
 * sebelum melewati garis — yang diuji atribusi golnya, bukan posisi
 * kiper. lastTouchId dipasang lewat giveBall sebelum setBall.
 */
function looseBallIntoOwnNet(m: LiveMatch, lastTouchId: string): void {
  const gk = gkOf(m, 0);
  __debug.teleport(m, gk.id, 52, GOAL_Y_CENTER);
  __debug.giveBall(m, lastTouchId);
  const toucher = __debug.player(m, lastTouchId)!;
  __debug.setBall(m, 0.4, GOAL_Y_CENTER, 0.5, -12, 0, 0, toucher.team);
  liveStep(m, 500);
}

function goalEvents(m: LiveMatch) {
  return getState(m).events.filter((e) => e.type === "goal");
}

describe("laga berakhir — liveStep pasca-\"ended\" tidak mengubah apa pun (Bug 2)", () => {
  /** Jalankan laga sampai phase === "ended". */
  function runToEnded(m: LiveMatch): void {
    let guard = 0;
    while (getState(m).phase !== "ended" && guard < 200) {
      liveStep(m, 5000);
      guard += 1;
    }
    expect(getState(m).phase).toBe("ended");
  }

  it("600x liveStep setelah ended: skor, jam, bola, pemain, dan semua event membeku", () => {
    const m = makeClassic(101, 10);
    runToEnded(m);
    const before = getState(m);
    const goalsBefore = goalEvents(m).length;

    // Simulasikan loop halaman yang terus berjalan pasca-laga berakhir:
    // 600 tick x 500 ms (timeScale 10 -> 3000 dtk waktu sim). Sebelum
    // perbaikan, tiap tick menjalankan satu substep "ended" (AI + fisika
    // + checkOutOfBounds) dan gol susulan menit 90:00 bisa masuk.
    for (let i = 0; i < 600; i++) liveStep(m, 500);

    const after = getState(m);
    expect(after.phase).toBe("ended");
    expect(after.score).toEqual(before.score);
    expect(after.clockSeconds).toBe(before.clockSeconds);
    expect(after.events).toEqual(before.events);
    expect(after.ball).toEqual(before.ball);
    expect(after.players).toEqual(before.players);
    expect(goalEvents(m)).toHaveLength(goalsBefore);
    // Tidak ada event Full time kedua.
    expect(after.events.filter((e) => e.type === "fulltime")).toHaveLength(1);
  });

  it("gol di menit akhir sebelum fulltime tetap tercatat dan bertahan", () => {
    const m = makeClassic(102, 10);
    // Babak 2, 10 detik sebelum peluit akhir (paruh = 300 dtk).
    __debug.setHalf(m, 2);
    __debug.setClock(m, 590);
    const fw = fwOf(m, 1);
    const goalsBefore = goalEvents(m).length;

    looseBallIntoOwnNet(m, fw.id);

    const st = getState(m);
    expect(st.score).toEqual([0, 1]);
    expect(goalEvents(m)).toHaveLength(goalsBefore + 1);
    // Gol bertahan sampai laga benar-benar berakhir.
    runToEnded(m);
    const end = getState(m);
    expect(end.phase).toBe("ended");
    expect(end.score).toEqual([0, 1]);
    expect(goalEvents(m)).toHaveLength(goalsBefore + 1);
  });

  it("adu penalti tetap berjalan sampai selesai, lalu membeku di ended", () => {
    const home = getSquad("man-utd-1998-99")!;
    const away = getSquad("arsenal-2003-04")!;
    const cfg = buildClassicMatchConfig(home, away, {
      seed: 103,
      durationMinutes: 2,
    });
    const m = createLiveMatch({ ...cfg, knockout: true });
    liveStep(m, 3000); // lewati kickoff
    // Paksa seri di setiap akhir babak agar laga sampai ke adu penalti.
    let sawPenalties = false;
    let guard = 0;
    while (getState(m).phase !== "ended" && guard < 500) {
      const st = getState(m);
      if (st.phase === "penalties") sawPenalties = true;
      if (st.phase === "playing" || st.phase === "extratime") {
        __debug.setScore(m, 0, 0);
      }
      liveStep(m, 1000);
      guard += 1;
    }
    expect(sawPenalties).toBe(true);
    expect(getState(m).phase).toBe("ended");

    const before = getState(m);
    const goalsBefore = goalEvents(m).length;
    for (let i = 0; i < 300; i++) liveStep(m, 500);
    const after = getState(m);
    expect(after.phase).toBe("ended");
    expect(after.score).toEqual(before.score);
    expect(after.events).toEqual(before.events);
    expect(goalEvents(m)).toHaveLength(goalsBefore);
  });
});

describe("atribusi pencetak gol — kiper tidak pernah tercatat (Item 5)", () => {
  it("tepisan kiper ke gawang sendiri: gol untuk lawan, tanpa pencetak kiper, label gol bunuh diri", () => {
    const m = makeClassic(1);
    const gk = gkOf(m, 0);
    expect(gk.name).toContain("Schmeichel");
    const goalsBefore = goalEvents(m).length;

    looseBallIntoOwnNet(m, gk.id);

    const st = getState(m);
    expect(st.score).toEqual([0, 1]); // gol untuk Arsenal, bukan Man Utd
    const goals = goalEvents(m);
    expect(goals).toHaveLength(goalsBefore + 1);
    const goal = goals[goals.length - 1];
    expect(goal.team).toBe(1);
    expect(goal.playerId).toBeUndefined(); // bukan gol atas nama kiper
    expect(goal.description).toContain("gol bunuh diri");
    expect(goal.description).toContain("Schmeichel");
    expect(goal.description).not.toContain(" — Peter Schmeichel (");
  });

  it("sentuhan terakhir penyerang lawan: gol dikreditkan ke penyerang itu", () => {
    const m = makeClassic(2);
    const fw = fwOf(m, 1);
    expect(fw.position).toBe("FW");
    expect(fw.team).toBe(1);

    looseBallIntoOwnNet(m, fw.id);

    const st = getState(m);
    expect(st.score).toEqual([0, 1]);
    const goal = goalEvents(m)[goalEvents(m).length - 1];
    expect(goal.team).toBe(1);
    expect(goal.playerId).toBe(fw.id);
    expect(goal.description).toContain(fw.name);
    expect(goal.description).not.toContain("gol bunuh diri");
  });

  it("tembakan tepat sasaran ditepis kiper masuk gawang: gol penembak, bukan kiper", () => {
    const m = makeClassic(3);
    const gk = gkOf(m, 0);
    const shooter = fwOf(m, 1);

    // lastTouch = kiper (tepisan), lastShot = tembakan tepat sasaran.
    __debug.teleport(m, gk.id, 52, GOAL_Y_CENTER);
    __debug.giveBall(m, gk.id);
    __debug.setBall(m, 0.4, GOAL_Y_CENTER, 0.5, -12, 0, 0, 0);
    __debug.setShot(m, shooter.id, true);
    liveStep(m, 500);

    const st = getState(m);
    expect(st.score).toEqual([0, 1]);
    const goal = goalEvents(m)[goalEvents(m).length - 1];
    expect(goal.team).toBe(1);
    expect(goal.playerId).toBe(shooter.id);
    expect(goal.description).toContain(shooter.name);
    expect(goal.description).not.toContain("gol bunuh diri");
  });

  it("tembakan tidak tepat sasaran ditepis masuk: gol bunuh diri, penembak tidak dikreditkan", () => {
    const m = makeClassic(4);
    const gk = gkOf(m, 0);
    const shooter = fwOf(m, 1);

    __debug.teleport(m, gk.id, 52, GOAL_Y_CENTER);
    __debug.giveBall(m, gk.id);
    __debug.setBall(m, 0.4, GOAL_Y_CENTER, 0.5, -12, 0, 0, 0);
    __debug.setShot(m, shooter.id, false);
    liveStep(m, 500);

    const st = getState(m);
    expect(st.score).toEqual([0, 1]);
    const goal = goalEvents(m)[goalEvents(m).length - 1];
    expect(goal.team).toBe(1);
    expect(goal.playerId).toBeUndefined();
    expect(goal.description).toContain("gol bunuh diri");
    expect(goal.description).toContain("Schmeichel");
  });

  it(
    "sapuan laga penuh (3 seed x 90 menit): tidak ada gol atas nama kiper, pencetak selalu pemain lapangan tim pencetak",
    { timeout: 180000 },
    () => {
    for (const seed of [11, 22, 33]) {
      const m = makeClassic(seed, 90);
      let guard = 0;
      while (getState(m).phase !== "ended" && guard < 200) {
        liveStep(m, 30000);
        guard += 1;
      }
      const st = getState(m);
      const byId = new Map(__debug.players(m).map((p) => [p.id, p]));
      for (const e of st.events.filter((e) => e.type === "goal")) {
        if (!e.playerId) continue;
        const scorer = byId.get(e.playerId);
        expect(scorer).toBeDefined();
        expect(scorer!.position).not.toBe("GK");
        expect(scorer!.team).toBe(e.team);
      }
      // Jumlah event gol per tim cocok dengan skor akhir.
      const g0 = st.events.filter(
        (e) => e.type === "goal" && e.team === 0,
      ).length;
      const g1 = st.events.filter(
        (e) => e.type === "goal" && e.team === 1,
      ).length;
      expect([g0, g1]).toEqual([st.score[0], st.score[1]]);
    }
    },
  );
});
