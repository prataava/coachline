// COACHLINE — Matchday 3D: Jumbotron (layar skor raksasa).
// CanvasTexture yang diperbarui dari MatchState (skor + jam + nama tim)
// — bukan video, melainkan tampilan yang digerakkan state. Satu layar;
// StadiumScene menaruh dua salinan (di belakang tiap gawang).
import type * as THREE from "three";
import { type ThreeModule } from "./coords";

export interface JumbotronResult {
  group: THREE.Group;
  update: (homeName: string, awayName: string, score: [number, number], clockSeconds: number) => void;
}

export function formatClockShort(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function buildJumbotron(THREE: ThreeModule): JumbotronResult {
  const group = new THREE.Group();
  group.name = "Jumbotron";
  const canvas = document.createElement("canvas");
  // 512×256 cukup: jumbotron dilihat dari tribun (±40 m), teks besar.
  // Sebelumnya 1024×512 = 4× memori tekstur untuk ketajaman yang tak
  // terlihat dari jarak itu. Dua salinan (clone) berbagi tekstur ini.
  canvas.width = 512;
  canvas.height = 256;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(17, 8.6, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.3 }),
  );
  frame.position.y = 12;
  group.add(frame);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  screen.position.set(0, 12, 0.45);
  group.add(screen);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.6, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6 }),
  );
  pole.position.y = 4;
  group.add(pole);

  const draw = (home: string, away: string, score: [number, number], clock: number) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#07130c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(0, 0, canvas.width, 5);
    ctx.fillRect(0, canvas.height - 5, canvas.width, 5);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 32px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${home}  ${score[0]} – ${score[1]}  ${away}`, canvas.width / 2, 95);
    ctx.fillStyle = "#e8b93e";
    ctx.font = "bold 48px system-ui, sans-serif";
    ctx.fillText(formatClockShort(clock), canvas.width / 2, 165);
    ctx.fillStyle = "#a7b8ad";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("COACHLINE  •  MATCHDAY", canvas.width / 2, 210);
    tex.needsUpdate = true;
  };
  draw("COACHLINE", "TAMU", [0, 0], 0);

  return { group, update: draw };
}
