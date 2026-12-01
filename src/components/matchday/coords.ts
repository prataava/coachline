// COACHLINE — Matchday 3D: helper koordinat + tekstur prosedural.
// Lapangan kontrak 105 x 68 m (x [0,105], y [0,68]) -> dunia Three.js:
// X = x - 52.5, Z = y - 34, Y = ketinggian (z bola). Semua builder menerima
// modul `three` sebagai argumen agar StadiumScene bisa dynamic-import
// Three.js (aman SSR, pola yang sama dengan CoachAvatar).

import type * as THREE from "three";

export type ThreeModule = typeof THREE;

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;

/** Jarak tribun dari garis lapangan (m). */
export const STAND_GAP = 6;
/** Tinggi tribun di baris depan (m) — baris pertama tribun. */
export const STAND_FRONT_Y = 1.6;
/** Jumlah anak tangga (baris kursi) per tribun. */
export const STAND_ROWS = 10;

/**
 * Kedalaman tribun (m) dari tinggi tribun — SATU-SATUNYA rumus kedalaman.
 * Dipakai Stands (membangun anak tangga) dan Crowd (menempatkan penonton)
 * agar keduanya selalu sepakat tentang di mana permukaan tribun berada.
 */
export function standDepth(standHeight: number, longSide: boolean): number {
  return longSide ? 14 + standHeight * 0.55 : 12 + standHeight * 0.5;
}

/**
 * Ketinggian permukaan anak tangga tribun pada rowFrac 0 (depan) – 1
 * (belakang). Profil tangga diskret: penonton pada rowFrac r duduk di anak
 * tangga floor(r * STAND_ROWS) — persis permukaan yang dibangun Stands.
 */
export function standSurfaceY(standHeight: number, rowFrac: number): number {
  const r = Math.min(1, Math.max(0, rowFrac));
  const step = Math.min(STAND_ROWS - 1, Math.floor(r * STAND_ROWS));
  return (
    STAND_FRONT_Y + ((step + 1) / STAND_ROWS) * (standHeight - STAND_FRONT_Y)
  );
}

export function worldX(x: number): number {
  return x - PITCH_LENGTH / 2;
}

export function worldZ(y: number): number {
  return y - PITCH_WIDTH / 2;
}

// ---------------------------------------------------------------------------
// Kamera siaran — geometri tribun (Wave B Fix-2).
//
// AKAR MASALAH (V2-E2E-SCREENSHOTS.md §6 14f vs 14k): kamera broadcast lama
// (0, 34, 72) duduk TEPAT DI BELAKANG + DI ATAS tribun dekat (selatan).
// Atap tribun dekat adalah kotak datar besar (z 40–70, y ≈ h+1,8 s.d.
// h+5,25) yang dari kamera itu memenuhi ~60% bawah frame DAN menutupi
// garis pandang ke 60–85% lapangan dekat — sehingga yang terlihat hanya
// sepotong tipis ujung jauh lapangan + atap datar (warna aksen stadion:
// biru muda #38bdf8 untuk "Emirates Stadium", putih untuk demo
// "Stadion Utama"). Geometri ini dibuktikan angka di
// VIDEO-REBUILD/verify-fix2-geometry.ts. Kamera (0, 34, 72) TIDAK BISA
// diperbaiki dengan menaikkan/memundurkannya: garis pandang ke garis
// sentuh dekat harus melewati tepi atap yang hanya 6 m dari garis itu —
// kamera harus naik ke y ≈ 135 m. Solusi yang benar (seperti kamera TV
// sungguhan + referensi V07 20:03 "kamera miring dari tribun"): kamera
// GANTRY di DALAM mangkuk stadion, di atas penonton tribun dekat tapi
// DI BAWAH atap — atap dan tribun dekat keluar dari frame, seluruh
// lapangan + tribun jauh terlihat. Rumus di bawah adalah SATU-SATUNYA
// sumber posisi kamera siaran (dipakai StadiumScene + diverifikasi
// skrip geometri), diparametrikan dari tinggi tribun + ada/tidaknya
// atap agar berlaku untuk SEMUA preset maupun stadion fallback hash
// (standHeight 8–20 m).
// ---------------------------------------------------------------------------

/** Kemiringan atap tribun (rad) — harus sama dengan Stands.tsx. */
export const ROOF_TILT = 0.12;
/** Tebal kotak atap (m) — harus sama dengan Stands.tsx. */
export const ROOF_THICKNESS = 0.5;

/**
 * Geometri atap tribun PANJANG (utara/selatan) untuk tinggi tribun h.
 * farZ = tepi atap sisi lapangan; nearZ = tepi belakang; yFar/yNear =
 * ketinggian tengah atap di kedua tepi (sebelum ±tebal/2).
 */
