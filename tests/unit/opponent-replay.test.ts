// COACHLINE — Unit test: perekaman perintah adaptasi lawan + replay
// deterministik (perbaikan regresi 30 Nov 2026).
//
// Regresi: laporan analisis kehilangan statistik di semua laga penuh —
// replay deterministik menghasilkan skor berbeda dari laga asli karena
// (a) perintah adaptasi lawan (team talk half-time + tweak interval)
// diterapkan live tapi TIDAK tercatat, dan (b) replay memakai formasi +
// taktik away default, sementara laga live memakai formasi + taktik
// filosofi lawan. Perbaikan: shell merekam perintah (jam internal +
// perintah) ke konfigurasi tersimpan saat full-time, dan replay
// menerapkan perintah yang sama pada detik yang sama.
//
// Mencakup:
//  - runOpponentAdaptation mencatat perintah yang berhasil diterapkan
//    (jam internal engine) dan TIDAK mencatat perintah yang gagal.
//  - Laga live 2×5 menit (loop shell: step 1 dtk + adaptasi tiap tick)
//    direplay dengan perintah tercatat -> state akhir IDENTIK bit-per-bit.
//  - Replay TANPA perintah tercatat dan replay dengan perintah digeser
//    +60 dtk -> menyimpang dari laga asli (membuktikan perekaman +
//    timing adalah yang memperbaiki regresi).
//  - recordedOpponentCommands: mengurutkan, membuang entri rusak,
//    tahan JSON round-trip (jalur penyimpanan = localStorage).
import { describe, expect, it } from "vitest";
import {
  applyOpponentCommand,
  createLiveMatch,
  getState,
  liveStep,
} from "../../src/lib/engine/live";
import type {
  MatchConfig,
  RecordedOpponentCommand,
} from "../../src/lib/engine/live";
import {
  createOpponentAi,
  opponentBenchFromMatch,
  opponentTactics,
  runOpponentAdaptation,
} from "../../src/lib/play/opponent-ai";
import {
  recordedOpponentCommands,
  replayMatchSync,
} from "../../src/lib/analysis/replay";
import { testConfig } from "./live-helpers";

function overallMap(): Map<string, number> {
  const m = new Map<string, number>();
  for (const prefix of ["home", "away"]) {
    for (let i = 0; i < 11; i++) m.set(`${prefix}-p${i}`, 75);
    for (let i = 0; i < 3; i++) m.set(`${prefix}-b${i}`, 70);
  }
  return m;
}

/**
 * Konfigurasi seperti yang dipakai match shell live: formasi + taktik
 * away dari filosofi lawan (Liverpool = high-pressing 4-2-3-1), bukan
 * default generik.
 */
function shellLikeConfig(): MatchConfig {
  const { tactics } = opponentTactics("premier-league:liverpool");
  const base = testConfig({
    durationMinutes: 10,
    seed: 7,
    difficulty: "professional",
  });
  return {
    ...base,
    away: { ...base.away, formation: tactics.formation },
    awayTactics: tactics,
  };
}

/**
 * Mainkan laga seperti shell Coach Mode: step 1 dtk sim per tick,
 * evaluasi adaptasi lawan tiap tick, rekam perintah yang diterapkan.
 */
function playLiveMatch(cfg: MatchConfig) {
  const m = createLiveMatch(cfg);
  const ai = createOpponentAi("premier-league:liverpool");
  const record: RecordedOpponentCommand[] = [];
  let guard = 0;
  while (m.phase !== "ended" && guard < 10000) {
    liveStep(m, 1000);
    runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: cfg.difficulty,
      ourFormation: cfg.home.formation,
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
      record,
    });
    guard += 1;
  }
  expect(m.phase).toBe("ended");
  return { finalState: getState(m), record };
}

