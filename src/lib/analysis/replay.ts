// COACHLINE — Analysis: replay deterministik pertandingan live.
//
// Latar: match shell (/match/[id]) menyimpan hasil (skor) tetapi TIDAK
// menyimpan MatchState final — dan file itu di luar cakupan agen ini.
// Agar laporan analisis tetap bisa menampilkan statistik/event nyata,
// halaman analisis merekonstruksi pertandingan dari konfigurasi
// tersimpan (seed + taktik + skuad) dengan engine live yang sama.
//
// KEAMANAN REPLAY (teruji — lihat tests/unit/analysis-settlement.test.ts):
// - Engine deterministik: seed sama + input sama = state akhir identik
//   bit-per-bit, tidak peduli ukuran chunk liveStep (100 ms vs 5 dtk).
// - Perintah ADAPTASI LAWAN yang tercatat (`config.opponentCommands`,
//   ditulis match shell saat full-time) diterapkan ulang pada detik
//   yang sama selama replay — lihat `replayStep`. Tanpa ini, team talk
//   half-time + tweak interval lawan membuat replay menyimpang dari
//   laga asli (regresi 30 Nov 2026: laga 2–0 direplay 0–0).
// - Replay MASIH hanya valid tanpa perintah PELATIH (team talk
//   pra-pertandingan/jeda babak, tweak/shout/substitusi/tempo dari
//   pengguna) dan tanpa input Direct Play selama laga asli — perintah/
//   input itu tidak tercatat di konfigurasi. Karena itu skor replay
//   SELALU diverifikasi terhadap skor tersimpan (`verifyReplay`): bila
//   berbeda, replay DITOLAK dan laporan menampilkan skor tersimpan +
//   peringatan, bukan angka replay.
//   CATATAN: verifikasi skor adalah penjaga kasar — perintah yang tidak
//   mengubah skor tetap bisa membuat statistik replay sedikit berbeda
//   dari laga asli bila perintah itu tidak tercatat.
// - Mode "direct" tidak pernah di-replay (input manusia tidak tercatat).
// - Replay dijalankan bertahap (chunk async) agar UI tidak membeku;
//   hasil replay di-cache via saveMatchDetail sehingga kunjungan
//   berikutnya instan.
//
// BIAYA: ~0,5 dtk untuk laga 2×5 menit; ~8 dtk untuk 90 menit penuh
// (diukur di vitest, Node). Untuk laga 90 menit, tampilkan progress.

import { getLiveEngine } from "@/lib/play/engine-bridge";
import type { LiveEngineApi } from "@/lib/play/engine-bridge";
import type {
  LiveMatch,
  MatchConfig,
  MatchState,
  RecordedOpponentCommand,
} from "@/lib/engine/live/types";
import type { StoredMatchResult } from "@/app/play/types";
import type { Player } from "@/lib/data/types";

export interface ReplayProgress {
  /** 0–100. */
  percent: number;
  clockSeconds: number;
  phase: string;
}

export interface ReplayOutcome {
  state: MatchState;
  /** Skor replay cocok dengan skor tersimpan? */
  verified: boolean;
  replayScore: [number, number];
  storedScore: [number, number];
}

const MAX_ITERATIONS = 500_000;

/**
 * Lampirkan objek Player asli ke konfigurasi tersimpan sebelum replay.
 *
 * PENTING — ini syarat replay yang setia: konfigurasi tersimpan
 * (match-store) HANYA berisi ID pemain, bukan objek Player. Match shell
 * (/match/[id]) melampirkan Player DB asli saat membuat engine — atribut
 * estimasi + fitness asli dipakai simulasi. Bila replay dijalankan
 * TANPA players, engine membuat pemain sintetis dari ID (atribut
 * estimasi dari hash) sehingga hasilnya BERBEDA dari laga asli (terbukti
 * di E2E: laga asli 0–0, replay sintetis 1–1). Verifikasi skor
 * (`verifyReplay`) menangkap perbedaan ini dan menolak replay.
 *
 * Meniru persis logika match shell: players = starter + bench sesuai
 * urutan lineup/bench di konfigurasi. Pemain yang tidak ditemukan di
 * skuad (mis. DB berubah sejak laga dimainkan) dibiarkan kosong —
 * engine mensintesis pemain itu, dan verifikasi skor tetap menjadi
 * penjaga bila hasilnya menyimpang.
 */
