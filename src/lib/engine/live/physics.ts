// COACHLINE — Live match engine: fisika bola + pergerakan pemain.
//
// Semua fungsi di sini murni terhadap state yang dilewatkan (kecuali
// mengembalikan nilai) dan deterministik: tidak ada Math.random().

import { attr01, clamp, dist2d } from "./rng";
import type { BallState, SimPlayer, Weather } from "./types";

export const FIELD_LENGTH = 105;
export const FIELD_WIDTH = 68;
export const GOAL_HALF_WIDTH = 3.66; // mulut gawang 7,32 m
export const GOAL_HEIGHT = 2.44;
export const GOAL_Y_CENTER = FIELD_WIDTH / 2;
export const PENALTY_SPOT_DIST = 11;
export const PLAYER_RADIUS = 0.45;

const GRAVITY = 9.81;

/** Pengaruh cuaca terhadap fisika (faktor pengali). */
export function weatherFactors(weather: Weather): {
  groundFriction: number;
  airDrag: number;
  passError: number;
  playerAccel: number;
  windX: number;
  windY: number;
} {
  switch (weather) {
    case "rain":
      return {
        groundFriction: 0.85,
        airDrag: 1.0,
        passError: 1.15,
        playerAccel: 0.96,
        windX: 0,
        windY: 0,
      };
    case "snow":
      return {
        groundFriction: 0.7,
        airDrag: 1.05,
        passError: 1.25,
        playerAccel: 0.9,
        windX: 0,
        windY: 0,
      };
    case "wind":
      return {
        groundFriction: 1.0,
        airDrag: 1.0,
        passError: 1.1,
        playerAccel: 1.0,
        windX: 1.6,
        windY: 0.8,
      };
    default:
      return {
        groundFriction: 1.0,
        airDrag: 1.0,
        passError: 1.0,
        playerAccel: 1.0,
        windX: 0,
        windY: 0,
      };
  }
}

export interface BallPhysicsOptions {
  weather: Weather;
  /** Kecepatan angin sudah termasuk arah acak deterministik (dari seed). */
  windSeedX?: number;
  windSeedY?: number;
}

/**
 * Satu substep fisika bola (dt detik). Gravitasi, gesekan tanah, drag
 * udara, efek Magnus dari spin, pantulan tanah, dan angin.
 */
export function stepBall(
  ball: BallState,
  dt: number,
  opts: BallPhysicsOptions,
): void {
  const w = weatherFactors(opts.weather);
  const windX = (opts.windSeedX ?? 0) * w.windX;
  const windY = (opts.windSeedY ?? 0) * w.windY;

  // Gravitasi (hanya saat di udara).
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
  }

  // Drag udara.
  const airDrag = 0.12 * w.airDrag;
  ball.vx -= ball.vx * airDrag * dt;
  ball.vy -= ball.vy * airDrag * dt;
  ball.vz -= ball.vz * airDrag * dt * 0.5;

  // Efek Magnus: spin (sumbu vertikal) membelokkan bola secara lateral.
  if (ball.z > 0.05 && ball.spin !== 0) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 1) {
      const magnus = clamp(ball.spin * 0.12, -1.2, 1.2);
      const nx = -ball.vy / speed;
      const ny = ball.vx / speed;
      ball.vx += nx * magnus * dt;
      ball.vy += ny * magnus * dt;
    }
  }

  // Angin (hanya saat bola di udara).
  if (ball.z > 0.05) {
    ball.vx += windX * dt * 0.15;
    ball.vy += windY * dt * 0.15;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Gesekan tanah saat menggelinding (rumput: ~1,1 m/s^2).
  if (ball.z <= 0) {
    ball.z = 0;
    const groundFriction = 1.1 * w.groundFriction; // perlambatan (m/s^2)
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const dec = groundFriction * dt;
      const ns = Math.max(0, speed - dec);
      ball.vx = (ball.vx / speed) * ns;
      ball.vy = (ball.vy / speed) * ns;
    }
    if (ball.vz < 0) {
      // Pantulan tanah.
      ball.vz = -ball.vz * 0.55;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
      ball.spin *= 0.8;
      if (Math.abs(ball.vz) < 0.6) ball.vz = 0;
    }
    ball.vz = Math.max(0, ball.vz);
  }
}

/** Kecepatan lari maksimum pemain (m/s) dari atribut + stamina. */
export function maxSpeedFor(p: SimPlayer, sprinting: boolean): number {
  const sprint01 = attr01(p.attrs.sprintSpeed, 50);
  const pace01 = attr01(p.attrs.pace, 50);
  // Jogging ~5,5–7,5 m/s; sprint ~7,5–9,8 m/s.
  const base = sprinting
    ? 7.5 + sprint01 * 2.3
    : 5.5 + pace01 * 2.0;
  // Stamina: di bawah 30, kecepatan turun sampai -35%.
  const staminaFactor = 0.65 + 0.35 * clamp(p.stamina / 100, 0, 1);
  // Kiper lebih lambat di lapangan terbuka.
  const gkFactor = p.position === "GK" ? 0.88 : 1;
  return base * staminaFactor * gkFactor;
}

