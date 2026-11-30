// COACHLINE — Live match engine: expected goals (xG) per tembakan.
//
// Model logistik sederhana yang dikalibrasi ke pola umum sepak bola:
// xG naik saat dekat gawang, sudut tembak lebar, tekanan rendah, dan
// tembakan dari situasi terbuka. Nilai dipakai statistik + keputusan AI
// (kapan menembak), bukan untuk menentukan gol — gol HANYA dari fisika.

import { clamp, dist2d } from "./rng";
import {
  FIELD_LENGTH,
  GOAL_HALF_WIDTH,
  GOAL_Y_CENTER,
} from "./physics";

export interface ShotContext {
  /** Jarak ke tengah gawang (m). */
  distance: number;
  /** Sudut pandang ke gawang (radian, 0 = segaris, ~1,5 = frontal). */
  angle: number;
  /** Jarak bek terdekat (m); Infinity bila tanpa tekanan. */
  pressure: number;
  /** 'open' | 'setpiece' | 'counter' | 'header' | 'long'. */
  kind: "open" | "setpiece" | "counter" | "header" | "long";
  /** Apakah penembak dalam posisi seimbang (tidak sprint penuh). */
  balanced: boolean;
}

export function shotContext(
  x: number,
  y: number,
  attackDir: number,
  pressure: number,
  kind: ShotContext["kind"],
  balanced: boolean,
): ShotContext {
  const gx = attackDir > 0 ? FIELD_LENGTH : 0;
  const distance = dist2d(x, y, gx, GOAL_Y_CENTER);
  // Sudut antara dua tiang gawang dari titik tembak — via dot product
  // agar benar untuk kedua arah serang (atan2 mentah melipat di ±π
  // saat gawang berada di arah -x dan sudut jadi ~5,9 rad).
  const v1x = gx - x;
  const v1y = GOAL_Y_CENTER - GOAL_HALF_WIDTH - y;
  const v2x = gx - x;
  const v2y = GOAL_Y_CENTER + GOAL_HALF_WIDTH - y;
  const dot = v1x * v2x + v1y * v2y;
  const n1 = Math.hypot(v1x, v1y);
  const n2 = Math.hypot(v2x, v2y);
  const angle =
    n1 > 0 && n2 > 0 ? Math.acos(clamp(dot / (n1 * n2), -1, 1)) : 0;
  return { distance, angle, pressure, kind, balanced };
}

/** xG 0..1 untuk satu tembakan. Dikalibrasi ke pola umum sepak bola nyata
 * (StatsBomb): ~0,38 dari jarak 8 m frontal, ~0,20 dari 12 m,
 * ~0,06 dari 20 m, ~0,016 dari 30 m. */
export function expectedGoals(ctx: ShotContext): number {
  // Logit dasar: jarak dominan, lalu sudut, tekanan, situasi.
  let logit = -0.9 - 0.12 * ctx.distance + 1.6 * ctx.angle;
  if (ctx.pressure < 1.5) logit -= 0.55;
  else if (ctx.pressure < 3) logit -= 0.25;
  switch (ctx.kind) {
    case "counter":
      logit += 0.25;
      break;
    case "setpiece":
      logit -= 0.15;
      break;
    case "header":
      logit -= 0.45;
      break;
    case "long":
      logit -= 0.35;
      break;
    default:
      break;
  }
  if (!ctx.balanced) logit -= 0.3;
  const xg = 1 / (1 + Math.exp(-logit));
  return clamp(xg, 0.01, 0.95);
}
