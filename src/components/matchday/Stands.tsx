// COACHLINE — Matchday 3D: Stands (tribun + atap + tangga).
// Tribun prosedural: 4 sisi, warna kursi dari preset stadion, tinggi
// mengikuti kapasitas. Bukan aset berlisensi.
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";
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
    // Badan tribun miring (seperti anak tangga raksasa).
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), seatMat);
    body.position.set(0, h / 2, 0);
    body.rotation.x = -0.42;
    body.position.y = h / 2 + 1.2;
    body.position.z = -depth * 0.18;
    stand.add(body);
    // Dinding belakang.
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, h + 3, 0.8), concreteMat);
    back.position.set(0, (h + 3) / 2, -depth / 2 - 1.2);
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
    fence.position.set(0, 1.6, depth / 2 - 0.4);
    stand.add(fence);
    group.add(stand);
  };

  const gap = 6; // jarak tribun dari garis lapangan
  const longDepth = 14 + h * 0.55;
  const shortDepth = 12 + h * 0.5;
  // Tribun panjang (sisi utara/selatan).
  addStand(PITCH_LENGTH + 24, longDepth, 0, -(PITCH_WIDTH / 2 + gap + longDepth / 2), 0);
  addStand(PITCH_LENGTH + 24, longDepth, 0, PITCH_WIDTH / 2 + gap + longDepth / 2, Math.PI);
  // Tribun pendek (belakang gawang, timur/barat).
  addStand(PITCH_WIDTH + 16, shortDepth, -(PITCH_LENGTH / 2 + gap + shortDepth / 2), 0, Math.PI / 2);
  addStand(PITCH_WIDTH + 16, shortDepth, PITCH_LENGTH / 2 + gap + shortDepth / 2, 0, -Math.PI / 2);

  return group;
}