export function withRealPlayers(
  config: MatchConfig,
  homeSquad: Player[],
  awaySquad: Player[],
): MatchConfig {
  const pick = (squad: Player[], ids: string[]): Player[] => {
    const byId = new Map(squad.map((p) => [p.id, p]));
    return ids
      .map((id) => byId.get(id))
      .filter((p): p is Player => p !== undefined);
  };
  return {
    ...config,
    home: {
      ...config.home,
      players: pick(homeSquad, [
        ...config.home.lineup,
        ...config.home.bench,
      ]),
    },
    away: {
      ...config.away,
      players: pick(awaySquad, [
        ...config.away.lineup,
        ...config.away.bench,
      ]),
    },
  };
}

/**
 * Baca fase pertandingan tanpa narrowing TypeScript (liveStep memutasi
 * `match.phase` antar panggilan; perbandingan langsung di dalam loop
 * while akan dipersempit secara keliru oleh compiler).
 */
function isEnded(m: { phase: string }): boolean {
  return m.phase === "ended";
}

/** Toleransi perbandingan jam replay (noise float dari penjumlahan substep 1/60 dtk). */
const REPLAY_EPSILON_SECONDS = 1e-6;
/** Langkah di bawah 1 ms tidak memajukan satu substep pun — jangan spin di tempat. */
const MIN_STEP_MS = 1;

/**
 * Perintah lawan tercatat dari konfigurasi, terurut naik berdasarkan
 * detik pertandingan. Entri rusak (jam bukan angka / perintah bukan
 * objek / payload null) dibuang defensif — data ini dibaca dari
 * localStorage dan bisa korup. Urutan perintah pada detik yang sama
 * dipertahankan (sort stabil).
 */
export function recordedOpponentCommands(
  config: MatchConfig,
): RecordedOpponentCommand[] {
  const list = config.opponentCommands ?? [];
  return list
    .filter(
      (e): e is RecordedOpponentCommand =>
        !!e &&
        typeof e === "object" &&
        Number.isFinite(e.clockSeconds) &&
        e.clockSeconds >= 0 &&
        !!e.command &&
        typeof e.command === "object" &&
        typeof (e.command as { type?: unknown }).type === "string" &&
        (e.command as { payload?: unknown }).payload !== null &&
        (e.command as { payload?: unknown }).payload !== undefined,
    )
    .slice()
    .sort((a, b) => a.clockSeconds - b.clockSeconds);
}

/**
 * Terapkan semua perintah lawan yang sudah jatuh tempo pada jam replay
 * saat ini (jam replay >= detik tercatat). Dipanggil sebelum setiap
 * liveStep — urutan "step dulu, perintah setelahnya" meniru match shell
 * live (liveStep lalu runOpponentAdaptation tiap tick).
 */
function applyDueOpponentCommands(
  engine: LiveEngineApi,
  match: LiveMatch,
  commands: RecordedOpponentCommand[],
  next: { index: number },
): void {
  while (
    next.index < commands.length &&
    match.clockSeconds >=
      commands[next.index].clockSeconds - REPLAY_EPSILON_SECONDS
  ) {
    engine.applyOpponentCommand(match, commands[next.index].command);
    next.index += 1;
  }
}

/**
 * Satu langkah replay: terapkan perintah yang jatuh tempo, lalu majukan
 * simulasi — tanpa pernah melewati detik perintah berikutnya (chunk
 * dipotong ke detik itu). Bila perintah berikutnya kurang dari 1 ms
 * lagi (noise float), terapkan langsung daripada step 0 ms berulang.
 */