describe("perekaman perintah adaptasi lawan", () => {
  it("runOpponentAdaptation mencatat perintah + jam internal saat diterapkan", () => {
    const m = createLiveMatch(testConfig());
    // Away tertinggal 0-2 saat jeda babak (jam 65:00 di-setup uji).
    m.score = [2, 0];
    m.clockSeconds = 65 * 60;
    m.phase = "halftime";
    const ai = createOpponentAi("premier-league:liverpool");
    const record: RecordedOpponentCommand[] = [];
    const run = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
      record,
    });
    expect(run.commands).toHaveLength(1);
    expect(run.commands[0].type).toBe("teamtalk");
    expect(record).toHaveLength(1);
    expect(record[0].clockSeconds).toBe(65 * 60);
    expect(record[0].command.type).toBe("teamtalk");
  });

  it("perintah yang gagal diterapkan TIDAK dicatat", () => {
    const m = createLiveMatch(testConfig());
    m.score = [2, 0];
    m.clockSeconds = 65 * 60;
    m.phase = "halftime";
    const ai = createOpponentAi("premier-league:liverpool");
    const record: RecordedOpponentCommand[] = [];
    const run = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: () => {
        throw new Error("boom");
      },
      record,
    });
    expect(run.commands).toHaveLength(1);
    expect(record).toHaveLength(0);
  });

  it("tanpa array record, perilaku adaptasi tidak berubah", () => {
    const m = createLiveMatch(testConfig());
    m.score = [2, 0];
    m.clockSeconds = 65 * 60;
    m.phase = "halftime";
    const ai = createOpponentAi("premier-league:liverpool");
    const run = runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: "professional",
      ourFormation: "4-4-2",
      bench: opponentBenchFromMatch(m, overallMap()),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
    });
    expect(run.commands).toHaveLength(1);
    expect(m.activeShout?.kind).toBe("demand-more");
  });
});

describe("replay dengan perintah adaptasi tercatat", () => {
  it("laga live 2×5 mnt -> replay tercatat identik bit-per-bit", () => {
    const cfg = shellLikeConfig();
    const { finalState, record } = playLiveMatch(cfg);
    // Minimal team talk half-time tercatat (pemicu half-time selalu ada).
    expect(record.length).toBeGreaterThanOrEqual(1);
    expect(record.some((r) => r.command.type === "teamtalk")).toBe(true);

    // Replay DENGAN perintah tercatat -> state akhir identik.
    const replayed = replayMatchSync({ ...cfg, opponentCommands: record });
    expect(replayed.score).toEqual(finalState.score);
    expect(JSON.stringify(replayed)).toBe(JSON.stringify(finalState));
  }, 60000);

  it("teamtalk calm tercatat: replay tanpa catatan menyimpang; digeser +60 dtk menyimpang", () => {
    // Team talk "calm" (stamina +3 semua pemain away) adalah perintah
    // yang benar-benar memutasi state — inilah jenis perintah yang
    // membuat replay lama menyimpang (laga 2–0 direplay 0–0 di E2E).
    // Laga sintetis seed 7 kebetulan berakhir imbang saat jeda ->
    // team talk organiknya "passionate" (shout demand-more) yang memang
    // tidak dibaca engine, jadi divergensi dibuktikan di sini dengan
    // perintah calm yang diterapkan pada detik 300 (jeda babak).
    const cfg = shellLikeConfig();
    const calm: RecordedOpponentCommand = {
      clockSeconds: 300,
      command: { type: "teamtalk", payload: { kind: "calm" } },
    };
    const withCalm = replayMatchSync({ ...cfg, opponentCommands: [calm] });
    const plain = replayMatchSync(cfg);

    // Replay DENGAN perintah tercatat -> deterministik (ulang = identik).
    const again = replayMatchSync({ ...cfg, opponentCommands: [calm] });
    expect(JSON.stringify(again)).toBe(JSON.stringify(withCalm));

    // Replay TANPA perintah tercatat -> menyimpang (regresi awal).
    expect(JSON.stringify(plain)).not.toBe(JSON.stringify(withCalm));

    // Replay dengan perintah digeser +60 dtk -> menyimpang (timing penting).
    const shifted = replayMatchSync({
      ...cfg,
      opponentCommands: [{ ...calm, clockSeconds: 360 }],
    });
    expect(JSON.stringify(shifted)).not.toBe(JSON.stringify(withCalm));
  }, 60000);

  it("replay tercatat juga identik bila chunk replay 100 ms (bukan 5 dtk)", () => {
    const cfg = shellLikeConfig();
    const { finalState, record } = playLiveMatch(cfg);
    const replayed = replayMatchSync(
      { ...cfg, opponentCommands: record },
      100,
    );
    expect(JSON.stringify(replayed)).toBe(JSON.stringify(finalState));
  }, 60000);
});

