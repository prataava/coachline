// COACHLINE — Integrasi AI lawan ke match shell (Gelombang 3, INTEGRASI-B).
//
// Dipakai KEDUA match shell (Coach Mode + Direct Play):
//  - Filosofi lawan saat createLiveMatch: awayTactics dari
//    getPhilosophy(awayClubId).tactics (README AI §5 Langkah 1). Klub yang
//    tidak ada di peta eksplisit -> fallback reputasi (selalu "estimasi",
//    confidence rendah) + dicatat via console.info dan flag `fallback`.
//  - Loop adaptasi: runOpponentAdaptation() dipanggil tiap tick shell;
//    ia menentukan trigger (goal / red-card / halftime / interval),
//    memanggil adaptTactics() (yang me-rate-limit interval sendiri per
//    difficulty), lalu menerapkan CoachCommand yang dikembalikan via
//    applyOpponentCommand. lastAdaptationMinute disimpan di state ini
//    (diinisialisasi 0 = menit kickoff, agar adaptasi interval pertama
//    menunggu satu interval penuh, bukan langsung di menit 0).
//    Perintah yang berhasil diterapkan JUGA dicatat (bila shell
//    menyertakan array `record`) agar replay deterministik bisa
//    menerapkan perintah yang sama pada detik yang sama — lihat
//    runOpponentAdaptation + src/lib/analysis/replay.ts.
//  - TIDAK dipanggil bila lawan manusia (mode multiplayer) — shell yang
//    memutuskan; helper ini hanya untuk lawan AI.

import {
  CLUB_PHILOSOPHIES,
  adaptTactics,
  getPhilosophy,
  minuteOf,
} from "@/lib/engine/ai";
import type {
  BenchOption,
  CoachCommand,
  Philosophy,
  PhilosophySource,
} from "@/lib/engine/ai";
import type { AdaptationTrigger } from "@/lib/engine/ai/types";
import { LIVE_SUBSTEP_SECONDS } from "@/lib/engine/live";
import type {
  Difficulty,
  LiveMatch,
  MatchState,
  RecordedOpponentCommand,
  Tactics,
} from "@/lib/engine/live/types";

/** Bangku cadangan lawan dalam bentuk yang diminta adaptTactics. */
export interface OpponentBenchEntry extends BenchOption {}

/** State adaptasi lawan yang disimpan shell (ref, bukan React state). */
export interface OpponentAi {
  philosophy: Philosophy;
  source: PhilosophySource;
  /** true bila klub tidak ada di peta eksplisit (fallback reputasi). */
  fallback: boolean;
  lastAdaptationMinute: number | null;
  /** Jumlah event yang sudah diproses (untuk deteksi gol/kartu baru). */
  seenEventCount: number;
  /** Apakah team talk half-time sudah diterapkan untuk jeda ini. */
  halftimeAdapted: boolean;
}

/**
 * Filosofi + taktik lawan untuk sebuah klub. Bila klub tak dikenal,
 * getPhilosophy mengembalikan fallback reputasi (estimasi game) — dicatat
 * di console agar terlihat di log, dan flag `fallback` = true.
 */
export function createOpponentAi(awayClubId: string): OpponentAi {
  const { philosophy, source } = getPhilosophy(awayClubId);
  const fallback = CLUB_PHILOSOPHIES[awayClubId] === undefined;
  if (fallback) {
    console.info(
      `[opponent-ai] klub ${awayClubId} tidak dipetakan eksplisit — ` +
        `pakai filosofi fallback ${philosophy.id} dari reputasi (estimasi game).`,
    );
  }
  return {
    philosophy,
    source,
    fallback,
    // 0 = kickoff: adaptasi interval pertama menunggu satu interval penuh.
    lastAdaptationMinute: 0,
    seenEventCount: 0,
    halftimeAdapted: false,
  };
}

/** Taktik away dari filosofi klub (salinan — jangan mutasi aslinya). */
export function opponentTactics(awayClubId: string): {
  tactics: Tactics;
  philosophy: Philosophy;
  source: PhilosophySource;
  fallback: boolean;
} {
  const ai = createOpponentAi(awayClubId);
  return {
    tactics: { ...ai.philosophy.tactics },
    philosophy: ai.philosophy,
    source: ai.source,
    fallback: ai.fallback,
  };
}

/**
 * Bangku cadangan lawan (live) untuk adaptTactics: stamina dari engine,
 * overall dari skuad DB (peta id -> overall yang dibangun shell saat
 * memuat skuad; pemain tak dikenal -> 70).
 */
export function opponentBenchFromMatch(
  match: LiveMatch,
  overallById: Map<string, number>,
): OpponentBenchEntry[] {
  return match.bench[1].map((p) => ({
    id: p.id,
    position: p.position,
    stamina: Math.round(p.stamina),
    overall: overallById.get(p.id) ?? 70,
  }));
}

export interface AdaptationRun {
  commands: CoachCommand[];
  /** Pemicu yang dipakai evaluasi ini (null bila fase bukan playing/halftime). */
  trigger: AdaptationTrigger | null;
}

