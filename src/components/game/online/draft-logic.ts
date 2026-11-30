// COACHLINE Phase 3 — Draft Arena (ONLINE-HONEST, Gelombang 2B).
//
// Draft pemain LOKAL yang jujur: pool dari database nyata (7.977 pemain),
// pick bergantian melawan rival AI LOKAL (bukan pemain online sungguhan),
// skuad hasil draft tersimpan di localStorage.
//
// BATASAN JUJUR (lihat ~/workspace/coachline-phase2/MULTIPLAYER-ARCHITECTURE.md
// §7.1): draft pick + turnamen antar pemain butuh server (urutan pick,
// timer pick, bracket). Yang berfungsi di sini HANYA draft lokal vs AI:
// pool + UI pick + simpan skuad. Turnamen draft = spec-only.
// Skuad draft BISA dimainkan vs AI di match shell (INTEGRATE-B):
// src/lib/play/draft-match.ts membangun MatchConfig dengan pemain draft
// lengkap, dan src/lib/play/match-squads.ts memakainya apa adanya.
//
// File ini MURNI (tanpa DOM) kecuali helper storage yang di-guard
// typeof window — sama seperti src/lib/game/screens.ts — agar bisa
// diuji dengan vitest tanpa browser.
//
// Key localStorage BARU (kontrak Phase 3: coachline:game:* — JANGAN
// menimpa key lama):
//   coachline:game:draft:active — draft yang sedang berjalan
//   coachline:game:draft:squads — skuad draft yang sudah disimpan

import { FORMATIONS, getFormation } from "@/lib/engine/tactical-engine";
import type {
  FormationSlot,
  PlayerSummary,
  PositionCode,
} from "@/lib/data/types";

export const DRAFT_ACTIVE_KEY = "coachline:game:draft:active";
export const DRAFT_SQUADS_KEY = "coachline:game:draft:squads";

/** Jumlah pemain dalam satu skuad draft (Starting XI). */
export const DRAFT_SQUAD_SIZE = 11;

/** Maksimal skuad draft tersimpan (yang terlama dibuang). */
export const MAX_SAVED_SQUADS = 10;

/** Ringkasan pemain yang cukup untuk draft + tampilan skuad tersimpan. */
export interface DraftPoolPlayer {
  id: string;
  name: string;
  clubId: string | null;
  leagueId: string | null;
  position: PositionCode;
  detail: string;
  number: number | null;
  nationality: string;
  age: number | null;
  overall: number;
}

export function toDraftPoolPlayer(p: PlayerSummary): DraftPoolPlayer {
  return {
    id: p.id,
    name: p.name,
    clubId: p.clubId,
    leagueId: p.leagueId,
    position: p.position,
    detail: p.detail,
    number: p.number,
    nationality: p.nationality,
    age: p.age,
    overall: p.overall,
  };
}

/** Satu pick pengguna: pemain di slot formasi tertentu. */
export interface DraftPick {
  slotIndex: number;
  playerId: string;
}

/** State draft yang sedang berjalan (disimpan di DRAFT_ACTIVE_KEY). */
export interface DraftState {
  id: string;
  name: string;
  formationId: string;
  /** Pick pengguna per slot (slotIndex unik). */
  userPicks: DraftPick[];
  /** ID pemain yang sudah diambil rival AI lokal. */
  rivalPicks: string[];
  /** Pick terakhir rival (untuk ditampilkan di UI). */
  rivalLastPick: string | null;
  createdAt: string;
}

/** Skuad draft yang sudah selesai + disimpan (DRAFT_SQUADS_KEY). */
export interface DraftSquadRecord {
  id: string;
  name: string;
  formationId: string;
  picks: DraftPick[];
  /** Snapshot pemain yang di-pick (agar daftar tersimpan bisa tampil
   *  tanpa memuat ulang seluruh database). */
  players: DraftPoolPlayer[];
  /** Rata-rata overall XI (ESTIMASI GAME, bukan rating resmi). */
  avgOverall: number;
  createdAt: string;
}

/* ------------------------- formasi ------------------------- */

/** Formasi yang bisa dipakai draft (semua formasi 11 slot). */
export function draftFormations(): { id: string; name: string }[] {
  return FORMATIONS.filter((f) => f.slots.length === DRAFT_SQUAD_SIZE).map(
    (f) => ({ id: f.id, name: f.name }),
  );
}

export function draftFormationSlots(formationId: string): FormationSlot[] {
  return getFormation(formationId)?.slots ?? [];
}

/** Posisi yang wajib diisi slot tertentu. */
export function slotPosition(
  formationId: string,
  slotIndex: number,
): PositionCode | null {
  const slots = draftFormationSlots(formationId);
  return slots[slotIndex]?.position ?? null;
}

/* ------------------------- state murni ------------------------- */

