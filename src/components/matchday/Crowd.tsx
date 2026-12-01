// COACHLINE — Matchday 3D: Crowd (penonton instanced mesh + LOD).
// Satu InstancedMesh PER TRIBUN (4 draw call) untuk badan + satu lagi
// untuk kepala: tiap tribun punya bounding sphere sendiri
// (computeBoundingSphere dari matriks instance) sehingga frustum culling
// Three.js bisa membuang tribun di luar pandangan kamera.
// Jumlah instance = resolveGraphics().crowdCount — inilah yang membuat
// pengaturan kualitas benar-benar mengubah beban render.
//
// PERBAIKAN Wave B2-D (audit #1 + #3): penonton lama ditempatkan pada
// ketinggian 2,2–13,7 m TANPA mengacu pada permukaan tribun — di tribun
// lama (kotak miring terbalik) mereka terkubur di dalam badan tribun dan
// hanya puncak baris belakang yang mengintip ("titik warna di dinding
// gelap"). Sekarang tiap penonton duduk DI ATAS anak tangga lewat
// standSurfaceY (coords.ts) — rumus yang sama dengan Stands — menghadap
// lapangan, dengan kepala berkulit (bukan kapsul polos), variasi warna
// pakaian yang lebar, variasi ukuran, dan ~6% kursi kosong acak supaya
// kerumunan terbaca sebagai massa, bukan deret titik seragam.
import type * as THREE from "three";
import {
  PITCH_LENGTH,
  PITCH_WIDTH,
  STAND_GAP,
  standDepth,
  standSurfaceY,
  type ThreeModule,
} from "./coords";

export interface CrowdResult {
  group: THREE.Group;
  /** Mesh tribun pertama (kompatibilitas — pemakai baru pakai `meshes`). */
  mesh: THREE.InstancedMesh;
  /** Satu InstancedMesh per tribun (0–3) — badan penonton. */
  meshes: THREE.InstancedMesh[];
  /** Satu InstancedMesh per tribun — kepala penonton. */
  headMeshes: THREE.InstancedMesh[];
  count: number;
  /** 0 = tenang, 1 = selebrasi penuh (loncat + lambaian). */
  setExcitement: (level: number) => void;
  update: (dt: number, time: number) => void;
}

const CROWD_PALETTE = [
  0xf8fafc, 0x1e293b, 0xb91c1c, 0x1d4ed8, 0x166534, 0xe8b93e, 0x7c3aed, 0xea580c,
  0x0e7490, 0xbe123c, 0xa16207, 0x334155, 0x9f1239, 0x6d28d9, 0x365314, 0x7f1d1d,
  0x1e3a5f, 0x78350f, 0x831843, 0x134e4a, 0xf59e0b, 0x64748b,
];

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc98f5f, 0x8d5524, 0xffdbac, 0xa0663a];