describe("recordedOpponentCommands (sanitasi + round-trip)", () => {
  it("mengurutkan berdasarkan detik + membuang entri rusak", () => {
    const cfg = testConfig({
      opponentCommands: [
        {
          clockSeconds: 500,
          command: { type: "tempo", payload: { value: "increase" } },
        },
        {
          clockSeconds: 300,
          command: { type: "teamtalk", payload: { kind: "calm" } },
        },
        {
          clockSeconds: Number.NaN,
          command: { type: "tweak", payload: {} },
        },
        { clockSeconds: 400, command: null },
        {
          clockSeconds: 400,
          command: { type: "tweak", payload: null },
        },
      ] as unknown as RecordedOpponentCommand[],
    });
    const list = recordedOpponentCommands(cfg);
    expect(list.map((r) => r.clockSeconds)).toEqual([300, 500]);
  });

  it("tahan JSON round-trip (jalur localStorage)", () => {
    const cfg = shellLikeConfig();
    const { record } = playLiveMatch(cfg);
    const roundTripped = JSON.parse(
      JSON.stringify(record),
    ) as RecordedOpponentCommand[];
    expect(roundTripped).toEqual(record);
    expect(
      recordedOpponentCommands({ ...cfg, opponentCommands: roundTripped }),
    ).toEqual(record);
  }, 60000);
});

// ---------------------------------------------------------------------------
// REGRESI SEED 142 (30 Nov 2026) — replay menyimpang 1 substep.
// Akar masalah: jam perintah tercatat membawa noise float ~1e-12
// (131.9999999999972, bukan 132). Potongan chunk replay yang dihitung
// dari selisih detik float itu berjalan 1 substep lebih sedikit, lalu
// potongan susulan 1 substep lebih banyak, sehingga perintah tweak
// lawan diterapkan 1 substep terlambat. Laga live 4x vs replay 5 dtk:
// tembakan 4–9 vs 3–11, xG 0,927–2,817 vs 1,244–2,632, skor tetap 1–2.
// Perbaikan: replay memajukan engine dalam hitungan substep bulat
// (stepSubsteps) + jam perintah dijepit ke grid substep terdekat.
// Blok ini memakai skuad ASLI Arsenal vs Chelsea + loop shell browser
// (tick 400 ms × timeScale 10, kecepatan 4x) — konfigurasi yang sama
// dengan temuan verifikasi live.
import { readFileSync } from "node:fs";
import { defaultTactics } from "../../src/lib/engine/live";
import { getFormation } from "../../src/lib/engine/tactical-engine";
import { autoPickBench, autoPickLineup } from "../../src/lib/play/lineup";
import type { Player } from "../../src/lib/data/types";

const REAL_DB = JSON.parse(
  readFileSync("src/lib/data/database.json", "utf8"),
) as { players: Player[] };

function realSquad(clubId: string): Player[] {
  return REAL_DB.players.filter((p) => p.clubId === clubId);
}

/** Konfigurasi Quick Match browser: Arsenal 4-4-2 vs Chelsea (filosofi), 2×5 mnt, Semi-Pro. */
function realQuickConfig(seed: number): MatchConfig {
  const homeSquad = realSquad("premier-league:arsenal");
  const awaySquad = realSquad("premier-league:chelsea");
  const { tactics: awayTactics } = opponentTactics("premier-league:chelsea");
  const homeSlots = getFormation("4-4-2")!.slots;
  const awaySlots = getFormation(awayTactics.formation)!.slots;
  const homeLineup = autoPickLineup(homeSquad, homeSlots);
  const awayLineup = autoPickLineup(awaySquad, awaySlots);
  const homeBench = autoPickBench(homeSquad, homeLineup);
  const awayBench = autoPickBench(awaySquad, awayLineup);
  const pick = (squad: Player[], ids: (string | null)[]) => {
    const byId = new Map(squad.map((p) => [p.id, p]));
    return ids
      .map((id) => (id ? byId.get(id) : undefined))
      .filter((p): p is Player => p !== undefined);
  };
  const homeIds = homeSlots.map((_, i) => homeLineup[i] ?? "");
  const awayIds = awaySlots.map((_, i) => awayLineup[i] ?? "");
  return {
    home: {
      clubId: "premier-league:arsenal",
      name: "Arsenal",
      lineup: homeIds,
      bench: homeBench,
      formation: "4-4-2",
      players: [
        ...pick(homeSquad, homeIds),
        ...pick(homeSquad, homeBench),
      ],
    },
    away: {
      clubId: "premier-league:chelsea",
      name: "Chelsea",
      lineup: awayIds,
      bench: awayBench,
      formation: awayTactics.formation,
      players: [
        ...pick(awaySquad, awayIds),
        ...pick(awaySquad, awayBench),
      ],
    },
    tactics: defaultTactics("4-4-2"),
    awayTactics,
    difficulty: "semipro",
    durationMinutes: 10,
    stadium: "Emirates",
    weather: "clear",
    seed,
    mode: "coach",
    timeScale: 10,
  };
}

