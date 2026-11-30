// COACHLINE — Matchday 3D: helper koordinat + tekstur prosedural.
// Lapangan kontrak 105 x 68 m (x [0,105], y [0,68]) -> dunia Three.js:
// X = x - 52.5, Z = y - 34, Y = ketinggian (z bola). Semua builder menerima
// modul `three` sebagai argumen agar StadiumScene bisa dynamic-import
// Three.js (aman SSR, pola yang sama dengan CoachAvatar).

import type * as THREE from "three";

export type ThreeModule = typeof THREE;

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;

export function worldX(x: number): number {
  return x - PITCH_LENGTH / 2;
}

export function worldZ(y: number): number {
  return y - PITCH_WIDTH / 2;
}

/** Tekstur rumput prosedural: garis potong (mowing stripes) + garis lapangan. */
export function makePitchTexture(
  THREE: ThreeModule,
  opts: { wet?: boolean } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 664;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia");

  // Rumput: strip vertikal bergantian (arah x lapangan).
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#2f9e4f" : "#2a8f47";
    ctx.fillRect((i * canvas.width) / stripes, 0, canvas.width / stripes + 1, canvas.height);
  }
  // Bintik rumput acak (tekstur, bukan flat).
  for (let i = 0; i < 9000; i++) {
    const g = 120 + Math.floor(Math.random() * 60);
    ctx.fillStyle = `rgba(20, ${g}, 50, 0.18)`;
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }
  if (opts.wet) {
    ctx.fillStyle = "rgba(10, 30, 60, 0.18)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Garis lapangan (putih). Skala: px per meter.
  const sx = canvas.width / PITCH_LENGTH;
  const sy = canvas.height / PITCH_WIDTH;
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1 * sx, y1 * sy);
    ctx.lineTo(x2 * sx, y2 * sy);
    ctx.stroke();
  };
  // Batas luar
  line(0, 0, PITCH_LENGTH, 0);
  line(0, PITCH_WIDTH, PITCH_LENGTH, PITCH_WIDTH);
  line(0, 0, 0, PITCH_WIDTH);
  line(PITCH_LENGTH, 0, PITCH_LENGTH, PITCH_WIDTH);
  // Garis tengah
  line(PITCH_LENGTH / 2, 0, PITCH_LENGTH / 2, PITCH_WIDTH);
  // Lingkaran tengah (r 9,15 m)
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc((PITCH_LENGTH / 2) * sx, (PITCH_WIDTH / 2) * sy, 9.15 * sx, 0, Math.PI * 2);
  ctx.stroke();
  // Kotak penalti (16,5 m) + kotak gawang (5,5 m) + titik penalti (11 m)
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH_LENGTH;
    const dir = side === 0 ? 1 : -1;
    const box = (depth: number, halfW: number) => {
      ctx.strokeRect(
        Math.min(x0, x0 + dir * depth) * sx,
        (PITCH_WIDTH / 2 - halfW) * sy,
        depth * sx,
        halfW * 2 * sy,
      );
    };
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 3;
    box(16.5, 20.16);
    box(5.5, 9.16);
    // Titik penalti
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.arc((x0 + dir * 11) * sx, (PITCH_WIDTH / 2) * sy, 3, 0, Math.PI * 2);
    ctx.fill();
    // Busur penalti
    ctx.beginPath();
    ctx.arc(
      (x0 + dir * 11) * sx,
      (PITCH_WIDTH / 2) * sy,
      9.15 * sx,
      side === 0 ? -0.93 : Math.PI - 0.93,
      side === 0 ? 0.93 : Math.PI + 0.93,
    );
    ctx.stroke();
  }
  // Titik sudut
  for (const [cx, cy] of [[0, 0], [PITCH_LENGTH, 0], [0, PITCH_WIDTH], [PITCH_LENGTH, PITCH_WIDTH]] as const) {
    ctx.beginPath();
    ctx.arc(cx * sx, cy * sy, 1 * sx, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Tekstur jaring gawang (grid putih transparan). */
export function makeNetTexture(THREE: ThreeModule): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia");
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 128; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}