export function buildCrowd(
  THREE: ThreeModule,
  opts: { count: number; seatColor: string; homeColor: string; awayColor: string; standHeight: number },
): CrowdResult {
  const group = new THREE.Group();
  group.name = "Crowd";
  const count = Math.max(0, Math.floor(opts.count));

  // Figur penonton: kapsul (badan) + bola kecil (kepala) — murah, tapi
  // terbaca sebagai orang dari kejauhan, bukan titik.
  const bodyGeo = new THREE.CapsuleGeometry(0.28, 0.55, 2, 6);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const headGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const seat = new THREE.Color(opts.seatColor);
  const home = new THREE.Color(opts.homeColor);
  const away = new THREE.Color(opts.awayColor);

  const gap = STAND_GAP;
  const h = opts.standHeight;
  // Sebar penonton di 4 tribun: posisi mengikuti anak tangga tribun.
  // Per tribun disimpan terpisah agar frustum culling bekerja per tribun.
  const perStand: Array<{
    placements: Array<{ x: number; y: number; z: number }>;
    phases: Float32Array;
    scales: Float32Array;
    mesh: THREE.InstancedMesh;
    headMesh: THREE.InstancedMesh;
  }> = [];

  // Hitung jumlah per tribun dulu (sama rata, sisa ke tribun awal).
  const base = Math.floor(count / 4);
  const rem = count - base * 4;
  for (let side = 0; side < 4; side++) {
    const n = base + (side < rem ? 1 : 0);
    const longSide = side < 2;
    const depth = standDepth(h, longSide);
    const mesh = new THREE.InstancedMesh(bodyGeo, bodyMat, Math.max(n, 1));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.count = n;
    const headMesh = new THREE.InstancedMesh(headGeo, headMat, Math.max(n, 1));
    headMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    headMesh.castShadow = false;
    headMesh.receiveShadow = false;
    headMesh.count = n;
    // frustumCulled tetap true (default) — bounding sphere dihitung
    // dari matriks instance di bawah, jadi tribun di luar kamera terbuang.
    const placements: Array<{ x: number; y: number; z: number }> = [];
    const phases = new Float32Array(n);
    const scales = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.random(); // sepanjang tribun
      const row = Math.random(); // baris (0 depan – 1 belakang)
      // Jarak dari tepi depan tribun (m) — selalu di dalam kedalaman tribun.
      const depthOff = 2 + row * (depth - 3.5);
      // DUDUK DI ATAS ANAK TANGGA: permukaan dari rumus yang sama dengan
      // Stands; pusat kapsul 0,55 m di atas permukaan (setengah tinggi kapsul).
      const surfaceY = standSurfaceY(h, depthOff / depth);
      const y = surfaceY + 0.55;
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
      // ~6% kursi kosong: skala 0 (tak terlihat) — kerumunan tak lagi
      // seragam penuh; sisanya bervariasi 0,85–1,15.
      const empty = Math.random() < 0.06;
      const scale = empty ? 0 : 0.85 + Math.random() * 0.3;
      scales[i] = scale;
      phases[i] = Math.random() * Math.PI * 2;
      dummy.position.set(x, y, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.setScalar(Math.max(scale, 0.001));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Kepala tepat di atas badan (pusat kapsul + 0,57 m).
      dummy.position.set(x, y + 0.57, z);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);
      // Warna badan: 35% warna kursi (suporter tuan rumah), 20% warna tim
      // kandang, 10% warna tim tamu, sisanya palet pakaian acak.
      const r = Math.random();
      if (r < 0.35) color.copy(seat);
      else if (r < 0.55) color.copy(home);
      else if (r < 0.65) color.copy(away);
      else color.setHex(CROWD_PALETTE[Math.floor(Math.random() * CROWD_PALETTE.length)]);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.14);
      mesh.setColorAt(i, color);
      // Warna kepala: variasi warna kulit.
      color.setHex(SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)]);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      headMesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    // Bounding sphere dari matriks instance — syarat frustum culling.
    // Digembungkan 1 m agar loncatan selebrasi (±0,55 m) tak pernah
    // keluar dari sphere: tanpa ini sphere harus dihitung ulang tiap
    // frame selebrasi (12 ribu instance = buang-buang CPU).
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 1;
    headMesh.computeBoundingSphere();
    if (headMesh.boundingSphere) headMesh.boundingSphere.radius += 1;
    group.add(mesh);
    group.add(headMesh);
    perStand.push({ placements, phases, scales, mesh, headMesh });
  }

  let excitement = 0;
  return {
    group,
    mesh: perStand[0].mesh,
    meshes: perStand.map((s) => s.mesh),
    headMeshes: perStand.map((s) => s.headMesh),
    count,
    setExcitement(level: number) {
      excitement = Math.min(1, Math.max(0, level));
    },
    update(dt: number, time: number) {
      // Penonton diam saat tenang (hemat CPU: tanpa update matrix).
      // Saat selebrasi, semua instance meloncat serentak — badan +
      // kepala bersama-sama.
      if (excitement <= 0.01) return;
      void dt;
      const amp = excitement * 0.55;
      // Fase acak precomputed (bukan Math.random per frame) + tanpa
      // alokasi: satu dummy dipakai ulang untuk semua tribun.
      for (const stand of perStand) {
        const { placements, phases, scales, mesh, headMesh } = stand;
        for (let i = 0; i < placements.length; i++) {
          const p = placements[i];
          const jump = Math.abs(Math.sin(time * 6 + phases[i])) * amp;
          dummy.position.set(p.x, p.y + jump, p.z);
          dummy.rotation.y = 0;
          dummy.scale.setScalar(Math.max(scales[i], 0.001));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          dummy.position.set(p.x, p.y + 0.57 + jump, p.z);
          dummy.updateMatrix();
          headMesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        headMesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