/**
 * Satu evaluasi adaptasi lawan. Dipanggil tiap tick shell — murah bila
 * belum saatnya (adaptTactics mengembalikan [] saat rate-limit interval).
 * Perintah yang dikembalikan langsung diterapkan via applyCommand
 * (applyOpponentCommand) dan menit adaptasi terakhir diperbarui.
 *
 * PEREKAMAN (perbaikan regresi replay, 30 Nov 2026): bila `record`
 * disertakan, setiap perintah yang BERHASIL diterapkan dicatat ke array
 * itu sebagai { clockSeconds, command } — clockSeconds diambil dari jam
 * INTERNAL engine (match.clockSeconds, tepat sampai substep), bukan dari
 * snapshot getState yang dibulatkan ke 0,1 dtk. Match shell menyimpan
 * array ini ke konfigurasi tersimpan saat full-time, dan replay
 * deterministik menerapkan kembali perintah yang sama pada detik yang
 * sama (lihat src/lib/analysis/replay.ts). Perintah yang gagal
 * diterapkan TIDAK dicatat — replay tidak boleh menerapkan perintah
 * yang tidak pernah memengaruhi laga asli.
 */
export function runOpponentAdaptation(args: {
  match: LiveMatch;
  state: MatchState;
  ai: OpponentAi;
  difficulty: Difficulty;
  ourFormation: string;
  bench: OpponentBenchEntry[];
  applyCommand: (match: LiveMatch, cmd: CoachCommand) => void;
  /**
   * Array perekam (milik shell). Bila diisi, perintah yang berhasil
   * diterapkan ditambahkan ke sini — shell bertanggung jawab menyimpan
   * isinya ke konfigurasi tersimpan.
   */
  record?: RecordedOpponentCommand[];
}): AdaptationRun {
  const { match, state, ai, difficulty, ourFormation, bench, applyCommand, record } =
    args;
  const newEvents = state.events.slice(ai.seenEventCount);
  ai.seenEventCount = state.events.length;

  if (state.phase === "playing") ai.halftimeAdapted = false;

  let trigger: AdaptationTrigger | null = null;
  if (state.phase === "halftime" && !ai.halftimeAdapted) {
    trigger = "halftime";
    ai.halftimeAdapted = true;
  } else if (state.phase === "playing") {
    if (newEvents.some((e) => e.type === "goal")) trigger = "goal";
    else if (newEvents.some((e) => e.type === "red")) trigger = "red-card";
    else trigger = "interval";
  }
  if (!trigger) return { commands: [], trigger: null };

  const commands = adaptTactics(state, ai.philosophy, difficulty, {
    opponentTeam: 1,
    ourTeam: 0,
    ourFormation,
    trigger,
    lastAdaptationMinute: ai.lastAdaptationMinute,
    opponentBench: bench,
  });
  for (const cmd of commands) {
    try {
      applyCommand(match, cmd);
      // Hanya perintah yang benar-benar diterapkan yang dicatat.
      // Jam dijepit ke grid substep terdekat: jam internal engine adalah
      // jumlah substep × 1/60 ditambah noise float ~1e-12 (mis.
      // 131.9999999999972 untuk substep ke-7920). Tanpa penjepitan,
      // replay bisa menerapkan perintah 1 substep terlambat (seed 142).
      record?.push({
        clockSeconds:
          Math.round(match.clockSeconds / LIVE_SUBSTEP_SECONDS) *
          LIVE_SUBSTEP_SECONDS,
        command: cmd,
      });
    } catch (err) {
      console.error("[opponent-ai] applyOpponentCommand gagal:", err);
    }
  }
  if (commands.length > 0) {
    ai.lastAdaptationMinute = minuteOf(state);
  }
  return { commands, trigger };
}

// ---------------------------------------------------------------------------
// Ringkasan perintah untuk chip UI "Lawan mengubah pendekatan"
// ---------------------------------------------------------------------------

const TWEAK_LABELS: Record<string, string> = {
  urgency: "urgensi",
  width: "lebar permainan",
  passingDirectness: "arah umpan",
  pressing: "pressing",
  defensiveLine: "garis bertahan",
  gkJoinAttack: "kiper maju",
};

const SHOUT_LABELS: Record<string, string> = {
  "get-stuck-in": "tekel lebih keras",
  "calm-down": "tenang",
  "push-up": "naik",
  focus: "fokus",
  "demand-more": "tuntut lebih",
};

const TEAMTALK_LABELS: Record<string, string> = {
  calm: "team talk menenangkan",
  passionate: "team talk penuh semangat",
  demanding: "team talk menuntut",
};

/** Ringkasan singkat perintah adaptasi untuk chip UI (maks ~3 butir). */
export function describeOpponentCommands(commands: CoachCommand[]): string {
  const parts: string[] = [];
  for (const cmd of commands) {
    const p = cmd.payload as Record<string, unknown>;
    if (cmd.type === "mentality") {
      parts.push(`mentalitas ${String(p.value)}`);
    } else if (cmd.type === "formation") {
      parts.push(`formasi ${String(p.formation)}`);
    } else if (cmd.type === "tweak") {
      for (const k of Object.keys(p)) {
        if (TWEAK_LABELS[k]) parts.push(TWEAK_LABELS[k]);
      }
    } else if (cmd.type === "tempo") {
      parts.push(p.value === "increase" ? "tempo naik" : "tempo turun");
    } else if (cmd.type === "pressing") {
      parts.push(p.value === "increase" ? "pressing naik" : "pressing turun");
    } else if (cmd.type === "shout") {
      parts.push(SHOUT_LABELS[String(p.kind)] ?? `shout ${String(p.kind)}`);
    } else if (cmd.type === "substitution") {
      parts.push("pergantian pemain");
    } else if (cmd.type === "teamtalk") {
      parts.push(TEAMTALK_LABELS[String(p.kind)] ?? "team talk");
    }
    if (parts.length >= 3) break;
  }
  return parts.slice(0, 3).join(", ");
}
