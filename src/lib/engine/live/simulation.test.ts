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

describe("adu penalti — daur ulang penendang sudden death (Batch B4)", () => {
  /**
   * Skenario: laga knockout 2 menit dipaksa seri 0-0 sampai adu penalti,
   * lalu tiap tendangan DIPAKSA hasilnya lewat fisika bola (bukan
   * mengarang skor): bola diletakkan melewati garis gawang di dalam
   * mulut gawang = gol, di luar mulut = meleset. Pola: 12 ronde pertama
   * kedua tim sama-sama gol (12-12), ronde 13 home gol + away meleset.
   * Tiap tim hanya punya 11 penendang (10 lapangan + kiper) — tanpa
   * daur ulang, tendangan ke-12 tiap tim jatuh ke `!shooter` dan
   * endShootout menulis winner "Seri" dengan 22 tendangan.
   */
  function scriptedOutcome(kickIndex: number): "goal" | "miss" {
    // Tendangan 0..23 = ronde 1-12, kedua tim gol. Tendangan 24 = home
    // ronde 13 gol, 25 = away ronde 13 meleset -> 13-12, ada pemenang.
    if (kickIndex === 25) return "miss";
    return "goal";
  }

  it("sudden death panjang (13 ronde): penendang didaur ulang, ada pemenang — tidak pernah Seri", () => {
    const home = getSquad("man-utd-1998-99")!;
    const away = getSquad("arsenal-2003-04")!;
    const cfg = buildClassicMatchConfig(home, away, {
      seed: 104,
      durationMinutes: 2,
    });
    const m = createLiveMatch({ ...cfg, knockout: true });
    liveStep(m, 3000); // lewati kickoff

    // Paksa seri sampai adu penalti (pola uji yang sudah ada).
    // Langkah KECIL (50 ms) selama extra time: satu langkah 1000 ms ×
    // timeScale 10 = 10 detik sim — cukup untuk menyelesaikan tendangan
    // pertama sebelum fase penalti sempat teramati (run sebelumnya:
    // snapshot pertama sudah berisi tendangan yang selesai alami, bisa
    // berupa penyelamatan, sehingga asumsi skor 0-0 runtuh). Dengan
    // 50 ms (= 0,5 detik sim) per langkah, flip ke penalti tertangkap
    // sebelum setup 1,2 detik selesai — belum ada tendangan yang jalan.
    // Extra time laga 2 menit hanya 2×20 detik sim, jadi ~80 langkah.
    let guard = 0;
    while (getState(m).phase !== "penalties" && guard < 500) {
      const st = getState(m);
      if (st.phase === "playing" || st.phase === "extratime") {
        __debug.setScore(m, 0, 0);
      }
      liveStep(m, st.phase === "extratime" ? 50 : 1000);
      guard += 1;
    }
    expect(getState(m).phase).toBe("penalties");

    // getState mengekspos shootout ke UI (Batch B4).
    const first = getState(m);
    expect(first.shootout).not.toBeNull();
    // BUKAN bug engine: langkah drive 1000 ms × timeScale 10 = 10 detik
    // sim per panggilan, jadi tendangan pertama bisa sudah selesai
    // sebelum snapshot penalti pertama teramati (skor [1,0] di run ini).
    // Yang diuji di sini adalah KONSISTENSI snapshot dengan tendangan
    // yang sudah tercatat — bukan asumsi skor masih 0-0.
    const g0 = first.shootout!.kicks.filter(
      (k) => k.team === 0 && k.result === "goal",
    ).length;
    const g1 = first.shootout!.kicks.filter(
      (k) => k.team === 1 && k.result === "goal",
    ).length;
    expect(first.shootout!.score).toEqual([g0, g1]);
    // Semua tendangan yang sudah terjadi harus gol (atau masih pending)
    // — pola naskah di bawah (tendangan 25 satu-satunya meleset)
    // bergantung pada itu; bila ada yang gagal alami, test ini gagal
    // keras di sini, bukan diam-diam menggeser pola.
    expect(
      first.shootout!.kicks.every(
        (k) => k.result === "goal" || k.result === "pending",
      ),
    ).toBe(true);
    expect(first.shootout!.round).toBeGreaterThanOrEqual(1);
    expect(first.shootout!.currentShooterId).not.toBeNull();
    expect(first.shootout!.currentShooterName).not.toBeNull();

    // Jalankan shootout dengan hasil tiap tendangan dipaksa.
    let forcedIndex = -1;
    let midSnapshot: ReturnType<typeof getState> | null = null;
    guard = 0;
    while (getState(m).phase === "penalties" && guard < 5000) {
      const st = getState(m);
      const so = st.shootout;
      if (so) {
        // Snapshot tengah: tangkap saat 5 tendangan SUDAH selesai
        // (bukan sekadar 5 tendangan ter-dorong — tendangan ke-5 masih
        // pending saat kicks.length pertama kali menjadi 5, sehingga
        // skornya masih 2-2 bukan 3-2).
        if (
          so.kicks.length === 5 &&
          !midSnapshot &&
          so.kicks[4].result !== "pending"
        )
          midSnapshot = st;
        const last = so.kicks[so.kicks.length - 1];
        if (
          so.stage === "kick" &&
          last &&
          last.result === "pending" &&
          forcedIndex !== so.kicks.length - 1
        ) {
          forcedIndex = so.kicks.length - 1;
          const dir = m.attackDir[so.currentTeam];
          const outcome = scriptedOutcome(forcedIndex);
          __debug.setBall(
            m,
            dir > 0 ? 106 : -1,
            outcome === "goal" ? GOAL_Y_CENTER : GOAL_Y_CENTER + 10,
            0.5,
            dir * 5,
            0,
            0,
            so.currentTeam,
          );
        }
      }
      // Langkah SANGAT kecil (10 ms = 0,1 detik sim): tendangan penalti
      // terbang ~0,5 detik dari titik ke gawang — dengan langkah 50 ms
      // satu panggilan liveStep bisa mengeksekusi DAN menyelesaikan
      // tendangan sebelum loop sempat memaksakan hasilnya (run
      // sebelumnya: 1 dari 5 tendangan pertama lolos tanpa dipaksa dan
      // diselamatkan kiper). Dengan 10 ms, loop mengamati status
      // pending beberapa kali sebelum bola sampai ke gawang.
      liveStep(m, 10);
      guard += 1;
    }

    // Snapshot tengah: setelah 5 tendangan (H gol, A gol, H gol, A gol,
    // H gol) skor penalti 3-2, ronde 3, penendang aktif terisi.
    expect(midSnapshot).not.toBeNull();
    expect(midSnapshot!.shootout!.score).toEqual([3, 2]);
    expect(midSnapshot!.shootout!.round).toBe(3);
    expect(midSnapshot!.shootout!.currentShooterId).not.toBeNull();
    expect(midSnapshot!.shootout!.currentShooterName).not.toBeNull();
    expect(midSnapshot!.shootout!.kicks).toHaveLength(5);

    // Shootout selesai karena ADA pemenang — bukan karena daftar habis.
    const end = getState(m);
    expect(end.phase).toBe("fulltime");
    expect(end.shootout).not.toBeNull();
    expect(end.shootout!.stage).toBe("done");
    expect(end.shootout!.score).toEqual([13, 12]);
    expect(end.shootout!.kicks).toHaveLength(26);
    // 13 tendangan per tim > 11 penendang: daur ulang TERBUKTI.
    expect(end.shootout!.kicks.filter((k) => k.team === 0)).toHaveLength(13);
    expect(end.shootout!.kicks.filter((k) => k.team === 1)).toHaveLength(13);
    // Skor agregat laga mencakup gol penalti.
    expect(end.score).toEqual([13, 12]);
    const doneEvent = end.events.find((e) =>
      e.description.startsWith("Adu penalti selesai"),
    );
    expect(doneEvent).toBeDefined();
    expect(doneEvent!.description).toContain("(13-12)");
    expect(doneEvent!.description).not.toContain("Seri");

    // Membeku di ended seperti laga biasa.
    guard = 0;
    while (getState(m).phase !== "ended" && guard < 200) {
      liveStep(m, 5000);
      guard += 1;
    }
    expect(getState(m).phase).toBe("ended");
    const frozen = getState(m);
    expect(frozen.phase).toBe("ended");
    expect(frozen.score).toEqual([13, 12]);
    expect(frozen.shootout!.score).toEqual([13, 12]);
    expect(frozen.shootout!.kicks).toHaveLength(26);
  });
});