/** Akselerasi pemain (m/s^2) dari atribut acceleration + cuaca. */
export function accelFor(p: SimPlayer, weather: Weather): number {
  const acc01 = attr01(p.attrs.acceleration, 50);
  return (3.2 + acc01 * 2.6) * weatherFactors(weather).playerAccel;
}

/**
 * Gerakkan pemain menuju target (targetX/targetY) selama dt.
 * Memperbarui vx/vy/x/y/speed/facing dan stamina (drain saat sprint,
 * recovery saat jalan/jogging ringan).
 */
export function stepPlayerMovement(
  p: SimPlayer,
  dt: number,
  weather: Weather,
): void {
  const dx = p.targetX - p.x;
  const dy = p.targetY - p.y;
  const dist = Math.hypot(dx, dy);
  const wantMove = dist > 0.15;

  // Menggiring bola sedikit lebih lambat daripada lari tanpa bola.
  const top = maxSpeedFor(p, p.targetSprint) * (p.hasBall ? 0.92 : 1);
  p.topSpeed = top;
  const accel = accelFor(p, weather);

  let dvx = 0;
  let dvy = 0;
  if (wantMove) {
    dvx = (dx / dist) * top;
    dvy = (dy / dist) * top;
  }
  // Akselerasi menuju kecepatan yang diinginkan (dibatasi accel*dt).
  const ax = dvx - p.vx;
  const ay = dvy - p.vy;
  const aMag = Math.hypot(ax, ay);
  const maxDelta = accel * dt;
  if (aMag > maxDelta && aMag > 0) {
    p.vx += (ax / aMag) * maxDelta;
    p.vy += (ay / aMag) * maxDelta;
  } else {
    p.vx = dvx;
    p.vy = dvy;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.speed = Math.hypot(p.vx, p.vy);

  // Hadap arah gerak (atau arah bola bila diam).
  if (p.speed > 0.3) {
    p.facingX = p.vx / p.speed;
    p.facingY = p.vy / p.speed;
  }

  // Stamina: sprint menguras, jalan memulihkan.
  const staminaAttr = attr01(p.attrs.stamina, 50);
  if (p.targetSprint && p.speed > 6.5) {
    p.stamina = clamp(p.stamina - (3.0 - staminaAttr * 1.0) * dt, 0, 100);
  } else if (p.speed < 2.5) {
    p.stamina = clamp(p.stamina + 0.9 * dt, 0, 100);
  } else {
    p.stamina = clamp(p.stamina - 0.45 * dt, 0, 100);
  }

  // Tetap di dalam lapangan (dengan margin kecil di luar garis).
  p.x = clamp(p.x, -1.5, FIELD_LENGTH + 1.5);
  p.y = clamp(p.y, -1.5, FIELD_WIDTH + 1.5);
}

/**
 * Tabrakan antar pemain: dorong dua pemain yang tumpang tindih hingga
 * terpisah. Mengembalikan true bila ada tabrakan (dipakai perebutan bola).
 */
export function resolvePlayerCollisions(players: SimPlayer[]): void {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (!a.onField) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (!b.onField) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = PLAYER_RADIUS * 2;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        // Pemain yang lebih kuat (strength) terdorong lebih sedikit.
        const aStr = attr01(a.attrs.strength, 50) + 0.5;
        const bStr = attr01(b.attrs.strength, 50) + 0.5;
        const total = aStr + bStr;
        a.x -= nx * push * (2 * (bStr / total));
        a.y -= ny * push * (2 * (bStr / total));
        b.x += nx * push * (2 * (aStr / total));
        b.y += ny * push * (2 * (aStr / total));
      }
    }
  }
}

/**
 * Perebutan bola lepas di antara dua pemain yang sama-sama dekat:
 * pemenang = strength + balance + (sedikit) kecepatan mencapai bola.
 * Mengembalikan ID pemenang atau null bila tidak ada perebutan.
 */
export function contestLooseBall(
  ball: BallState,
  candidates: SimPlayer[],
  rngNext: () => number,
): SimPlayer | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  let best: SimPlayer | null = null;
  let bestScore = -Infinity;
  for (const c of candidates) {
    const d = dist2d(c.x, c.y, ball.x, ball.y);
    const score =
      attr01(c.attrs.strength, 50) * 0.5 +
      attr01(c.attrs.balance, 50) * 0.3 +
      clamp(1 - d / 2, 0, 1) * 0.2 +
      rngNext() * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/** Apakah bola berada dalam jangkauan kontrol pemain (di tanah). */
export function ballWithinReach(p: SimPlayer, ball: BallState): boolean {
  if (ball.z > 2.6) return false;
  return dist2d(p.x, p.y, ball.x, ball.y) < 1.1;
}