export function longStandRoof(standHeight: number): {
  depth: number;
  groupZ: number;
  centerZ: number;
  farZ: number;
  nearZ: number;
  yFar: number;
  yNear: number;
  /** Ketinggian MAKSIMUM atap (tepi belakang + setengah tebal). */
  topMax: number;
} {
  const depth = standDepth(standHeight, true);
  const groupZ = PITCH_WIDTH / 2 + STAND_GAP + depth / 2;
  const centerZ = groupZ + depth * 0.1;
  const halfDepth = (depth + 4) / 2;
  const tiltDrop = Math.sin(ROOF_TILT) * halfDepth;
  const yFar = standHeight + 3.4 - tiltDrop;
  const yNear = standHeight + 3.4 + tiltDrop;
  return {
    depth,
    groupZ,
    centerZ,
    farZ: centerZ - halfDepth,
    nearZ: centerZ + halfDepth,
    yFar,
    yNear,
    topMax: yNear + ROOF_THICKNESS / 2,
  };
}

/** Sisi BAWAH atap pada posisi z (m) — hanya valid di dalam [farZ, nearZ]. */
export function roofUndersideY(standHeight: number, z: number): number {
  const r = longStandRoof(standHeight);
  const t = Math.min(1, Math.max(0, (z - r.farZ) / (r.nearZ - r.farZ)));
  return r.yFar + (r.yNear - r.yFar) * t - ROOF_THICKNESS / 2;
}

/**
 * Posisi kamera BROADCAST (gantry tribun dekat): di dalam tribun selatan,
 * di atas kepala penonton (termasuk loncatan selebrasi) dengan margin,
 * dan di bawah sisi bawah atap dengan margin — berlaku untuk semua
 * tinggi tribun 8–20 m, beratap maupun tidak.
 *
 * Parameter dipilih dari verifikasi angka (verify-fix2-geometry.ts):
 * baris 0,45 + 4 m di atas anak tangga menempatkan garis sentuh dekat
 * di ~90–99% tinggi frame dan garis sentuh jauh di ~38–42%, garis
 * pandang ke sentuh dekat melewati ≥0,4 m di atas kepala penonton
 * baris depan yang meloncat, dan tepi atap keluar dari frame (kecuali
 * secarik garis atap di <15% atas frame pada stadion terpendek —
 * terbaca sebagai garis atap, bukan cacat).
 */
export function broadcastCamera(standHeight: number, roof: boolean): {
  x: number;
  y: number;
  z: number;
} {
  const depth = standDepth(standHeight, true);
  const rowFrac = 0.45;
  const z = PITCH_WIDTH / 2 + STAND_GAP + depth * rowFrac;
  const stepY = standSurfaceY(standHeight, rowFrac);
  let y = stepY + 4;
  if (roof) {
    // Jangan pernah menembus atap: 2 m di bawah sisi bawahnya.
    y = Math.min(y, roofUndersideY(standHeight, z) - 2);
  }
  // Jangan pernah duduk di dalam kerumunan: minimal 3 m di atas anak tangga.
  y = Math.max(y, stepY + 3);
  return { x: 0, y, z };
}

/** Tinggi kamera TELE: 16 m, tapi diturunkan di bawah atap bila perlu. */
export function teleCameraHeight(standHeight: number, roof: boolean): number {
  let y = 16;
  if (roof) y = Math.min(y, roofUndersideY(standHeight, 42) - 2);
  const stepY = standSurfaceY(standHeight, (42 - (PITCH_WIDTH / 2 + STAND_GAP)) / standDepth(standHeight, true));
  return Math.max(y, stepY + 2);
}

/**
 * Tinggi kamera DYNAMIC (orbit): di atas atap tertinggi + margin, agar
 * orbit tak pernah menembus atap saat melewati tribun.
 */
export function dynamicCameraHeight(standHeight: number): number {
  return Math.max(24, longStandRoof(standHeight).topMax + 1.5);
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

  // Rumput: strip bergantian (arah x lapangan) dengan kontras lebih
  // dalam + bintik acak yang lebih rapat, agar dari kamera siaran
  // terbaca sebagai rumput bertekstur, bukan bidang hijau datar.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#2b8f46" : "#237a3a";
    ctx.fillRect((i * canvas.width) / stripes, 0, canvas.width / stripes + 1, canvas.height);
  }
  // Bintik rumput acak (tekstur, bukan flat).
  for (let i = 0; i < 14000; i++) {
    const g = 110 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(15, ${g}, 45, 0.2)`;
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }
  // Pita cahaya halus memanjang (pola potong rumput).
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fillRect((i * canvas.width) / stripes, 0, canvas.width / stripes, canvas.height);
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
  // Titik tengah
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.arc((PITCH_LENGTH / 2) * sx, (PITCH_WIDTH / 2) * sy, 3, 0, Math.PI * 2);
  ctx.fill();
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
