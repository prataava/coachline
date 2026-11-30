// COACHLINE — Matchday 3D: WeatherFX (hujan / salju / angin).
// Satu THREE.Points untuk semua partikel (1 draw call). Hujan = garis
// jatuh cepat; salju = titik melayang lambat; angin = partikel miring
// + kabut bergerak. Jumlah partikel dari resolveGraphics().
import type * as THREE from "three";
import { PITCH_LENGTH, PITCH_WIDTH, type ThreeModule } from "./coords";
import type { Weather } from "@/lib/engine/live/types";

export interface WeatherFXResult {
  group: THREE.Group;
  setWeather: (w: Weather) => void;
  update: (dt: number) => void;
}

export function buildWeatherFX(
  THREE: ThreeModule,
  opts: { particles: number; initial?: Weather },
): WeatherFXResult {
  const group = new THREE.Group();
  group.name = "WeatherFX";
  const N = Math.max(0, opts.particles);

  const positions = new Float32Array(N * 3);
  const speeds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    positions[i * 3] = (Math.random() - 0.5) * (PITCH_LENGTH + 40);
    positions[i * 3 + 1] = Math.random() * 30;
    positions[i * 3 + 2] = (Math.random() - 0.5) * (PITCH_WIDTH + 40);
    speeds[i] = 0.7 + Math.random() * 0.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0x9db8d6,
    size: 0.14,
    transparent: true,
    opacity: 0.65,
    sizeAttenuation: true,
  });
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.28,
    transparent: true,
    opacity: 0.9,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, rainMat);
  points.visible = false;
  points.frustumCulled = false;
  group.add(points);

  let weather: Weather = opts.initial ?? "clear";
  let windX = 0;

  const apply = () => {
    points.visible = weather === "rain" || weather === "snow";
    points.material = weather === "snow" ? snowMat : rainMat;
    windX = weather === "wind" ? 6 : weather === "rain" ? 1.5 : 0.5;
  };
  apply();

  return {
    group,
    setWeather(w: Weather) {
      weather = w;
      apply();
    },
    update(dt: number) {
      if (!points.visible) return;
      const fall = weather === "snow" ? 2.2 : 16;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < N; i++) {
        arr[i * 3 + 1] -= fall * speeds[i] * dt;
        arr[i * 3] += windX * speeds[i] * dt;
        if (weather === "snow") {
          arr[i * 3] += Math.sin(arr[i * 3 + 1] * 0.8 + i) * dt * 0.8;
        }
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 28 + Math.random() * 2;
          arr[i * 3] = (Math.random() - 0.5) * (PITCH_LENGTH + 40);
          arr[i * 3 + 2] = (Math.random() - 0.5) * (PITCH_WIDTH + 40);
        }
        if (arr[i * 3] > (PITCH_LENGTH + 40) / 2) arr[i * 3] = -(PITCH_LENGTH + 40) / 2;
      }
      pos.needsUpdate = true;
    },
  };
}
