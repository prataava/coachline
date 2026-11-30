// COACHLINE — Matchday 3D: cache geometri/material figur manusia.
//
// Masalah yang diperbaiki: setiap figur pemain (22 per laga) + official
// (wasit, asisten, pelatih, cadangan) sebelumnya membuat ~13 geometri +
// ~6 material BARU — ±300 geometri dan ±130 material per scene, semuanya
// identik kecuali warna jersey. Itu memperlambat pembangunan scene,
// membengkakkan memori GPU (satu program/buffer per material unik) dan
// membuat GC bekerja keras saat rebuild kualitas.
//
// Cache modul ini (key = dimensi + segmen / warna + roughness) membuat
// semua figur berbagi geometri & material yang sama. Draw call TIDAK
// berkurang karena ini (tiap mesh tetap 1 draw call) — yang berkurang:
// waktu build scene, memori, dan churn saat rebuild. Pengurangan draw
// call nyata datang dari pembatasan shadow caster (lihat shadowCasters
// di settings) + frustum culling tribun (Crowd).
import type * as THREE from "three";
import type { ThreeModule } from "./coords";

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

function cylKey(rTop: number, rBottom: number, h: number, seg: number): string {
  return `cyl:${rTop}:${rBottom}:${h}:${seg}`;
}

export function cylinderGeo(
  THREE: ThreeModule,
  rTop: number,
  rBottom: number,
  h: number,
  seg: number,
): THREE.BufferGeometry {
  const k = cylKey(rTop, rBottom, h, seg);
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.CylinderGeometry(rTop, rBottom, h, seg);
    geoCache.set(k, g);
  }
  return g;
}

export function sphereGeo(
  THREE: ThreeModule,
  r: number,
  wSeg: number,
  hSeg: number,
  phiLength = Math.PI * 2,
  thetaLength = Math.PI,
): THREE.BufferGeometry {
  const k = `sph:${r}:${wSeg}:${hSeg}:${phiLength}:${thetaLength}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.SphereGeometry(r, wSeg, hSeg, 0, phiLength, 0, thetaLength);
    geoCache.set(k, g);
  }
  return g;
}

export function boxGeo(
  THREE: ThreeModule,
  w: number,
  h: number,
  d: number,
): THREE.BufferGeometry {
  const k = `box:${w}:${h}:${d}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(k, g);
  }
  return g;
}

/** Material MeshStandard bersama per (warna, roughness). Warna boleh
 *  string CSS atau angka hex. */
export function standardMat(
  THREE: ThreeModule,
  color: string | number,
  roughness: number,
): THREE.MeshStandardMaterial {
  const k = `mat:${String(color)}:${roughness}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness });
    matCache.set(k, m);
  }
  return m;
}

/** Jumlah entri cache — dipakai probe/test untuk membuktikan sharing. */
export function figureCacheSizes(): { geometries: number; materials: number } {
  return { geometries: geoCache.size, materials: matCache.size };
}
