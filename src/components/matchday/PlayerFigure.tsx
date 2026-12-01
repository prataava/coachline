// COACHLINE — Matchday 3D: PlayerFigure (figur pemain + bola 3D).
// Figur prosedural proporsi realistis (~1,8 m) dengan warna tim + nomor
// punggung dari canvas (bukan aset berlisensi, bukan kartun — tanpa
// wajah detail). Kaki berayun saat berlari, mengikuti speed dari
// PlayerState. Bola mengikuti BallState (x/y/z nyata).
//
// Performa: geometri + material diambil dari cache bersama
// (figure-shared.ts) — 22 figur berbagi ±10 geometri dan ±6 material,
// bukan membuat ~300 geometri baru per scene. `shadowCasters` membatasi
// mesh yang melempar bayangan: "key-only" (Low/Medium) hanya kaki,
// torso, dan kepala — shadow pass menggambar ulang tiap caster, jadi
// ini memangkas draw call shadow pass hampir separuh.
import type * as THREE from "three";
import type { PlayerState } from "@/lib/engine/live/types";
import { worldX, worldZ, type ThreeModule } from "./coords";
import { boxGeo, cylinderGeo, sphereGeo, standardMat } from "./figure-shared";

export interface PlayerFigure {
  group: THREE.Group;
  update: (p: PlayerState, time: number) => void;
}

function numberTexture(THREE: ThreeModule, num: number, shirtColor: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 44px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Bayangan tipis agar nomor terbaca di jersey terang/gelap.
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(String(num), 33, 35);
    ctx.fillStyle = shirtColor === "#f8fafc" ? "#111827" : "#ffffff";
    ctx.fillText(String(num), 32, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlayerFigure(
  THREE: ThreeModule,
  opts: {
    shirt: string;
    shorts: string;
    socks?: string;
    number: number;
    skin?: string;
    segments?: number;
    /** "key-only" = hanya kaki/torso/kepala yang melempar bayangan. */
    shadowCasters?: "key-only" | "all";
  },
): PlayerFigure {
  const seg = opts.segments ?? 12;
  const castAll = opts.shadowCasters !== "key-only";
  const skin = standardMat(THREE, opts.skin ?? "#c98f5f", 0.65);
  const shirt = standardMat(THREE, opts.shirt, 0.8);
  const shorts = standardMat(THREE, opts.shorts, 0.85);
  const socks = standardMat(THREE, opts.socks ?? opts.shorts, 0.85);
  const shoe = standardMat(THREE, 0x111111, 0.4);
  const g = new THREE.Group();
  g.name = `player-${opts.number}`;

  const legs: THREE.Mesh[] = [];
  const arms: THREE.Mesh[] = [];
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number, castShadow: boolean) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    g.add(mesh);
    return mesh;
  };
  for (const side of [-1, 1]) {
    // Kaki padat (bukan tongkat): paha/betis tebal seperti pemain asli.
    const leg = add(new THREE.Mesh(cylinderGeo(THREE, 0.085, 0.07, 0.82, seg), socks), side * 0.1, 0.41, 0, true);
    legs.push(leg);
    add(new THREE.Mesh(boxGeo(THREE, 0.13, 0.07, 0.29), shoe), side * 0.1, 0.035, 0.05, castAll);
  }
  add(new THREE.Mesh(cylinderGeo(THREE, 0.19, 0.18, 0.3, seg), shorts), 0, 0.95, 0, castAll);
  // Torso padat dengan bahu lebar.
  const torso = add(new THREE.Mesh(cylinderGeo(THREE, 0.2, 0.18, 0.58, seg), shirt), 0, 1.35, 0, true);
  torso.scale.z = 0.92;
  // Nomor punggung.
  const numTex = numberTexture(THREE, opts.number, opts.shirt);
  const numPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({ map: numTex, transparent: true }),
  );
  numPlane.position.set(0, 1.42, -0.185);
  numPlane.rotation.y = Math.PI;
  g.add(numPlane);
  for (const side of [-1, 1]) {
    const arm = add(new THREE.Mesh(cylinderGeo(THREE, 0.06, 0.05, 0.55, seg), shirt), side * 0.25, 1.32, 0, castAll);
    arm.rotation.z = side * 0.08;
    arms.push(arm);
    add(new THREE.Mesh(sphereGeo(THREE, 0.055, 8, 8), skin), side * 0.27, 1.02, 0, false);
  }
  add(new THREE.Mesh(cylinderGeo(THREE, 0.055, 0.065, 0.09, seg), skin), 0, 1.68, 0, false);
  const head = add(new THREE.Mesh(sphereGeo(THREE, 0.115, seg, seg), skin), 0, 1.82, 0, true);
  head.scale.set(0.92, 1.08, 0.96);
  add(
    new THREE.Mesh(sphereGeo(THREE, 0.118, seg, 10, Math.PI * 2, Math.PI * 0.5), shoe),
    0,
    1.83,
    -0.005,
    false,
  );

  return {
    group: g,
    update(p: PlayerState, time: number) {
      g.position.set(worldX(p.x), 0, worldZ(p.y));
      const moving = Math.hypot(p.vx, p.vy) > 0.4;
      if (moving) {
        g.rotation.y = Math.atan2(p.vx, p.vy);
      }
      // Ayunan kaki + lengan sebanding kecepatan.
      const speed = Math.min(p.speed, 9);
      const swing = moving ? Math.sin(time * (4 + speed * 1.6)) * Math.min(0.7, speed * 0.09) : 0;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.8;
      arms[1].rotation.x = swing * 0.8;
      // Sedikit condong ke depan saat sprint.
      g.rotation.x = moving ? Math.min(0.12, speed * 0.012) : 0;
    },
  };
}

/** Bola 3D: putih dengan panel gelap prosedural (canvas texture). */
export function createBall(THREE: ThreeModule): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#111827";
    for (let i = 0; i < 10; i++) {
      const x = (i % 5) * 52 + 26;
      const y = Math.floor(i / 5) * 64 + 32;
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ball = new THREE.Mesh(
    sphereGeo(THREE, 0.11, 20, 14),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }),
  );
  ball.castShadow = true;
  ball.name = "ball";
  return ball;
}
