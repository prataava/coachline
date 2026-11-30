// COACHLINE — Matchday 3D: Crowd (penonton instanced mesh + LOD).
// Satu InstancedMesh untuk SEMUA penonton: 1 draw call berapa pun
// jumlahnya. Jumlah instance = resolveGraphics().crowdCount — inilah
// yang membuat pengaturan kualitas benar-benar mengubah beban render.
// Warna penonton bervariasi (mayoritas warna kursi stadion + aksen tim).
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";

export interface CrowdResult {
  group: THREE.Group;
  mesh: THREE.InstancedMesh;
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
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(count, 1));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.count = count;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const seat = new THREE.Color(opts.seatColor);
  const home = new THREE.Color(opts.homeColor);
  const away = new THREE.Color(opts.awayColor);

  // Sebar penonton di 4 tribun: posisi mengikuti kemiringan tribun.
  const gap = 6;
  const h = opts.standHeight;
  const placements: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    const side = i % 4;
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
    dummy.position.set(x, y, z);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.scale.setScalar(0.9 + Math.random() * 0.25);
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
  group.add(mesh);

  let excitement = 0;
  return {
    group,
    mesh,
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
      for (let i = 0; i < count; i++) {
        const p = placements[i];
        const jump =
          amp > 0
            ? Math.abs(Math.sin(time * 6 + i * 0.7)) * amp
            : Math.sin(time * 1.2 + i) * 0.03;
        dummy.position.set(p.x, p.y + jump, p.z);
        dummy.rotation.y = 0;
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