function replayStep(
  engine: LiveEngineApi,
  match: LiveMatch,
  commands: RecordedOpponentCommand[],
  next: { index: number },
  chunkMs: number,
): void {
  applyDueOpponentCommands(engine, match, commands, next);
  if (isEnded(match)) return;
  let stepMs = chunkMs;
  if (next.index < commands.length) {
    const remainingMs =
      (commands[next.index].clockSeconds - match.clockSeconds) * 1000;
    if (remainingMs <= MIN_STEP_MS) {
      engine.applyOpponentCommand(match, commands[next.index].command);
      next.index += 1;
      return;
    }
    stepMs = Math.min(stepMs, remainingMs);
  }
  engine.liveStep(match, stepMs);
}

/**
 * Jalankan ulang pertandingan sampai "ended" secara sinkron.
 * Dipakai unit test; di browser pakai `replayMatchAsync` (chunked).
 */
export function replayMatchSync(
  config: MatchConfig,
  chunkMs = 5000,
): MatchState {
  const engine = getLiveEngine();
  if (!engine) throw new Error("Match engine live tidak tersedia.");
  const match = engine.createLiveMatch(config);
  const commands = recordedOpponentCommands(config);
  const next = { index: 0 };
  let guard = 0;
  while (!isEnded(match) && guard < MAX_ITERATIONS) {
    replayStep(engine, match, commands, next, chunkMs);
    guard += 1;
  }
  if (!isEnded(match)) {
    throw new Error("Replay tidak mencapai fase ended (guard habis).");
  }
  return engine.getState(match);
}

/** Replay bertahap (async) dengan callback progress. */
export async function replayMatchAsync(
  config: MatchConfig,
  onProgress?: (p: ReplayProgress) => void,
): Promise<MatchState> {
  const engine = getLiveEngine();
  if (!engine) throw new Error("Match engine live tidak tersedia.");
  const match = engine.createLiveMatch(config);
  const commands = recordedOpponentCommands(config);
  const next = { index: 0 };
  const totalSeconds = config.durationMinutes * 60;
  let guard = 0;
  while (!isEnded(match) && guard < MAX_ITERATIONS) {
    // 40 step × 5 dtk sim per giliran, lalu lepas event loop.
    for (let i = 0; i < 40 && !isEnded(match); i++) {
      replayStep(engine, match, commands, next, 5000);
      guard += 1;
    }
    onProgress?.({
      percent: Math.min(
        99,
        Math.round((match.clockSeconds / Math.max(1, totalSeconds)) * 100),
      ),
      clockSeconds: match.clockSeconds,
      phase: match.phase,
    });
    await new Promise((r) => setTimeout(r, 0));
  }
  if (!isEnded(match)) {
    throw new Error("Replay tidak mencapai fase ended (guard habis).");
  }
  onProgress?.({ percent: 100, clockSeconds: match.clockSeconds, phase: match.phase });
  return engine.getState(match);
}

/** Bandingkan skor replay dengan skor tersimpan. */
export function verifyReplay(
  replayed: MatchState,
  stored: StoredMatchResult,
): ReplayOutcome {
  const verified =
    replayed.score[0] === stored.score[0] &&
    replayed.score[1] === stored.score[1];
  return {
    state: replayed,
    verified,
    replayScore: replayed.score,
    storedScore: stored.score,
  };
}

/** Apakah konfigurasi ini layak di-replay? (Coach Mode, engine live.) */
export function canReplay(result: StoredMatchResult): {
  ok: boolean;
  reason?: string;
} {
  if (result.engine !== "live") {
    return {
      ok: false,
      reason:
        "Hasil simulasi Phase 1 tidak menyimpan event log live — tidak ada yang bisa di-replay.",
    };
  }
  if (result.mode === "direct") {
    return {
      ok: false,
      reason:
        "Direct Play tidak bisa di-replay: input pemain manusia selama laga tidak tercatat.",
    };
  }
  return { ok: true };
}
