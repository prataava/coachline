// COACHLINE — Direct Play: logika input + pemain yang dikontrol.
//
// PENTING — pemain yang dikontrol TIDAK diekspos getState() engine.
// Fungsi di sini MENCERMINKAN logika engine (simulation.ts:
// ensureControlledPlayer + cabang switch di applyPendingDirect) agar UI
// dan engine sepakat tentang siapa yang dikontrol:
//   1. Bila tim home menguasai bola → pembawa bola.
//   2. Bila tidak → pemain yang terakhir dikontrol (mis. hasil switch),
//      selama masih di lapangan.
//   3. Bila tidak ada → pemain home non-GK terdekat bola.
//   Switch (saat bertahan) memilih rekan home terdekat bola, TERMASUK
//   GK — sama seperti engine. Batasan jujur: bila pengguna switch ke GK
//   lalu tim home merebut bola, engine kembali ke pembawa bola (aturan 1).

import type { DirectInput, MatchState } from "@/lib/engine/live/types";
import type { ControlActionId } from "./controls";

/** Tombol kontekstual (spec §2B): berubah menyerang ↔ bertahan. */
export const ATTACK_ACTIONS: ControlActionId[] = [
  "pass",
  "through",
  "shoot",
  "cross",
  "sprint",
  "skill",
  "tackle",
  "switch",
];

export const DEFEND_ACTIONS: ControlActionId[] = [
  "tackle",
  "slide",
  "sprint",
  "switch",
];

/** Label tombol virtual (aksi "press" hanya ada di kontrol sentuh). */
export type VirtualActionId =
  | ControlActionId
  | "press";

export const ATTACK_BUTTONS: { id: VirtualActionId; label: string }[] = [
  { id: "pass", label: "PASS" },
  { id: "through", label: "THROUGH" },
  { id: "shoot", label: "SHOOT" },
  { id: "cross", label: "CROSS" },
  { id: "sprint", label: "SPRINT" },
  { id: "skill", label: "SKILL" },
  { id: "tackle", label: "TACKLE" },
  { id: "switch", label: "SWITCH" },
];

export const DEFEND_BUTTONS: { id: VirtualActionId; label: string }[] = [
  { id: "press", label: "PRESS" },
  { id: "tackle", label: "STAND TACKLE" },
  { id: "slide", label: "SLIDE" },
  { id: "sprint", label: "SPRINT" },
  { id: "switch", label: "SWITCH" },
];

function homePlayerById(
  state: MatchState,
  id: string | null,
): MatchState["players"][number] | undefined {
  if (!id) return undefined;
  return state.players.find((p) => p.id === id && p.team === 0);
}

function dist(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Apakah tim home sedang menguasai bola? */
export function isHomeAttacking(state: MatchState): boolean {
  if (!state.ball.ownerId) return state.possession === 0;
  const owner = state.players.find((p) => p.id === state.ball.ownerId);
  return owner?.team === 0;
}

export function deriveControlledPlayer(
  state: MatchState,
  prevId: string | null,
): string | null {
  const owner = state.ball.ownerId
    ? state.players.find((p) => p.id === state.ball.ownerId)
    : undefined;
  if (owner && owner.team === 0) return owner.id;
  const prev = homePlayerById(state, prevId);
  if (prev) return prev.id;
  let best: MatchState["players"][number] | undefined;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0 || p.position === "GK") continue;
    const d = dist(p, state.ball);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best?.id ?? null;
}

/** Target switch: rekan home terdekat bola, tidak termasuk pemain aktif (GK boleh). */
export function nextSwitchTarget(
  state: MatchState,
  currentId: string | null,
): string | null {
  let best: MatchState["players"][number] | undefined;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0 || p.id === currentId) continue;
    const d = dist(p, state.ball);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best?.id ?? null;
}

/**
 * Garis offside (IFAB Law 11): posisi pemain bertahan kedua dari
 * belakang tim bertahan, diukur dari arah serang tim menyerang.
 * null = tidak ada garis yang bermakna (mis. bola di paruh sendiri).
 */
export function offsideLine(
  state: MatchState,
  attackingTeam: 0 | 1,
  attackDir: 1 | -1,
): number | null {
  const defending = (1 - attackingTeam) as 0 | 1;
  const xs = state.players
    .filter((p) => p.team === defending)
    .map((p) => p.x)
    .sort((a, b) => (attackDir > 0 ? b - a : a - b));
  if (xs.length < 2) return null;
  return xs[1];
}

export interface MergedInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  /** Aksi sekali tekan yang aktif pada tick ini (dikonsumsi sekali). */
  edges: Set<ControlActionId>;
}

/** Gabungkan sumber gerak (keyboard/joystick/gamepad) menjadi DirectInput. */
export function buildDirectInput(m: MergedInput): DirectInput {
  const mag = Math.hypot(m.moveX, m.moveY);
  const nx = mag > 1 ? m.moveX / mag : m.moveX;
  const ny = mag > 1 ? m.moveY / mag : m.moveY;
  return {
    moveX: Math.max(-1, Math.min(1, nx)),
    moveY: Math.max(-1, Math.min(1, ny)),
    sprint: m.sprint,
    pass: m.edges.has("pass") || undefined,
    through: m.edges.has("through") || undefined,
    shoot: m.edges.has("shoot") || undefined,
    cross: m.edges.has("cross") || undefined,
    skill: m.edges.has("skill") || undefined,
    tackle: m.edges.has("tackle") || undefined,
    slide: m.edges.has("slide") || undefined,
    switch: m.edges.has("switch") || undefined,
  };
}
