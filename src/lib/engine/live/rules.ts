// COACHLINE — Live match engine: aturan IFAB (offside, foul, kartu,
// bola keluar, advantage).
//
// Fungsi-fungsi di sini murni (tidak memutasi match) kecuali yang
// bernama jelas; simulation.ts yang memutuskan kapan aturan diterapkan.

import { attr01, clamp } from "./rng";
import {
  FIELD_LENGTH,
  FIELD_WIDTH,
  GOAL_HALF_WIDTH,
  GOAL_Y_CENTER,
} from "./physics";
import type { SimPlayer, TeamIndex } from "./types";

export interface OutOfBoundsResult {
  kind: "none" | "goal" | "corner" | "goalkick" | "throwin";
  /** Tim yang mendapat bola (untuk corner/goalkick/throwin). */
  team: TeamIndex | null;
  x: number;
  y: number;
}

/**
 * Klasifikasi bola yang melewati batas lapangan.
 * lastTouchTeam = tim yang terakhir menyentuh bola.
 * goalLine: garis gawang yang dilewati ('home' = x=0, 'away' = x=105).
 * Mengembalikan 'goal' bila bola melewati garis gawang DI DALAM mulut
 * gawang dan di bawah mistar — gol hanya dari sini.
 */
export function classifyOutOfBounds(
  x: number,
  y: number,
  z: number,
  lastTouchTeam: TeamIndex | null,
  attackDirOfLastTouch: number,
): OutOfBoundsResult {
  const none: OutOfBoundsResult = { kind: "none", team: null, x, y };
  if (lastTouchTeam === null) return none;

  // Garis gawang.
  if (x < 0 || x > FIELD_LENGTH) {
    const inMouth =
      Math.abs(y - GOAL_Y_CENTER) <= GOAL_HALF_WIDTH && z < 2.44;
    if (inMouth) return { kind: "goal", team: null, x, y };
    // Bola keluar melewati garis gawang: corner bila yang menyentuh
    // terakhir tim bertahan (menyerang ke arah berlawanan), goal kick
    // bila yang menyentuh terakhir tim menyerang.
    // attackDirOfLastTouch: +1 bila tim itu menyerang +x.
    const crossedRight = x > FIELD_LENGTH;
    const attackingTowardCrossed =
      (crossedRight && attackDirOfLastTouch > 0) ||
      (!crossedRight && attackDirOfLastTouch < 0);
    if (attackingTowardCrossed) {
      // Tim menyerang yang terakhir menyentuh -> goal kick lawan.
      return {
        kind: "goalkick",
        team: (1 - lastTouchTeam) as TeamIndex,
        x: crossedRight ? FIELD_LENGTH : 0,
        y: clamp(y, 10, FIELD_WIDTH - 10),
      };
    }
    return {
      kind: "corner",
      team: (1 - lastTouchTeam) as TeamIndex,
      x: crossedRight ? FIELD_LENGTH : 0,
      y: y < GOAL_Y_CENTER ? 0 : FIELD_WIDTH,
    };
  }

  // Garis samping (throw-in).
  if (y < 0 || y > FIELD_WIDTH) {
    return {
      kind: "throwin",
      team: (1 - lastTouchTeam) as TeamIndex,
      x: clamp(x, 0, FIELD_LENGTH),
      y: y < 0 ? 0 : FIELD_WIDTH,
    };
  }
  return none;
}

/**
 * Garis offside (koordinat x) untuk tim menyerang: posisi pemain
 * bertahan kedua dari belakang (termasuk kiper), dihitung dari arah
 * serangan tim menyerang. Bila tim menyerang +x, garis = x terbesar
 * kedua dari pemain bertahan; bila menyerang -x, garis = x terkecil
 * kedua. Mengembalikan null bila tidak ada cukup pemain bertahan.
 */
export function offsideLine(
  players: SimPlayer[],
  defendingTeam: TeamIndex,
  attackDir: number,
): number | null {
  const defenders = players
    .filter((p) => p.team === defendingTeam && p.onField)
    .map((p) => p.x)
    .sort((a, b) => (attackDir > 0 ? b - a : a - b));
  if (defenders.length < 2) return null;
  return defenders[1];
}

