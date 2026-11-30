// COACHLINE — Live match engine: pengambilan keputusan AI untuk 22 pemain.
//
// AI memilih aksi TERBAIK berdasarkan situasi (bukan acak): skor tiap
// opsi (oper / tembak / dribble / umpan silang / tekel) lalu pilih yang
// tertinggi, dengan noise keputusan yang diatur Difficulty. Noise inilah
// yang membedakan beginner dari legendary — BUKAN boost statistik.

import { attr01, clamp, dist2d, type Rng } from "./rng";
import {
  FIELD_LENGTH,
  FIELD_WIDTH,
  GOAL_HALF_WIDTH,
  GOAL_Y_CENTER,
} from "./physics";
import { distanceToGoal, isOffsidePosition, offsideLine } from "./rules";
import { expectedGoals, shotContext } from "./xg";
import type {
  BallState,
  Difficulty,
  SimPlayer,
  Tactics,
} from "./types";

/** Parameter AI per tingkat kesulitan (reaksi, error posisi, noise keputusan). */
export interface DifficultyParams {
  /** Interval antar keputusan AI (detik). */
  reaction: number;
  /** Error posisi target (meter) — makin kecil makin presisi. */
  error: number;
  /** Noise skor keputusan (0 = selalu pilih terbaik). */
  noise: number;
  /** Bonus radius pressing (meter). */
  pressBonus: number;
  /** Delay reaksi kiper terhadap tembakan (detik). */
  gkReaction: number;
}

export function difficultyParams(d: Difficulty): DifficultyParams {
  switch (d) {
    case "beginner":
      return { reaction: 0.55, error: 3.5, noise: 0.5, pressBonus: -2, gkReaction: 0.45 };
    case "amateur":
      return { reaction: 0.45, error: 2.8, noise: 0.4, pressBonus: -1, gkReaction: 0.38 };
    case "semipro":
      return { reaction: 0.35, error: 2.0, noise: 0.3, pressBonus: 0, gkReaction: 0.3 };
    case "professional":
      return { reaction: 0.25, error: 1.4, noise: 0.18, pressBonus: 1, gkReaction: 0.22 };
    case "worldclass":
      return { reaction: 0.18, error: 0.9, noise: 0.1, pressBonus: 2, gkReaction: 0.15 };
    case "legendary":
      return { reaction: 0.12, error: 0.5, noise: 0.05, pressBonus: 3, gkReaction: 0.1 };
  }
}

export interface AiContext {
  players: SimPlayer[];
  ball: BallState;
  attackDir: [number, number];
  tactics: [Tactics, Tactics];
  /** Parameter AI tim away (lawan) — diatur Difficulty. */
  awayParams: DifficultyParams;
  /** Parameter AI tim home — baseline professional. */
  homeParams: DifficultyParams;
  /** Mode direct: rekan setim pemain manusia ikut Difficulty. */
  directMode: boolean;
  controlledPlayerId: string | null;
  rng: Rng;
  simTime: number;
  /** Faktor error operan dari cuaca (1 = normal). */
  weatherPassError: number;
}

export function paramsFor(
  p: SimPlayer,
  ctx: AiContext,
): DifficultyParams {
  if (p.team === 1) return ctx.awayParams;
  if (ctx.directMode && p.id !== ctx.controlledPlayerId) return ctx.awayParams;
  return ctx.homeParams;
}

export type AiAction =
  | { type: "hold" }
  | { type: "dribble"; tx: number; ty: number; sprint: boolean }
  | { type: "pass"; targetId: string }
  | { type: "through"; targetId: string }
  | { type: "shoot" }
  | { type: "cross" }
  | { type: "clear" }
  | { type: "tackle"; slide: boolean };

function teamOf(p: SimPlayer): 0 | 1 {
  return p.team;
}

function goalXFor(p: SimPlayer, ctx: AiContext): number {
  return ctx.attackDir[p.team] > 0 ? FIELD_LENGTH : 0;
}

