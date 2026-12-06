// COACHLINE — Matchday 3D: Pitch3D (rumput prosedural + gawang).
//
// KONTRAK FIT (Rombak Total, Agen 2): seluruh geometri lapangan berpusat
// di titik tengah (0, 0, 0) dan TIDAK PERNAH keluar dari jejak
// PITCH3D_FOOTPRINT (panjang+30 x lebar+30 m, termasuk apron) —
// rumput (panjang+8), gawang di kedua ujung garis gawang, bendera sudut
// tepat di keempat sudut. Framing kamera (agar jejak ini muat penuh di
// layar) adalah tanggung jawab StadiumScene, bukan builder ini; builder
// hanya menjamin tidak ada mesh yang meluber keluar jejak.
import type * as THREE from "three";
import { makeNetTexture, makePitchTexture, PITCH_LENGTH, PITCH_WIDTH, worldX, worldZ, type ThreeModule } from "./coords";

/** Jejak maksimum grup lapangan 3D (meter, berpusat di 0,0): apron
    terluar. Dipakai StadiumScene untuk membingkai kamera agar seluruh
    lapangan muat penuh tanpa zoom/overflow. */
export const PITCH3D_FOOTPRINT = {
  /** 105 + 30 (apron) — sumbu X dunia. */
  length: PITCH_LENGTH + 30,
  /** 68 + 30 (apron) — sumbu Z dunia. */
  width: PITCH_WIDTH + 30,
  /** Rasio aspek jejak (dipakai kamera agar muat penuh). */
  aspect: (PITCH_LENGTH + 30) / (PITCH_WIDTH + 30),
} as const;

export interface Pitch3DResult {
  group: THREE.Group;
  /** Perbarui tampilan basah (hujan/salju) — ganti tekstur rumput. */
  setWet: (wet: boolean) => void;
}

export function buildPitch3D(
  THREE: ThreeModule,
  opts: { wet?: boolean; segments?: number } = {},
): Pitch3DResult {
  const group = new THREE.Group();
  group.name = "Pitch3D";

  let texture = makePitchTexture(THREE, { wet: opts.wet });
  const grassMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: opts.wet ? 0.55 : 0.9,
    metalness: 0,
  });
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH_LENGTH + 8, PITCH_WIDTH + 8, 1, 1),
    grassMat,
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  pitch.name = "grass";
  group.add(pitch);

  // Apron di luar garis (rumput lebih gelap).
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH_LENGTH + 30, PITCH_WIDTH + 30),
    new THREE.MeshStandardMaterial({ color: 0x1e6b38, roughness: 1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  apron.receiveShadow = true;
  group.add(apron);

  // Gawang (7,32 x 2,44 m) di kedua ujung + jaring.
  const netTex = makeNetTexture(THREE);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const side of [0, 1]) {
    const gx = worldX(side === 0 ? 0 : PITCH_LENGTH);
    const goal = new THREE.Group();
    goal.position.set(gx, 0, 0);
    const dir = side === 0 ? 1 : -1;
    for (const zSide of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 10), postMat);
      post.position.set(0, 1.22, zSide * 3.66);
      post.castShadow = true;
      goal.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.44, 10), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, 2.44, 0);
    bar.castShadow = true;
    goal.add(bar);
    // Jaring: belakang + atas + samping.
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44), netMat);
    back.position.set(dir * 1.6, 1.22, 0);
    back.rotation.y = Math.PI / 2;
    goal.add(back);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 1.6), netMat);
    top.rotation.x = -Math.PI / 2;
    top.rotation.z = Math.PI / 2;
    top.position.set(dir * 0.8, 2.44, 0);
    goal.add(top);
    for (const zSide of [-1, 1]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.44), netMat);
      sideNet.rotation.y = side === 0 ? 0 : Math.PI;
      sideNet.position.set(dir * 0.8, 1.22, zSide * 3.66);
      goal.add(sideNet);
    }
    group.add(goal);
  }

  // Bendera sudut.
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xe8b93e, roughness: 0.6, side: THREE.DoubleSide });
  for (const [cx, cy] of [[0, 0], [PITCH_LENGTH, 0], [0, PITCH_WIDTH], [PITCH_LENGTH, PITCH_WIDTH]] as const) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
    );
    pole.position.set(worldX(cx), 0.75, worldZ(cy));
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.3), flagMat);
    flag.position.set(worldX(cx) + 0.22, 1.35, worldZ(cy));
    group.add(flag);
  }

  return {
    group,
    setWet(wet: boolean) {
      const old = texture;
      texture = makePitchTexture(THREE, { wet });
      grassMat.map = texture;
      grassMat.roughness = wet ? 0.55 : 0.9;
      grassMat.needsUpdate = true;
      old.dispose();
    },
  };
}
