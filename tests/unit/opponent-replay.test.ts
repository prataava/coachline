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
