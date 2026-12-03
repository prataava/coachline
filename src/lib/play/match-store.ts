// COACHLINE — Play Center: penyimpanan konfigurasi & hasil pertandingan.
//
// Konfigurasi tersimpan di localStorage agar refresh tidak menghilangkan
// setup. Hasil tersimpan dengan ID unik — satu matchId = satu hasil
// (anti double-counting: simpan kedua kali dengan matchId yang sama
// tidak menambah entri baru).

import type { MatchConfig, StoredMatchResult } from "@/app/play/types";
import type { MatchDetail } from "@/lib/analysis/types";
import { trySettleCareerMatch } from "@/lib/career/match-settlement";
import type { SettlementOutcome } from "@/lib/career/match-settlement";

export const MATCH_CONFIG_PREFIX = "coachline:match-config:";
export const MATCH_RESULTS_KEY = "coachline:match-results";
export const MATCH_DETAIL_PREFIX = "coachline:match-detail:";

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh / tidak tersedia: abaikan, jangan crash.
  }
}

/** ID unik pertandingan. */
export function newMatchId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `m-${crypto.randomUUID()}`;
  }
  return `m-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function saveMatchConfig(matchId: string, config: MatchConfig): void {
  write(MATCH_CONFIG_PREFIX + matchId, JSON.stringify(config));
}

export function loadMatchConfig(matchId: string): MatchConfig | null {
  const raw = read(MATCH_CONFIG_PREFIX + matchId);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MatchConfig;
  } catch {
    return null;
  }
}

export function loadMatchResults(): StoredMatchResult[] {
  const raw = read(MATCH_RESULTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as StoredMatchResult[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Simpan hasil pertandingan. Idempotent per matchId: bila hasil dengan
 * matchId yang sama sudah ada, kembalikan { saved: false, duplicate: true }
 * dan jangan menambah entri baru.
 *
 * ADITIF (Phase 2, Analysis): bila `result.detail` disertakan, detail
 * lengkap (MatchState) ikut tersimpan per matchId. Setelah hasil
 * tersimpan, hook settlement career dijalankan (hanya untuk
 * source "career", sinkron, tidak pernah melempar) — lihat
 * src/lib/career/match-settlement.ts. `settlement` pada return value
 * melaporkan hasilnya ("settled" | "already-settled" | "not-career" |
 * "invalid" | null bila bukan career/tidak ada career).
 */
export function saveMatchResult(
  result: StoredMatchResult,
): {
  saved: boolean;
  duplicate: boolean;
  settlement?: SettlementOutcome["status"] | null;
} {
  const existing = loadMatchResults();
  if (existing.some((r) => r.matchId === result.matchId)) {
    return { saved: false, duplicate: true };
  }
  existing.push(result);
  existing.sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  write(MATCH_RESULTS_KEY, JSON.stringify(existing));
  if (result.detail) {
    saveMatchDetail(result.detail);
  }
  // `settlement` hanya disertakan bila hook career benar-benar berjalan,
  // agar bentuk return untuk non-career tetap { saved, duplicate } persis
  // seperti sebelumnya (kompatibilitas dengan test Play Center).
  // Batch 1 ROOT: settlement game didahulukan — status game yang
  // dilaporkan; bila tidak ada karier game, status legacy.
  const out: {
    saved: boolean;
    duplicate: boolean;
    settlement?: SettlementOutcome["status"] | null;
  } = { saved: true, duplicate: false };
  if (result.source === "career") {
    const outcome = trySettleCareerMatch(result);
    if (outcome) {
      out.settlement =
        outcome.game?.status ?? outcome.legacy?.status ?? null;
    }
  }
  return out;
}

/**
 * Simpan detail lengkap pertandingan (MatchState final). Idempotent
 * per matchId: detail yang sudah ada TIDAK ditimpa — detail pertama
 * adalah sumber kebenaran (stored > replay).
 */
export function saveMatchDetail(detail: MatchDetail): boolean {
  if (loadMatchDetail(detail.matchId)) return false;
  write(MATCH_DETAIL_PREFIX + detail.matchId, JSON.stringify(detail));
  return true;
}

export function loadMatchDetail(matchId: string): MatchDetail | null {
  const raw = read(MATCH_DETAIL_PREFIX + matchId);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MatchDetail;
  } catch {
    return null;
  }
}

export function findResultByFixture(
  fixtureId: string,
): StoredMatchResult | undefined {
  return loadMatchResults().find((r) => r.fixtureId === fixtureId);
}
