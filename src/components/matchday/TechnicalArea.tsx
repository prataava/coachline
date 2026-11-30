// COACHLINE — Matchday 3D: TechnicalArea (bangku cadangan, technical
// area, wasit + official, tunnel).
// Figur manusia prosedural sederhana dengan proporsi realistis (badan,
// kepala, kaki) — tanpa wajah detail, tanpa gaya kartun.
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";
import { boxGeo, cylinderGeo, sphereGeo, standardMat } from "./figure-shared";

export interface TechnicalAreaResult {
  group: THREE.Group;
  /** Wasit (bergerak mengikuti bola di update StadiumScene). */
  referee: THREE.Group;
  /** Asisten wasit (2). */
  assistants: THREE.Group[];
  /** Pelatih di technical area (2 — home & away). */
  coaches: THREE.Group[];
}

/** Figur manusia sederhana proporsi realistis (~1,8 m). Geometri +
 *  material dari cache bersama (figure-shared.ts) — wasit, asisten,
 *  pelatih, dan 10 pemain cadangan berbagi geometri yang sama. */
export function buildFigure(
  THREE: ThreeModule,
  opts: {
    shirt: number;
    shorts: number;
    skin?: number;
    segments?: number;
    scale?: number;
    /** "key-only" = hanya kaki/torso/kepala yang melempar bayangan. */
    shadowCasters?: "key-only" | "all";
  },
): THREE.Group {
  const seg = opts.segments ?? 12;
  const s = opts.scale ?? 1;
  const castAll = opts.shadowCasters !== "key-only";
  const skin = standardMat(THREE, opts.skin ?? 0xc98f5f, 0.65);
  const shirt = standardMat(THREE, opts.shirt, 0.8);
  const shorts = standardMat(THREE, opts.shorts, 0.85);
  const dark = standardMat(THREE, 0x1c1917, 0.5);
  const g = new THREE.Group();

  const add = (mesh: THREE.Mesh, x: number, y: number, z: number, castShadow = true) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    g.add(mesh);
    return mesh;
  };
  // Kaki
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(cylinderGeo(THREE, 0.06, 0.05, 0.8, seg), dark), side * 0.09, 0.4, 0);
    add(new THREE.Mesh(boxGeo(THREE, 0.11, 0.06, 0.26), dark), side * 0.09, 0.03, 0.05, castAll);
  }
  // Celana
  add(new THREE.Mesh(cylinderGeo(THREE, 0.16, 0.15, 0.28, seg), shorts), 0, 0.92, 0, castAll);
  // Torso
  const torso = add(new THREE.Mesh(cylinderGeo(THREE, 0.17, 0.15, 0.55, seg), shirt), 0, 1.32, 0);
  torso.scale.z = 0.8;
  // Lengan
  for (const side of [-1, 1]) {
    const arm = add(new THREE.Mesh(cylinderGeo(THREE, 0.045, 0.04, 0.55, seg), shirt), side * 0.22, 1.3, 0, castAll);
    arm.rotation.z = side * 0.08;
    add(new THREE.Mesh(sphereGeo(THREE, 0.045, 8, 8), skin), side * 0.24, 1.0, 0, false);
  }
  // Leher + kepala (tanpa wajah detail — realistis dari kejauhan)
  add(new THREE.Mesh(cylinderGeo(THREE, 0.05, 0.06, 0.08, seg), skin), 0, 1.64, 0, false);
  const head = add(new THREE.Mesh(sphereGeo(THREE, 0.11, seg, seg), skin), 0, 1.78, 0);
  head.scale.set(0.92, 1.08, 0.96);
  // Rambut
  add(
    new THREE.Mesh(sphereGeo(THREE, 0.113, seg, 10, Math.PI * 2, Math.PI * 0.5), dark),
    0,
    1.79,
    -0.005,
    false,
  );
  g.scale.setScalar(s);
  return g;
}

