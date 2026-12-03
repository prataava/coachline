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
//   bit-per-bit. Replay memajukan engine dalam HITUNGAN SUBSTEP BULAT
//   (stepSubsteps), bukan potongan detik float: jam perintah tercatat
//   membawa noise float ~1e-12 (131.9999999999972, bukan 132) dan
//   potongan float itu pernah membuat perintah diterapkan 1 substep
//   terlambat sehingga replay menyimpang (seed 142, 30 Nov 2026:
//   tembakan live 4–9 vs replay 3–11, skor tetap sama).
// - Perintah ADAPTASI LAWAN yang tercatat (`config.opponentCommands`,
//   ditulis match shell saat full-time) diterapkan ulang pada detik
//   yang sama selama replay — lihat `replayStep`. Tanpa ini, team talk
//   half-time + tweak interval lawan membuat replay menyimpang dari
//   laga asli (regresi 30 Nov 2026: laga 2–0 direplay 0–0).
// - Perintah PELATIH yang tercatat (`config.coachCommands`, ditulis
//   match shell saat full-time — team talk pra-laga/jeda babak, tweak,
//   shout, substitusi, tempo) diterapkan ulang pada detik yang sama
//   selama replay, seperti perintah adaptasi lawan. Laga yang dimainkan
//   SETELAH perekaman ini aktif bisa di-replay dengan setia; laga lama
//   (sebelum perekaman — mis. Quick Play Milan 4–0 Ajax yang direplay
//   0–2 karena team talk jeda babak tidak tercatat) tetap tidak bisa
//   direkonstruksi dan verifikasi skor tetap menolaknya ke score-only.
// - Replay MASIH hanya valid tanpa input Direct Play selama laga asli —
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
import { LIVE_SUBSTEP_SECONDS } from "@/lib/engine/live";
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
/** Satu chunk replay = 5 detik sim (300 substep), seperti sebelumnya (5000 ms). */
const REPLAY_CHUNK_STEPS = 300;

/**
 * Jepit detik ke grid substep terdekat (kelipatan 1/60 dtk).
 * Jam internal engine adalah jumlah substep × 1/60 ditambah noise float
 * ~1e-12 (mis. 131.9999999999972 untuk substep ke-7920 = 132,0 dtk) —
 * pembulatan ini memulihkan nomor substep yang tepat.
 */
function snapToSubstep(seconds: number): number {
  return (
    Math.round(seconds / LIVE_SUBSTEP_SECONDS) * LIVE_SUBSTEP_SECONDS
  );
}

/**
 * Perintah tercatat dari konfigurasi, terurut naik berdasarkan
 * detik pertandingan. Entri rusak (jam bukan angka / perintah bukan
 * objek / payload null) dibuang defensif — data ini dibaca dari
 * localStorage dan bisa korup. Urutan perintah pada detik yang sama
 * dipertahankan (sort stabil). Jam tiap entri DIJEPIT ke grid substep
 * terdekat (lihat snapToSubstep) agar replay menerapkan perintah pada
 * substep yang sama persis seperti di laga live.
 *
 * Dua sisi digabung dalam satu timeline: perintah PELATIH
 * (`config.coachCommands`, diterapkan via applyCoachCommand = tim home)
 * dan perintah adaptasi LAWAN (`config.opponentCommands`, via
 * applyOpponentCommand = tim away). Perintah pelatih yang tidak
 * tercatat (laga lama, sebelum perekaman) tidak bisa direkonstruksi —
 * verifikasi skor tetap menjadi penjaga untuk laga seperti itu.
 */
export type RecordedCommandSide = "coach" | "opponent";

export interface TimedRecordedCommand extends RecordedOpponentCommand {
  side: RecordedCommandSide;
}

function sanitizeRecorded(
  list: RecordedOpponentCommand[] | undefined,
): RecordedOpponentCommand[] {
  return (list ?? [])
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
    .map((e) => ({ ...e, clockSeconds: snapToSubstep(e.clockSeconds) }))
    .slice()
    .sort((a, b) => a.clockSeconds - b.clockSeconds);
}

export function recordedOpponentCommands(
  config: MatchConfig,
): RecordedOpponentCommand[] {
  return sanitizeRecorded(config.opponentCommands);
}

