// COACHLINE — Matchday 3D: LEDBoards (papan LED sekeliling lapangan).
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";

export function buildLEDBoards(
  THREE: ThreeModule,
  opts: { color: string; texts?: string[] },
): THREE.Group {
  const group = new THREE.Group();
  group.name = "LEDBoards";
  const texts = opts.texts ?? ["COACHLINE", "MATCHDAY", "SEPAK BOLA", "COACHLINE"];
  const canvas = document.createElement("canvas");
  // 1024×32 cukup: papan LED setinggi 0,9 m dilihat dari jauh; sebelumnya
  // 2048×64 (4× memori) tanpa beda visual pada jarak pandang kamera.
  canvas.width = 1024;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#06110a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = opts.color;
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    let x = 12;
    for (const t of texts) {
      ctx.fillText(t, x, 17);
      x += ctx.measureText(t).width + 60;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });

  const board = (w: number, x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.9), mat);
    front.position.y = 0.55;
    g.add(front);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, 1, 0.15), sideMat);
    back.position.y = 0.5;
    back.position.z = -0.08;
    g.add(back);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    group.add(g);
  };
  const off = 3.2;
  board(PITCH_LENGTH + 8, 0, -(PITCH_WIDTH / 2 + off), 0);
  board(PITCH_LENGTH + 8, 0, PITCH_WIDTH / 2 + off, Math.PI);
  board(PITCH_WIDTH + 8, -(PITCH_LENGTH / 2 + off), 0, Math.PI / 2);
  board(PITCH_WIDTH + 8, PITCH_LENGTH / 2 + off, 0, -Math.PI / 2);
  return group;
}