function nearestOpponent(
  p: SimPlayer,
  ctx: AiContext,
  maxDist = Infinity,
): SimPlayer | null {
  let best: SimPlayer | null = null;
  let bestD = maxDist;
  for (const q of ctx.players) {
    if (q.team === p.team || !q.onField) continue;
    const d = dist2d(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

function nearestTeammateDist(p: SimPlayer, ctx: AiContext): number {
  let best = Infinity;
  for (const q of ctx.players) {
    if (q.team !== p.team || q.id === p.id || !q.onField) continue;
    best = Math.min(best, dist2d(p.x, p.y, q.x, q.y));
  }
  return best;
}

/** Skor rekan sebagai target operan (makin tinggi makin baik).
 * Rekan yang berada di posisi offside TIDAK dipilih — operan ke
 * pemain offside hanya membuang serangan. */
export function scorePassTarget(
  passer: SimPlayer,
  target: SimPlayer,
  ctx: AiContext,
): number {
  const dir = ctx.attackDir[passer.team];
  const d = dist2d(passer.x, passer.y, target.x, target.y);
  if (d < 1.5 || d > 55) return -Infinity;
  // Jangan oper ke pemain yang sedang offside.
  const inOppHalf =
    dir > 0 ? passer.x > FIELD_LENGTH / 2 : passer.x < FIELD_LENGTH / 2;
  if (inOppHalf) {
    const line = offsideLine(
      ctx.players,
      (1 - passer.team) as 0 | 1,
      dir,
    );
    if (isOffsidePosition(target, passer.x, line, dir)) return -Infinity;
  }
  const progress = (target.x - passer.x) * dir; // meter maju ke gawang lawan
  const openness = nearestOpponent(target, ctx, 12)
    ? 12 - dist2d(target.x, target.y, nearestOpponent(target, ctx)!.x, nearestOpponent(target, ctx)!.y)
    : 12;
  const forwardBonus = clamp(progress / 25, -0.5, 1);
  const distPenalty = d > 30 ? (d - 30) * 0.02 : 0;
  const vision = attr01(passer.attrs.vision, 50);
  return (
    0.5 +
    forwardBonus * 0.55 +
    clamp(openness / 12, 0, 1) * 0.8 -
    distPenalty +
    vision * 0.15
  );
}

function bestPassTarget(
  p: SimPlayer,
  ctx: AiContext,
  params: DifficultyParams,
): SimPlayer | null {
  let best: SimPlayer | null = null;
  let bestScore = -Infinity;
  for (const q of ctx.players) {
    if (q.team !== p.team || q.id === p.id || !q.onField) continue;
    if (q.position === "GK") continue;
    const score =
      scorePassTarget(p, q, ctx) + ctx.rng.gaussian() * params.noise;
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

/**
 * Keputusan pemain yang menguasai bola. Mengembalikan aksi terbaik:
 * tembak bila xG cukup, crossing dari sayap, through pass ke pelari,
 * operan aman, atau dribble bila ada ruang.
 */
export function decideWithBall(p: SimPlayer, ctx: AiContext): AiAction {
  const params = paramsFor(p, ctx);
  const tac = ctx.tactics[p.team];
  const gx = goalXFor(p, ctx);
  const dir = ctx.attackDir[p.team];
  const distGoal = distanceToGoal(p.x, p.y, dir);
  const opp = nearestOpponent(p, ctx);
  const pressure = opp ? dist2d(p.x, p.y, opp.x, opp.y) : 99;
  const inFinalThird =
    dir > 0 ? p.x > FIELD_LENGTH * 0.66 : p.x < FIELD_LENGTH * 0.34;
  const inBox =
    Math.abs(gx - p.x) < 16.5 &&
    Math.abs(p.y - GOAL_Y_CENTER) < 20.15;

  // --- Tembak? (tidak saat baru menembak — butuh kontrol dulu) ---
  if (distGoal < 34 && p.position !== "GK" && p.skillCooldownUntil <= ctx.simTime) {
    const xg = expectedGoals(
      shotContext(p.x, p.y, dir, pressure, inBox ? "open" : "long", p.speed < 5),
    );
    const threshold =
      0.22 - tac.urgency * 0.03 - (tac.mentality === "attacking" ? 0.02 : 0);
    const decisionBonus = (attr01(p.attrs.decisions, 50) - 0.5) * 0.05;
    if (xg + decisionBonus + ctx.rng.gaussian() * params.noise * 0.4 > threshold) {
      return { type: "shoot" };
    }
  }

  // --- Crossing dari sayap di sepertiga akhir ---
  const wide = Math.abs(p.y - GOAL_Y_CENTER) > 16;
  if (inFinalThird && wide && p.position !== "DF") {
    const runners = ctx.players.filter(
      (q) =>
        q.team === p.team &&
        q.onField &&
        q.position === "FW" &&
        Math.abs(gx - q.x) < 20,
    );
    if (runners.length > 0 && ctx.rng.chance(0.6)) {
      return { type: "cross" };
    }
  }

  // --- Through pass ke penyerang yang berlari (hanya yang onside) ---
  const runners = ctx.players.filter(
    (q) =>
      q.team === p.team &&
      q.onField &&
      (q.position === "FW" || q.position === "MF") &&
      (q.x - p.x) * dir > 6 &&
      (q.x - p.x) * dir < 35,
  );
  const line = offsideLine(ctx.players, (1 - p.team) as 0 | 1, dir);
  const onsideRunners = runners.filter(
    (q) => !isOffsidePosition(q, p.x, line, dir),
  );
  if (onsideRunners.length > 0 && tac.passingDirectness > 0.35) {
    let best: SimPlayer | null = null;
    let bestScore = -Infinity;
    for (const r of onsideRunners) {
      const open = nearestOpponent(r, ctx, 8)
        ? 8 - dist2d(r.x, r.y, nearestOpponent(r, ctx)!.x, nearestOpponent(r, ctx)!.y)
        : 8;
      const s = open + (r.x - p.x) * dir * 0.05 + ctx.rng.gaussian() * params.noise;
      if (s > bestScore) {
        bestScore = s;
        best = r;
      }
    }
    if (best && bestScore > 4 && ctx.rng.chance(0.45 + tac.passingDirectness * 0.3)) {
      return { type: "through", targetId: best.id };
    }
  }

  // Bek/kiper di area sendiri di bawah tekanan: sapu jauh, jangan oper
  // pendek yang berisiko. Ini mencegah serangan lawan beruntun dari
  // turnover di kotak sendiri.
  const ownThird =
    dir > 0 ? p.x < FIELD_LENGTH * 0.33 : p.x > FIELD_LENGTH * 0.66;
  if (
    (p.position === "DF" || p.position === "GK") &&
    ownThird &&
    pressure < 3
  ) {
    return { type: "clear" };
  }

  // --- Operan biasa ke rekan terbaik ---
  const target = bestPassTarget(p, ctx, params);
  const spaceAhead =
    opp === null || dist2d(p.x, p.y, opp.x, opp.y) > 5;
  const dribbleSkill =
    attr01(p.attrs.dribbling, 50) * 0.6 + attr01(p.attrs.pace, 50) * 0.4;

  if (target) {
    const passScore = scorePassTarget(p, target, ctx);
    // Dribble bila ada ruang dan pemain memang jago dribble, dan tidak
    // sedang di area sendiri yang berbahaya.
    const ownThird =
      dir > 0 ? p.x < FIELD_LENGTH * 0.33 : p.x > FIELD_LENGTH * 0.66;
    if (
      spaceAhead &&
      dribbleSkill > 0.62 &&
      !ownThird &&
      ctx.rng.chance(0.45) &&
      distGoal > 25
    ) {
      const tx = clamp(p.x + dir * (10 + ctx.rng.range(0, 8)), 2, FIELD_LENGTH - 2);
      const ty = clamp(p.y + ctx.rng.range(-8, 8), 3, FIELD_WIDTH - 3);
      return { type: "dribble", tx, ty, sprint: ctx.rng.chance(0.6) };
    }
    if (passScore > -0.2 || pressure < 2) {
      return { type: "pass", targetId: target.id };
    }
  }

  // Tidak ada operan bagus: sapu jauh (terutama bek di area sendiri).
  if (p.position === "DF" || p.position === "GK") return { type: "clear" };
  if (spaceAhead) {
    return {
      type: "dribble",
      tx: clamp(p.x + dir * 8, 2, FIELD_LENGTH - 2),
      ty: clamp(p.y + ctx.rng.range(-6, 6), 3, FIELD_WIDTH - 3),
      sprint: false,
    };
  }
  return { type: "hold" };
}

/**
 * Target pergerakan pemain TANPA bola: kembali ke posisi formasi
 * (digeser mengikuti bola + taktik), pressing, marking, atau lari
 * menyambut operan.
 */
export function offBallTarget(
  p: SimPlayer,
  ctx: AiContext,
): { x: number; y: number; sprint: boolean } {
  const params = paramsFor(p, ctx);
  const tac = ctx.tactics[p.team];
  const dir = ctx.attackDir[p.team];
  const ball = ctx.ball;
  const hasBall = ball.ownerId !== null;
  const ourBall =
    hasBall &&
    ctx.players.find((q) => q.id === ball.ownerId)?.team === p.team;

  // Posisi dasar formasi, digeser mengikuti bola (shape tim).
  let hx = p.homeX;
  let hy = p.homeY;
  const shiftX = clamp((ball.x - FIELD_LENGTH / 2) * 0.28, -14, 14);
  const shiftY = clamp((ball.y - FIELD_WIDTH / 2) * 0.18, -8, 8);
  hx += shiftX;
  hy += shiftY;

  // Mentalitas: menyerang -> dorong ke depan saat menguasai bola.
  if (ourBall) {
    const push =
      tac.mentality === "very-attacking"
        ? 10
        : tac.mentality === "attacking"
          ? 6
          : tac.mentality === "defensive"
            ? -4
            : 2;
    hx += dir * push * (p.position === "DF" ? 0.4 : 1);
  } else if (hasBall) {
    // Tanpa bola: rapatkan bentuk (compact).
    hx -= dir * 4 * (p.position === "FW" ? 0.3 : 1);
  }

  // Penyerang menahan lari agar tetap onside: jangan lewati garis
  // offside (pemain bertahan kedua dari belakang) saat tim menguasai bola.
  if (ourBall && (p.position === "FW" || p.position === "MF")) {
    const line = offsideLine(
      ctx.players,
      (1 - p.team) as 0 | 1,
      dir,
    );
    if (line !== null) {
      const inOppHalf =
        dir > 0 ? hx > FIELD_LENGTH / 2 : hx < FIELD_LENGTH / 2;
      if (inOppHalf) {
        hx = dir > 0 ? Math.min(hx, line - 10) : Math.max(hx, line + 10);
      }
    }
  }

  // Lebar taktik: sebar posisi y dari tengah.
  const widthScale = 0.75 + tac.width * 0.5;
  hy = GOAL_Y_CENTER + (hy - GOAL_Y_CENTER) * widthScale;

  // Garis bertahan: bek tidak maju melewati garis.
  const lineCap =
    dir > 0
      ? FIELD_LENGTH * (0.3 + tac.defensiveLine * 0.35)
      : FIELD_LENGTH * (0.7 - tac.defensiveLine * 0.35);
  if (p.position === "DF" && !ourBall) {
    hx = dir > 0 ? Math.min(hx, lineCap) : Math.max(hx, lineCap);
  }

  // --- Pressing: 1-2 pemain terdekat mengejar pembawa bola ---
  if (hasBall && !ourBall) {
    const carrier = ctx.players.find((q) => q.id === ball.ownerId);
    if (carrier) {
      const pressCount = tac.pressing > 0.75 ? 2 : 1;
      const myDist = dist2d(p.x, p.y, carrier.x, carrier.y);
      const closer = ctx.players.filter(
        (q) =>
          q.team === p.team &&
          q.onField &&
          q.position !== "GK" &&
          dist2d(q.x, q.y, carrier.x, carrier.y) < myDist,
      ).length;
      const pressRadius = 26 + tac.pressing * 14 + params.pressBonus;
      // Bek menahan garis: hanya press bila carrier sudah dekat;
      // bila tidak, bek tetap di posisi dan tidak terseret keluar.
      const holdLine = p.position === "DF" && myDist > 12;
      if (
        closer < pressCount &&
        myDist < pressRadius &&
        p.position !== "GK" &&
        !holdLine
      ) {
        return {
          x: clamp(carrier.x + ctx.rng.gaussian() * params.error * 0.3, 1, FIELD_LENGTH - 1),
          y: clamp(carrier.y + ctx.rng.gaussian() * params.error * 0.3, 1, FIELD_WIDTH - 1),
          sprint: tac.pressing > 0.6 || tac.counterPress,
        };
      }
      // Marking: bek menempel penyerang lawan terdekat.
      if (p.position === "DF" || p.position === "MF") {
        const mark = nearestOpponent(p, ctx, 18);
        if (mark && mark.position === "FW" && tac.pressing > 0.3) {
          return {
            x: clamp(mark.x - dir * 1.2, 1, FIELD_LENGTH - 1),
            y: clamp(mark.y, 1, FIELD_WIDTH - 1),
            sprint: false,
          };
        }
      }
    }
  }

  // --- Lari menyambut operan (penyerang saat rekan menguasai bola) ---
  if (ourBall && p.position === "FW") {
    const carrier = ctx.players.find((q) => q.id === ball.ownerId);
    if (carrier && dist2d(p.x, p.y, carrier.x, carrier.y) < 30) {
      const ahead = dir > 0 ? p.x > carrier.x + 4 : p.x < carrier.x - 4;
      if (ahead && ctx.rng.chance(0.5)) {
        return {
          x: clamp(p.x + dir * 6, 2, FIELD_LENGTH - 2),
          y: clamp(p.y + ctx.rng.range(-5, 5), 2, FIELD_WIDTH - 2),
          sprint: true,
        };
      }
    }
  }

  // Error posisi dari difficulty (makin sulit makin presisi).
  return {
    x: clamp(hx + ctx.rng.gaussian() * params.error * 0.4, 1, FIELD_LENGTH - 1),
    y: clamp(hy + ctx.rng.gaussian() * params.error * 0.4, 1, FIELD_WIDTH - 1),
    sprint: false,
  };
}

/** Target posisi kiper: di antara bola dan tengah gawang, maju saat bola dekat. */
export function gkTarget(
  p: SimPlayer,
  ctx: AiContext,
): { x: number; y: number } {
  const ownGoalX = ctx.attackDir[p.team] > 0 ? 0 : FIELD_LENGTH;
  const ball = ctx.ball;
  const distBallGoal = Math.abs(ball.x - ownGoalX);
  // Maju dari garis bila bola dekat (sweeper-keeper ringan) — tapi tetap
  // dekat garis (maks ~1,4 m); kiper yang berdiri 3 m di depan gawang
  // justru berdiri di jalur tembakan dan "menyelamatkan" tanpa diving.
  const advance = clamp((30 - distBallGoal) / 30, 0, 1) * 5;
  const t = clamp(advance / Math.max(distBallGoal, 1), 0, 0.25);
  const gx =
    ownGoalX +
    (ball.x - ownGoalX) * t * 0.25 +
    (ctx.attackDir[p.team] > 0 ? 0.8 : -0.8);
  // Posisi y: proyeksi garis bola -> tengah gawang. Koefisien kecil (0,2)
  // agar kiper tidak terlalu jauh dari tengah saat bola di sayap — kiper
  // yang sudah berdiri 2 m dari tengah justru berada di jalur tembakan
  // dan "menyelamatkan" tanpa diving.
  const y = clamp(
    GOAL_Y_CENTER + (ball.y - GOAL_Y_CENTER) * 0.2,
    GOAL_Y_CENTER - 6,
    GOAL_Y_CENTER + 6,
  );
  return { x: gx, y };
}

/** Kiper ikut menyerang (taktik gkJoinAttack): maju saat tim menguasai bola di sepertiga akhir. */
export function gkJoinAttackTarget(
  p: SimPlayer,
  ctx: AiContext,
): { x: number; y: number } | null {
  const tac = ctx.tactics[p.team];
  if (!tac.gkJoinAttack) return null;
  const ball = ctx.ball;
  const owner = ctx.players.find((q) => q.id === ball.ownerId);
  if (!owner || owner.team !== p.team) return null;
  const dir = ctx.attackDir[p.team];
  const inFinalThird =
    dir > 0 ? ball.x > FIELD_LENGTH * 0.66 : ball.x < FIELD_LENGTH * 0.34;
  if (!inFinalThird) return null;
  const ownGoalX = dir > 0 ? 0 : FIELD_LENGTH;
  return {
    x: ownGoalX + dir * 22,
    y: clamp(ball.y, 12, FIELD_WIDTH - 12),
  };
}