/** Semua perintah tercatat (pelatih + lawan) dalam satu timeline. */
export function recordedCommands(
  config: MatchConfig,
): TimedRecordedCommand[] {
  return [
    ...sanitizeRecorded(config.coachCommands).map((e) => ({
      ...e,
      side: "coach" as const,
    })),
    ...sanitizeRecorded(config.opponentCommands).map((e) => ({
      ...e,
      side: "opponent" as const,
    })),
  ]
    .slice()
    .sort((a, b) => a.clockSeconds - b.clockSeconds);
}

/**
 * Terapkan semua perintah tercatat yang sudah jatuh tempo pada jam replay
 * saat ini (jam replay >= detik tercatat). Dipanggil sebelum setiap
 * liveStep — urutan "step dulu, perintah setelahnya" meniru match shell
 * live (liveStep lalu runOpponentAdaptation tiap tick). Perintah pelatih
 * diterapkan via applyCoachCommand (tim home), perintah lawan via
 * applyOpponentCommand (tim away).
 */
function applyDueRecordedCommands(
  engine: LiveEngineApi,
  match: LiveMatch,
  commands: TimedRecordedCommand[],
  next: { index: number },
): void {
  while (
    next.index < commands.length &&
    match.clockSeconds >=
      commands[next.index].clockSeconds - REPLAY_EPSILON_SECONDS
  ) {
    const entry = commands[next.index];
    if (entry.side === "coach") {
      engine.applyCoachCommand(match, entry.command);
    } else {
      engine.applyOpponentCommand(match, entry.command);
    }
    next.index += 1;
  }
}

/**
 * Satu langkah replay: terapkan perintah yang jatuh tempo, lalu majukan
 * simulasi dalam HITUNGAN SUBSTEP BULAT — tanpa pernah melewati substep
 * perintah berikutnya.
 *
 * Kenapa bilangan bulat (bukan potongan detik float seperti sebelumnya)?
 * Jam perintah tercatat adalah jam internal engine — jumlah substep ×
 * 1/60 ditambah noise float ~1e-12 (mis. 131.9999999999972, bukan 132).
 * Bila potongan chunk dihitung dari selisih detik float itu, akumulator
 * liveStep bisa berjalan 1 substep lebih sedikit lalu potongan susulan
 * 1 substep lebih banyak, sehingga perintah diterapkan 1 substep
 * terlambat dan replay menyimpang dari laga asli (seed 142, 30 Nov
 * 2026: tembakan live 4–9 vs replay 3–11, skor tetap sama). Dengan
 * stepSubsteps + Math.round ke substep terdekat, perintah diterapkan
 * pada substep yang sama persis seperti di laga live.
 */
function replayStep(
  engine: LiveEngineApi,
  match: LiveMatch,
  commands: TimedRecordedCommand[],
  next: { index: number },
  chunkSteps: number,
): void {
  applyDueRecordedCommands(engine, match, commands, next);
  if (isEnded(match)) return;
  let steps = chunkSteps;
  if (next.index < commands.length) {
    // Sisa substep bulat sampai detik perintah berikutnya.
    const remaining = Math.round(
      (commands[next.index].clockSeconds - match.clockSeconds) /
        LIVE_SUBSTEP_SECONDS,
    );
    if (remaining <= 0) {
      // Sudah sampai (dalam setengah substep) tapi applyDue belum
      // memicunya karena noise float — terapkan langsung.
      const entry = commands[next.index];
      if (entry.side === "coach") {
        engine.applyCoachCommand(match, entry.command);
      } else {
        engine.applyOpponentCommand(match, entry.command);
      }
      next.index += 1;
      return;
    }
    steps = Math.min(steps, remaining);
  }
  engine.stepSubsteps(match, steps);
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
  const commands = recordedCommands(config);
  const next = { index: 0 };
  // chunkMs dipertahankan sebagai parameter (kompatibilitas test) tapi
  // diubah menjadi jumlah substep bulat (5 dtk = 300 substep).
  const chunkSteps = Math.max(
    1,
    Math.round(chunkMs / 1000 / LIVE_SUBSTEP_SECONDS),
  );
  let guard = 0;
  while (!isEnded(match) && guard < MAX_ITERATIONS) {
    replayStep(engine, match, commands, next, chunkSteps);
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
  const commands = recordedCommands(config);
  const next = { index: 0 };
  const totalSeconds = config.durationMinutes * 60;
  let guard = 0;
  while (!isEnded(match) && guard < MAX_ITERATIONS) {
    // 40 step × 5 dtk sim (300 substep) per giliran, lalu lepas event loop.
    for (let i = 0; i < 40 && !isEnded(match); i++) {
      replayStep(engine, match, commands, next, REPLAY_CHUNK_STEPS);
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