export function newDraftId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `draft-${crypto.randomUUID()}`;
  }
  return `draft-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function createDraft(name: string, formationId: string): DraftState {
  const trimmed = name.trim() || "Draft XI";
  const validFormation =
    getFormation(formationId) ?? getFormation("4-4-2")!;
  return {
    id: newDraftId(),
    name: trimmed,
    formationId: validFormation.id,
    userPicks: [],
    rivalPicks: [],
    rivalLastPick: null,
    createdAt: new Date().toISOString(),
  };
}

/** Semua ID pemain yang sudah tidak tersedia (dipakai user + rival). */
export function takenPlayerIds(state: DraftState): Set<string> {
  const taken = new Set<string>(state.rivalPicks);
  for (const pick of state.userPicks) taken.add(pick.playerId);
  return taken;
}

export function isSlotFilled(state: DraftState, slotIndex: number): boolean {
  return state.userPicks.some((p) => p.slotIndex === slotIndex);
}

export function filledCount(state: DraftState): number {
  return state.userPicks.length;
}

export function isDraftComplete(state: DraftState): boolean {
  return state.userPicks.length >= DRAFT_SQUAD_SIZE;
}

/** Slot kosong pertama (untuk auto-advance setelah tiap pick). */
export function nextEmptySlot(state: DraftState): number | null {
  const slots = draftFormationSlots(state.formationId);
  for (let i = 0; i < slots.length; i++) {
    if (!isSlotFilled(state, i)) return i;
  }
  return null;
}

export type PickResult =
  | { ok: true; state: DraftState; rivalPick: DraftPoolPlayer | null }
  | { ok: false; error: string };

/**
 * Pengguna mengambil `player` untuk `slotIndex`, lalu rival AI lokal
 * otomatis mengambil pemain terbaik yang tersisa (overall tertinggi).
 * Rival adalah AI LOKAL — bukan pemain online; namanya di UI selalu
 * "Rival (AI Lokal)" agar tidak ada yang menyamar sebagai manusia.
 */
export function pickPlayer(
  state: DraftState,
  slotIndex: number,
  player: DraftPoolPlayer,
  pool: DraftPoolPlayer[],
): PickResult {
  const slots = draftFormationSlots(state.formationId);
  const slot = slots[slotIndex];
  if (!slot) return { ok: false, error: "Slot tidak dikenal." };
  if (isSlotFilled(state, slotIndex)) {
    return { ok: false, error: "Slot sudah terisi." };
  }
  if (player.position !== slot.position) {
    return {
      ok: false,
      error: `Slot ini butuh ${slot.position}, bukan ${player.position}.`,
    };
  }
  const taken = takenPlayerIds(state);
  if (taken.has(player.id)) {
    return { ok: false, error: "Pemain ini sudah diambil (oleh kamu atau rival)." };
  }

  const next: DraftState = {
    ...state,
    userPicks: [...state.userPicks, { slotIndex, playerId: player.id }],
    rivalPicks: [...state.rivalPicks],
    rivalLastPick: state.rivalLastPick,
  };

  // Giliran rival: pemain terbaik yang tersisa (overall tertinggi,
  // lalu nama — deterministik, bisa dijelaskan, bukan acak).
  let rivalPick: DraftPoolPlayer | null = null;
  if (!isDraftComplete(next)) {
    const takenAfter = takenPlayerIds(next);
    const remaining = pool
      .filter((p) => !takenAfter.has(p.id))
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
    rivalPick = remaining[0] ?? null;
    if (rivalPick) {
      next.rivalPicks = [...next.rivalPicks, rivalPick.id];
      next.rivalLastPick = rivalPick.id;
    }
  }

  return { ok: true, state: next, rivalPick };
}

/**
 * Ubah draft yang sudah lengkap menjadi record skuad tersimpan.
 * Mengembalikan null bila draft belum lengkap.
 */
export function buildSquadRecord(
  state: DraftState,
  pool: DraftPoolPlayer[],
): DraftSquadRecord | null {
  if (!isDraftComplete(state)) return null;
  const byId = new Map(pool.map((p) => [p.id, p]));
  const players: DraftPoolPlayer[] = [];
  for (const pick of [...state.userPicks].sort(
    (a, b) => a.slotIndex - b.slotIndex,
  )) {
    const p = byId.get(pick.playerId);
    if (!p) return null; // pemain pick tidak ada di pool — jangan simpan setengah.
    players.push(p);
  }
  const avgOverall =
    players.length > 0
      ? Math.round(
          (players.reduce((s, p) => s + p.overall, 0) / players.length) * 10,
        ) / 10
      : 0;
  return {
    id: state.id,
    name: state.name,
    formationId: state.formationId,
    picks: [...state.userPicks].sort((a, b) => a.slotIndex - b.slotIndex),
    players,
    avgOverall,
    createdAt: new Date().toISOString(),
  };
}

/* ------------------------- storage (guarded) ------------------------- */

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh / tidak tersedia: abaikan, jangan crash game.
  }
}

function removeStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // abaikan
  }
}

export function loadActiveDraft(): DraftState | null {
  const raw = readStorage(DRAFT_ACTIVE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DraftState;
    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.formationId !== "string" ||
      !Array.isArray(parsed.userPicks) ||
      !Array.isArray(parsed.rivalPicks)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveDraft(state: DraftState): void {
  writeStorage(DRAFT_ACTIVE_KEY, JSON.stringify(state));
}

export function clearActiveDraft(): void {
  removeStorage(DRAFT_ACTIVE_KEY);
}

export function loadSavedSquads(): DraftSquadRecord[] {
  const raw = readStorage(DRAFT_SQUADS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as DraftSquadRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s) =>
        s &&
        typeof s.id === "string" &&
        Array.isArray(s.players) &&
        s.players.length === DRAFT_SQUAD_SIZE,
    );
  } catch {
    return [];
  }
}

export function saveSquadRecord(record: DraftSquadRecord): DraftSquadRecord[] {
  const list = loadSavedSquads().filter((s) => s.id !== record.id);
  list.unshift(record);
  const trimmed = list.slice(0, MAX_SAVED_SQUADS);
  writeStorage(DRAFT_SQUADS_KEY, JSON.stringify(trimmed));
  return trimmed;
}

export function deleteSquadRecord(id: string): DraftSquadRecord[] {
  const list = loadSavedSquads().filter((s) => s.id !== id);
  writeStorage(DRAFT_SQUADS_KEY, JSON.stringify(list));
  return list;
}