/**
 * Mainkan laga seperti shell browser Coach Mode pada 4x: tick 400 ms
 * (4 dtk sim per tick). Saat jeda babak, liveStep TIDAK dipanggil
 * sampai team talk dipilih — tapi adaptasi lawan tetap dievaluasi
 * tiap tick (team talk lawan diterapkan pada tick hold pertama).
 * Tanpa team talk/tweak/shout/sub dari pengguna.
 */
function playLiveMatch4x(cfg: MatchConfig) {
  const m = createLiveMatch(cfg);
  const ai = createOpponentAi("premier-league:chelsea");
  const record: RecordedOpponentCommand[] = [];
  const all = [...(cfg.home.players ?? []), ...(cfg.away.players ?? [])];
  const overalls = new Map(all.map((p) => [p.id, p.overall]));
  let halftimeHeld = false;
  let guard = 0;
  while (m.phase !== "ended" && guard < 100000) {
    const st = getState(m);
    if (st.phase === "halftime" && !halftimeHeld) {
      runOpponentAdaptation({
        match: m,
        state: st,
        ai,
        difficulty: cfg.difficulty,
        ourFormation: cfg.home.formation,
        bench: opponentBenchFromMatch(m, overalls),
        applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
        record,
      });
      halftimeHeld = true;
      continue;
    }
    liveStep(m, 400);
    runOpponentAdaptation({
      match: m,
      state: getState(m),
      ai,
      difficulty: cfg.difficulty,
      ourFormation: cfg.home.formation,
      bench: opponentBenchFromMatch(m, overalls),
      applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
      record,
    });
    guard += 1;
  }
  expect(m.phase).toBe("ended");
  return { finalState: getState(m), record };
}

describe("REGRESI seed 142 — replay substep (30 Nov 2026)", () => {
  it("jam perintah tercatat dijepit ke grid substep terdekat", () => {
    const cfg = testConfig({
      opponentCommands: [
        {
          clockSeconds: 131.9999999999972,
          command: { type: "tweak", payload: {} },
        },
        {
          clockSeconds: 300.0000000000558,
          command: { type: "teamtalk", payload: { kind: "calm" } },
        },
      ] as unknown as RecordedOpponentCommand[],
    });
    expect(
      recordedOpponentCommands(cfg).map((r) => r.clockSeconds),
    ).toEqual([132, 300]);
  });

  it("seed 142: laga live 4x (skuad asli, tembakan babak 2) -> replay identik angka per angka", () => {
    const cfg = realQuickConfig(142);
    const { finalState, record } = playLiveMatch4x(cfg);
    // Laga ini memang punya tembakan di babak kedua (7 event shot).
    const shots2ndHalf = finalState.events.filter(
      (e) => e.type === "shot" && e.minute >= 5,
    ).length;
    expect(shots2ndHalf).toBeGreaterThan(0);
    const { timeScale: _ts, ...savedCfg } = cfg as MatchConfig & {
      timeScale?: number;
    };
    const replayed = replayMatchSync({
      ...savedCfg,
      opponentCommands: record,
    });
    // Bandingkan statistik angka per angka (bukan hanya skor).
    expect(replayed.score).toEqual(finalState.score);
    expect(replayed.stats.shots).toEqual(finalState.stats.shots);
    expect(replayed.stats.xG[0]).toBeCloseTo(finalState.stats.xG[0], 9);
    expect(replayed.stats.xG[1]).toBeCloseTo(finalState.stats.xG[1], 9);
    expect(replayed.events).toHaveLength(finalState.events.length);
    // Dan state akhir identik bit-per-bit.
    expect(JSON.stringify(replayed)).toBe(JSON.stringify(finalState));
  }, 120000);

  // Sweep seed 1–20 (skuad asli): satu `it` per seed (bukan satu loop
  // panjang) — tiap seed ~2 dtk, dan bila satu seed menyimpang, nama
  // test langsung menunjukkannya. (Satu test loop 35 dtk juga memicu
  // timeout RPC worker vitest di VM ini.)
  for (let seed = 1; seed <= 20; seed++) {
    it(`sweep seed ${seed}: live 4x vs replay identik`, () => {
      const cfg = realQuickConfig(seed);
      const { finalState, record } = playLiveMatch4x(cfg);
      const { timeScale: _ts, ...savedCfg } = cfg as MatchConfig & {
        timeScale?: number;
      };
      const replayed = replayMatchSync({
        ...savedCfg,
        opponentCommands: record,
      });
      expect(JSON.stringify(replayed)).toBe(JSON.stringify(finalState));
    }, 120000);
  }
});
