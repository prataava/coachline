// COACHLINE — Matchday 3D: Floodlights (menara lampu + spotlight).
// 4 menara di sudut. Satu directional light utama yang melempar bayangan
// (bila shadows aktif); spotlights hanya pencahayaan, tanpa shadow
// (hemat draw/shadow pass).
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";

export interface FloodlightsResult {
  group: THREE.Group;
  /** Lampu utama penebar bayangan. */
  keyLight: THREE.DirectionalLight;
  setIntensity: (v: number) => void;
}

export function buildFloodlights(
  THREE: ThreeModule,
  opts: { intensity: number; night: boolean; shadows: boolean; shadowMapSize: number },
): FloodlightsResult {
  const group = new THREE.Group();
  group.name = "Floodlights";

  const towerMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6, metalness: 0.4 });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    emissive: 0xfff7d6,
    emissiveIntensity: opts.night ? 2.2 : 0.4,
    roughness: 0.4,
  });
  const spots: THREE.SpotLight[] = [];
  const corners: Array<[number, number]> = [
    [-(PITCH_LENGTH / 2 + 26), -(PITCH_WIDTH / 2 + 22)],
    [PITCH_LENGTH / 2 + 26, -(PITCH_WIDTH / 2 + 22)],
    [-(PITCH_LENGTH / 2 + 26), PITCH_WIDTH / 2 + 22],
    [PITCH_LENGTH / 2 + 26, PITCH_WIDTH / 2 + 22],
  ];
  for (const [x, z] of corners) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 26, 8), towerMat);
    tower.position.set(x, 13, z);
    group.add(tower);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 0.6), panelMat);
    head.position.set(x, 26.5, z);
    head.lookAt(0, 0, 0);
    group.add(head);
    const spot = new THREE.SpotLight(0xfff2d0, opts.intensity * 900, 160, 0.62, 0.45, 1.1);
    spot.position.set(x, 26, z);
    spot.target.position.set(0, 0, 0);
    group.add(spot);
    group.add(spot.target);
    spots.push(spot);
  }

  // Cahaya ambient + hemisphere (siang/malam).
  const hemi = new THREE.HemisphereLight(
    opts.night ? 0x8fa3c7 : 0xbfd9ff,
    0x1d4d2b,
    opts.night ? 0.55 : 0.9,
  );
  group.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, opts.night ? 0.25 : 0.45);
  group.add(ambient);

  // Key light: satu-satunya penebar bayangan.
  const keyLight = new THREE.DirectionalLight(0xfff2e0, opts.night ? 1.6 : 2.2);
  keyLight.position.set(40, 55, 25);
  keyLight.castShadow = opts.shadows;
  keyLight.shadow.mapSize.set(opts.shadowMapSize, opts.shadowMapSize);
  keyLight.shadow.camera.left = -70;
  keyLight.shadow.camera.right = 70;
  keyLight.shadow.camera.top = 70;
  keyLight.shadow.camera.bottom = -70;
  keyLight.shadow.camera.far = 180;
  keyLight.shadow.bias = -0.0004;
  group.add(keyLight);
  group.add(keyLight.target);

  return {
    group,
    keyLight,
    setIntensity(v: number) {
      for (const s of spots) s.intensity = v * 900;
      keyLight.intensity = v * 1.1;
      panelMat.emissiveIntensity = opts.night ? 1 + v : 0.2 + v * 0.2;
    },
  };
}
