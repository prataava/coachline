// COACHLINE — Matchday 3D: Stands (tribun + atap + tangga).
// Tribun prosedural: 4 sisi, warna kursi dari preset stadion, tinggi
// mengikuti kapasitas. Bukan aset berlisensi.
//
// PERBAIKAN Wave B2-D (audit #1): tribun lama adalah SATU kotak miring
// (BoxGeometry + rotation.x = -0.42) yang lerengnya TERBALIK — tinggi di
// sisi lapangan, rendah di belakang — sehingga dari kamera broadcast
// terbaca sebagai dinding segitiga biru polos, dan penonton (yang
// ditempatkan pada ketinggian 2–14 m) terkubur DI DALAM kotak padat itu.
// Sekarang tribun dibangun sebagai anak tangga nyata (10 baris per sisi,
// depan rendah → belakang setinggi standHeight), dan Crowd menempatkan
// penonton di permukaan yang SAMA lewat standSurfaceY (coords.ts) —
// satu rumus, dua pemakai, tidak bisa meleset lagi.
import type * as THREE from "three";
import {
  PITCH_LENGTH,
  PITCH_WIDTH,
  STAND_FRONT_Y,
  STAND_GAP,
  STAND_ROWS,
  standDepth,
  type ThreeModule,
} from "./coords";
import type { StadiumParams } from "@/lib/graphics/stadiums";

export function buildStands(THREE: ThreeModule, stadium: StadiumParams): THREE.Group {
  const group = new THREE.Group();
  group.name = "Stands";
  const h = stadium.standHeight;
  const seatMat = new THREE.MeshStandardMaterial({ color: stadium.seatColor, roughness: 0.95 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9 });
  const accentMat = new THREE.MeshStandardMaterial({ color: stadium.accentColor, roughness: 0.8 });

  const addStand = (
    width: number,
    depth: number,
    x: number,
    z: number,
    rotY: number,
  ) => {
    const stand = new THREE.Group();
    stand.position.set(x, 0, z);
    stand.rotation.y = rotY;
    const rowDepth = depth / STAND_ROWS;
    // Anak tangga: baris 0 (depan, dekat lapangan) paling rendah,
    // baris terakhir setinggi tribun. Tiap kotak naik dari tanah sampai
    // permukaan barisnya — profil tangga, bukan lereng miring.
    for (let i = 0; i < STAND_ROWS; i++) {
      const topY =
        STAND_FRONT_Y + ((i + 1) / STAND_ROWS) * (h - STAND_FRONT_Y);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(width, topY, rowDepth + 0.06),
        seatMat,
      );
      step.position.set(0, topY / 2, depth / 2 - (i + 0.5) * rowDepth);
      stand.add(step);
    }
    // Dinding depan (fascia) setinggi baris pertama.
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(width, STAND_FRONT_Y, 0.35),
      accentMat,
    );
    fascia.position.set(0, STAND_FRONT_Y / 2, depth / 2 - 0.1);
    stand.add(fascia);
    // Dinding belakang.
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, h + 3, 0.8), concreteMat);
    back.position.set(0, (h + 3) / 2, -depth / 2 - 0.4);
    stand.add(back);
    // Atap (bila preset punya atap).
    if (stadium.roof) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 0.5, depth + 4), accentMat);
      roof.position.set(0, h + 3.4, -depth * 0.1);
      roof.rotation.x = 0.12;
      stand.add(roof);
    }
    // Pagar pembatas depan.
    const fence = new THREE.Mesh(new THREE.BoxGeometry(width, 1.1, 0.15), accentMat);
    fence.position.set(0, STAND_FRONT_Y + 0.55, depth / 2 - 0.5);
    stand.add(fence);
    group.add(stand);
  };

  const gap = STAND_GAP; // jarak tribun dari garis lapangan
  const longDepth = standDepth(h, true);
  const shortDepth = standDepth(h, false);
  // Tribun panjang (sisi utara/selatan).
  addStand(PITCH_LENGTH + 24, longDepth, 0, -(PITCH_WIDTH / 2 + gap + longDepth / 2), 0);
  addStand(PITCH_LENGTH + 24, longDepth, 0, PITCH_WIDTH / 2 + gap + longDepth / 2, Math.PI);
  // Tribun pendek (belakang gawang, timur/barat).
  addStand(PITCH_WIDTH + 16, shortDepth, -(PITCH_LENGTH / 2 + gap + shortDepth / 2), 0, Math.PI / 2);
  addStand(PITCH_WIDTH + 16, shortDepth, PITCH_LENGTH / 2 + gap + shortDepth / 2, 0, -Math.PI / 2);

  return group;
}
