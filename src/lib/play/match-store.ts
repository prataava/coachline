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
import {
  GAME_CAREER_PREFIX,
  careerIdForGame,
  loadUnifiedCareer,
} from "@/lib/game/career-store";
import { CAREER_KEY } from "@/lib/store/career-store";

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
 * ID karier AKTIF saat ini — key slot karier game
 * (`coachline:game:career:<slot>`) atau key karier legacy
 * (`coachline:career`); null bila tidak ada karier sama sekali.
 * Dipakai untuk menstempel hasil career agar ter-scope ke karier
 * pemiliknya (lihat `saveMatchResult`).
 */
export function activeCareerId(): string | null {
  const unified = loadUnifiedCareer();
  if (unified.game) return careerIdForGame(unified.game);
  if (unified.legacy) return CAREER_KEY;
  return null;
}

/**
 * Simpan hasil pertandingan. Idempotent per matchId: bila hasil dengan
 * matchId yang sama sudah ada, kembalikan { saved: false, duplicate: true }
 * dan jangan menambah entri baru.
 *
 * SCOPE KARIR (perbaikan soft-lock lintas slot, Des 2026): hasil
 * source "career" tanpa `careerId` OTOMATIS distempel dengan karier
 * aktif — pemanggil boleh juga mengisinya sendiri; nilai eksplisit
 * pemanggil tidak ditimpa. Hasil "quick"/"classic" tidak distempel.
 * `careerId` eksplisit pemanggil dihormati apa adanya.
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
  // Stempel scope karier (lihat docstring di atas): jangan mutasi objek
  // pemanggil — settlement di bawah menerima salinan berstempel.
  const stamped: StoredMatchResult =
    result.source === "career" && !result.careerId
      ? { ...result, careerId: activeCareerId() ?? undefined }
      : result;
  existing.push(stamped);
  existing.sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  write(MATCH_RESULTS_KEY, JSON.stringify(existing));
  if (stamped.detail) {
    saveMatchDetail(stamped.detail);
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
  if (stamped.source === "career") {
    const outcome = trySettleCareerMatch(stamped);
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
  careerId?: string | null,
): StoredMatchResult | undefined {
  return loadMatchResults().find(
    (r) =>
      r.fixtureId === fixtureId &&
      // Bila careerId diberikan, HANYA hasil milik karier itu yang
      // cocok — hasil karier lain dan hasil lama TANPA careerId
      // (legacy tak ber-scope) tidak boleh mengunci/menampilkan skor
      // di karier ini. Tanpa careerId, perilaku lama dipertahankan
      // (dipakai tampilan non-karier).
      (careerId == null || r.careerId === careerId),
  );
}

/**
 * Seluruh hasil milik SATU karier saja. Hasil tanpa `careerId`
 * TIDAK termasuk — legacy tak ber-scope bukan milik karier mana pun.
 */
export function loadMatchResultsForCareer(
  careerId: string,
): StoredMatchResult[] {
  return loadMatchResults().filter((r) => r.careerId === careerId);
}

/**
 * Hasil milik karier LEGACY berdasarkan ledger settlement-nya
 * (`settledMatchIds`): store global hanya dipakai sebagai kamus
 * matchId → hasil, bukan sebagai bukti "sudah dimainkan". Hasil
 * karier game yang ikut ter-settlement ke legacy (write-back
 * `trySettleCareerMatch`) DIKECUALIKAN — bukan hasil karier legacy.
 * Hasil lama tanpa `careerId` tetap dihitung (kompatibilitas save
 * lama); fixtureId format game-nya tidak pernah sama dengan
 * fixtureId legacy, jadi tidak bisa mengunci fixture legacy.
 */
export function loadLegacyCareerResults(
  settledMatchIds: string[] | undefined,
): StoredMatchResult[] {
  if (!settledMatchIds || settledMatchIds.length === 0) return [];
  const byMatchId = new Map(
    loadMatchResults().map((r) => [r.matchId, r]),
  );
  const out: StoredMatchResult[] = [];
  for (const matchId of settledMatchIds) {
    const found = byMatchId.get(matchId);
    if (
      found &&
      !(found.careerId && found.careerId.startsWith(GAME_CAREER_PREFIX))
    ) {
      out.push(found);
    }
  }
  return out;
}

/**
 * FixtureId yang sudah dimainkan KARIR GAME ini — persis yang dipakai
 * halaman `/play/career` (dan gate Continue di hub, yang membaca
 * `game.results` yang sama). Sumber kebenaran = `game.results` karier
 * aktif + hasil global HANYA bila `careerId`-nya cocok. Hasil karier
 * lain / hasil lama tanpa `careerId` TIDAK masuk — fixtureId game
 * deterministik per klub + musim, jadi store global mentah akan
 * mengunci fixture karier lain (soft-lock lintas slot).
 */
export function playedFixtureIdsForGameCareer(
  gameResults: { fixtureId: string }[] | undefined,
  careerId: string,
): Set<string> {
  const played = new Set((gameResults ?? []).map((r) => r.fixtureId));
  for (const r of loadMatchResultsForCareer(careerId)) {
    if (r.fixtureId) played.add(r.fixtureId);
  }
  return played;
}

/**
 * FixtureId yang sudah dimainkan KARIR LEGACY ini — persis yang dipakai
 * halaman `/play/career` (cabang legacy) dan gate `mayAdvanceWeek` di
 * `/training`. Bukti = ledger settlement karier ini + hasil global
 * berstempel key legacy. Store global mentah tidak dipakai.
 */
export function playedFixtureIdsForLegacyCareer(
  settledMatchIds: string[] | undefined,
): Set<string> {
  const played = new Set(
    loadLegacyCareerResults(settledMatchIds)
      .filter((r) => r.fixtureId)
      .map((r) => r.fixtureId as string),
  );
  for (const r of loadMatchResultsForCareer(CAREER_KEY)) {
    if (r.fixtureId) played.add(r.fixtureId);
  }
  return played;
}