export function buildTechnicalArea(
  THREE: ThreeModule,
  opts: { homeColor: string; awayColor: string; segments?: number; shadowCasters?: "key-only" | "all" },
): TechnicalAreaResult {
  const group = new THREE.Group();
  group.name = "TechnicalArea";
  const seg = opts.segments ?? 12;
  const shadowCasters = opts.shadowCasters ?? "all";
  const benchMat = standardMat(THREE, 0x1f2937, 0.7);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  // Bangku cadangan (2 sisi) + garis technical area.
  for (const side of [-1, 1]) {
    const z = side * (PITCH_WIDTH / 2 + 4.6);
    const bench = new THREE.Group();
    bench.position.set(0, 0, z);
    const seat = new THREE.Mesh(boxGeo(THREE, 9, 0.5, 1.1), benchMat);
    seat.position.y = 0.55;
    bench.add(seat);
    const back = new THREE.Mesh(boxGeo(THREE, 9, 1.1, 0.18), benchMat);
    back.position.set(0, 1.2, side * -0.55);
    bench.add(back);
    for (const lx of [-4.2, -1.4, 1.4, 4.2]) {
      const leg = new THREE.Mesh(boxGeo(THREE, 0.15, 0.55, 0.9), benchMat);
      leg.position.set(lx, 0.28, 0);
      bench.add(leg);
    }
    // Atap bangku
    const roof = new THREE.Mesh(boxGeo(THREE, 9.6, 0.12, 1.8), benchMat);
    roof.position.set(0, 2.3, 0);
    bench.add(roof);
    for (const px of [-4.6, 4.6]) {
      const post = new THREE.Mesh(cylinderGeo(THREE, 0.06, 0.06, 2.3, 8), benchMat);
      post.position.set(px, 1.15, side * -0.7);
      bench.add(post);
    }
    group.add(bench);
    // Garis technical area (putih, di rumput).
    const line = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.15), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.01, side * (PITCH_WIDTH / 2 + 2.2));
    group.add(line);
    // Pemain cadangan duduk (5 figur kecil di bangku).
    for (let i = 0; i < 5; i++) {
      const sub = buildFigure(THREE, {
        shirt: side === -1 ? 0x16a34a : 0xdc2626,
        shorts: 0x1e293b,
        segments: seg,
        scale: 0.92,
        shadowCasters,
      });
      sub.position.set(-3.4 + i * 1.7, 0.55, z - side * 0.15);
      sub.rotation.y = side === -1 ? 0 : Math.PI;
      group.add(sub);
    }
  }

  // Wasit (hitam) + 2 asisten (garis).
  const referee = buildFigure(THREE, { shirt: 0x111827, shorts: 0x111827, segments: seg, shadowCasters });
  referee.position.set(0, 0, 0);
  group.add(referee);
  const assistants: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const a = buildFigure(THREE, { shirt: 0x111827, shorts: 0x111827, segments: seg, shadowCasters });
    a.position.set(side * 20, 0, side * (PITCH_WIDTH / 2 + 1.2));
    // Bendera asisten
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xe8b93e, side: THREE.DoubleSide, roughness: 0.6 }),
    );
    flag.position.set(0.3, 1.25, 0);
    a.add(flag);
    group.add(a);
    assistants.push(a);
  }

  // Pelatih di technical area (home hijau gelap, away merah gelap).
  const coaches: THREE.Group[] = [];
  const coachHome = buildFigure(THREE, { shirt: 0x14532d, shorts: 0x1c1917, segments: seg, shadowCasters });
  coachHome.position.set(-6, 0, -(PITCH_WIDTH / 2 + 2.4));
  group.add(coachHome);
  coaches.push(coachHome);
  const coachAway = buildFigure(THREE, { shirt: 0x7f1d1d, shorts: 0x1c1917, segments: seg, shadowCasters });
  coachAway.position.set(6, 0, PITCH_WIDTH / 2 + 2.4);
  coachAway.rotation.y = Math.PI;
  group.add(coachAway);
  coaches.push(coachAway);

  // Tunnel (lorong pemain) di sisi barat.
  const tunnel = new THREE.Group();
  tunnel.position.set(-(PITCH_LENGTH / 2 + 16), 0, 0);
  const tunnelBody = new THREE.Mesh(
    boxGeo(THREE, 8, 5, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }),
  );
  tunnelBody.position.y = 2.5;
  tunnel.add(tunnelBody);
  const mouth = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 1 }),
  );
  mouth.position.set(4.01, 1.8, 0);
  mouth.rotation.y = Math.PI / 2;
  tunnel.add(mouth);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 0.9),
    new THREE.MeshBasicMaterial({ color: 0x16a34a }),
  );
  sign.position.set(4.05, 4.4, 0);
  sign.rotation.y = Math.PI / 2;
  tunnel.add(sign);
  group.add(tunnel);
  void opts;

  return { group, referee, assistants, coaches };
}