/**
 * Apakah pemain berada dalam posisi offside (IFAB Law 11, versi
 * sederhana: di depan bola DAN di depan garis offside DAN di paruh
 * lapangan lawan). Tidak berlaku bila operan berasal dari tendangan
 * gawang / throw-in / corner — caller yang menandai itu.
 */
export function isOffsidePosition(
  p: SimPlayer,
  ballX: number,
  line: number | null,
  attackDir: number,
): boolean {
  if (line === null) return false;
  const inOppHalf =
    attackDir > 0 ? p.x > FIELD_LENGTH / 2 : p.x < FIELD_LENGTH / 2;
  if (!inOppHalf) return false;
  const aheadOfBall =
    attackDir > 0 ? p.x > ballX + 0.05 : p.x < ballX - 0.05;
  if (!aheadOfBall) return false;
  return attackDir > 0 ? p.x > line + 0.05 : p.x < line - 0.05;
}

/**
 * Probabilitas tekel berhasil. Tackling vs dribbling/balance lawan,
 * jenis tekel (slide lebih berisiko), dan apakah dari belakang.
 */
export function tackleSuccessChance(opts: {
  tackler: SimPlayer;
  carrier: SimPlayer;
  slide: boolean;
  fromBehind: boolean;
}): number {
  const { tackler, carrier, slide, fromBehind } = opts;
  let p =
    0.42 +
    (attr01(tackler.attrs.tackling, 50) - 0.5) * 0.5 -
    (attr01(carrier.attrs.dribbling, 50) - 0.5) * 0.3 -
    (attr01(carrier.attrs.balance, 50) - 0.5) * 0.2;
  if (slide) p += 0.06;
  if (fromBehind) p -= 0.12;
  if (tackler.stamina < 30) p -= 0.08;
  return clamp(p, 0.08, 0.85);
}

/** Probabilitas tekel gagal berubah menjadi pelanggaran. */
export function foulChance(opts: {
  tackler: SimPlayer;
  slide: boolean;
  fromBehind: boolean;
  aggressive: boolean;
}): number {
  const { tackler, slide, fromBehind, aggressive } = opts;
  let p = 0.08 + attr01(tackler.attrs.aggression, 50) * 0.16;
  if (slide) p += 0.1;
  if (fromBehind) p += 0.06;
  if (aggressive) p += 0.05;
  if (tackler.attrs.tackling < 45) p += 0.05;
  return clamp(p, 0.03, 0.8);
}

/** Keputusan kartu untuk sebuah pelanggaran. */
export type CardDecision = "none" | "yellow" | "red";

export function cardDecision(opts: {
  slide: boolean;
  fromBehind: boolean;
  inBox: boolean;
  deniesClearChance: boolean;
  alreadyYellow: boolean;
  roll: number;
}): CardDecision {
  const { roll } = opts;
  let yellowP = 0.1;
  let redP = 0.002;
  if (opts.slide) yellowP += 0.12;
  if (opts.fromBehind) yellowP += 0.08;
  if (opts.deniesClearChance) {
    yellowP += 0.12;
    redP += 0.01;
  }
  if (opts.inBox) yellowP += 0.04;
  if (opts.alreadyYellow) {
    // Pelanggaran apa pun oleh pemain berkartu kuning berisiko besar.
    yellowP = Math.max(yellowP, 0.3);
  }
  if (roll < redP) return "red";
  if (roll < redP + yellowP) return "yellow";
  return "none";
}

/** Apakah titik berada di dalam kotak penalti (cek y juga). */
export function inPenaltyArea(x: number, y: number, goalX: 0 | 105): boolean {
  const dist = goalX === 0 ? x : FIELD_LENGTH - x;
  if (dist > 16.5) return false;
  return y >= GOAL_Y_CENTER - 20.15 && y <= GOAL_Y_CENTER + 20.15;
}

/** Jarak dari titik ke gawang yang diserang (untuk keputusan tembak). */
export function distanceToGoal(
  x: number,
  y: number,
  attackDir: number,
): number {
  const gx = attackDir > 0 ? FIELD_LENGTH : 0;
  return Math.hypot(gx - x, GOAL_Y_CENTER - y);
}
