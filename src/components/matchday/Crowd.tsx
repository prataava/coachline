// COACHLINE — Matchday 3D: Crowd (penonton instanced mesh + LOD).
// Satu InstancedMesh PER TRIBUN (4 draw call): tiap tribun punya
// bounding sphere sendiri (computeBoundingSphere dari matriks instance)
// sehingga frustum culling Three.js bisa membuang tribun di luar
// pandangan kamera — di kamera broadcast biasanya 1–2 tribun terbuang,
// memangkas segitiga yang diraster meski jumlah penonton sama. Sebelumnya
// satu mesh untuk semua penonton dengan frustumCulled=false: seluruh
// penonton selalu digambar dari sudut mana pun.
// Jumlah instance = resolveGraphics().crowdCount — inilah yang membuat
// pengaturan kualitas benar-benar mengubah beban render.
// Warna penonton bervariasi (mayoritas warna kursi stadion + aksen tim).
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";

export interface CrowdResult {
  group: THREE.Group;
  /** Mesh tribun pertama (kompatibilitas — pemakai baru pakai `meshes`). */
  mesh: THREE.InstancedMesh;
  /** Satu InstancedMesh per tribun (0–3). */
  meshes: THREE.InstancedMesh[];
  count: number;
  /** 0 = tenang, 1 = selebrasi penuh (loncat + lambaian). */
  setExcitement: (level: number) => void;
  update: (dt: number, time: number) => void;
}

const CROWD_PALETTE = [
  0xf8fafc, 0x1e293b, 0xb91c1c, 0x1d4ed8, 0x166534, 0xe8b93e, 0x7c3aed, 0xea580c,
];

export function buildCrowd(
  THREE: ThreeModule,
  opts: { count: number; seatColor: string; homeColor: string; awayColor: string; standHeight: number },
): CrowdResult {
  const group = new THREE.Group();
  group.name = "Crowd";
  const count = Math.max(0, Math.floor(opts.count));

  // Figur penonton: kapsul sederhana (badan + kepala menyatu) — murah.
  const geo = new THREE.CapsuleGeometry(0.28, 0.55, 2, 6);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const seat = new THREE.Color(opts.seatColor);
  const home = new THREE.Color(opts.homeColor);
  const away = new THREE.Color(opts.awayColor);

  const gap = 6;
  const h = opts.standHeight;
  // Sebar penonton di 4 tribun: posisi mengikuti kemiringan tribun.
  // Per tribun disimpan terpisah agar frustum culling bekerja per tribun.
  const perStand: Array<{
    placements: Array<{ x: number; y: number; z: number }>;
    phases: Float32Array;
    scales: Float32Array;
    mesh: THREE.InstancedMesh;
  }> = [];

  // Hitung jumlah per tribun dulu (sama rata, sisa ke tribun awal).
  const base = Math.floor(count / 4);
  const rem = count - base * 4;
  for (let side = 0; side < 4; side++) {
    const n = base + (side < rem ? 1 : 0);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(n, 1));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.count = n;
    // frustumCulled tetap true (default) — bounding sphere dihitung
    // dari matriks instance di bawah, jadi tribun di luar kamera terbuang.
    const placements: Array<{ x: number; y: number; z: number }> = [];
    const phases = new Float32Array(n);
    const scales = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.random(); // sepanjang tribun
      const row = Math.random(); // baris (0 depan – 1 belakang)
      const y = 2.2 + row * (h * 0.72);
      const depthOff = 2 + row * (10 + h * 0.45);
      let x = 0;
      let z = 0;
      if (side === 0) {
        x = (t - 0.5) * (PITCH_LENGTH + 20);
        z = -(PITCH_WIDTH / 2 + gap + depthOff);
      } else if (side === 1) {
        x = (t - 0.5) * (PITCH_LENGTH + 20);
        z = PITCH_WIDTH / 2 + gap + depthOff;
      } else if (side === 2) {
        z = (t - 0.5) * (PITCH_WIDTH + 12);
        x = -(PITCH_LENGTH / 2 + gap + depthOff);
      } else {
        z = (t - 0.5) * (PITCH_WIDTH + 12);
        x = PITCH_LENGTH / 2 + gap + depthOff;
      }
      placements.push({ x, y, z });
      const scale = 0.9 + Math.random() * 0.25;
      scales[i] = scale;
      phases[i] = Math.random() * Math.PI * 2;
      dummy.position.set(x, y, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Warna: 55% warna kursi (suporter tuan rumah), 15% warna tim,
      // sisanya palet pakaian acak.
      const r = Math.random();
      if (r < 0.45) color.copy(seat);
      else if (r < 0.6) color.copy(home);
      else if (r < 0.7) color.copy(away);
      else color.setHex(CROWD_PALETTE[Math.floor(Math.random() * CROWD_PALETTE.length)]);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Bounding sphere dari matriks instance — syarat frustum culling.
    // Digembungkan 1 m agar loncatan selebrasi (±0,55 m) tak pernah
    // keluar dari sphere: tanpa ini sphere harus dihitung ulang tiap
    // frame selebrasi (12 ribu instance = buang-buang CPU).
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 1;
    group.add(mesh);
    perStand.push({ placements, phases, scales, mesh });
  }

  let excitement = 0;
  return {
    group,
    mesh: perStand[0].mesh,
    meshes: perStand.map((s) => s.mesh),
    count,
    setExcitement(level: number) {
      excitement = Math.min(1, Math.max(0, level));
    },
    update(dt: number, time: number) {
      // Penonton diam saat tenang (hemat CPU: tanpa update matrix).
      // Saat selebrasi, semua instance meloncat serentak.
      if (excitement <= 0.01) return;
      void dt;
      const amp = excitement * 0.55;
      // Fase acak precomputed (bukan Math.random per frame) + tanpa
      // alokasi: satu dummy dipakai ulang untuk semua tribun.
      for (const stand of perStand) {
        const { placements, phases, scales, mesh } = stand;
        for (let i = 0; i < placements.length; i++) {
          const p = placements[i];
          const jump = Math.abs(Math.sin(time * 6 + phases[i])) * amp;
          dummy.position.set(p.x, p.y + jump, p.z);
          dummy.rotation.y = 0;
          dummy.scale.setScalar(scales[i]);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
