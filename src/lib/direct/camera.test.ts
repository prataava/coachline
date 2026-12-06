// Unit test: kamera Direct Play (Rombak Total, Agen M).
//
// Menegaskan: default baru = "tactical" (seluruh lapangan muat penuh,
// perbaikan bug "lapangan nge-zoom"); pengaturan lama yang persis sama
// dengan default lama ("broadcast" + zoom 1.6 + sensitivitas 0.5)
// dimigrasikan ke default baru; pilihan eksplisit pengguna dihormati;
// semua mode kamera menghasilkan tampilan yang tetap di dalam batas
// lapangan 105 x 68 (tidak pernah membuat page overflow — kanvas zoom
// tetap di dalam container-nya).
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  CAMERA_MODES,
  DEFAULT_CAMERA_SETTINGS,
  computeCameraView,
  loadCameraSettings,
  saveCameraSettings,
  type CameraMode,
} from "./camera";

const MODES: CameraMode[] = [
  "broadcast",
  "tele",
  "dynamic",
  "player",
  "tactical",
  "custom",
];

describe("kamera Direct Play", () => {
  it("default baru adalah tactical (seluruh lapangan muat)", () => {
    expect(DEFAULT_CAMERA_SETTINGS.mode).toBe("tactical");
    expect(CAMERA_MODES.some((m) => m.id === "tactical")).toBe(true);
  });

  it("semua mode menghasilkan tampilan di dalam batas lapangan", () => {
    const focus = { x: 10, y: 10 };
    const ball = { x: 90, y: 60, speed: 12 };
    for (const mode of MODES) {
      for (const [vw, vh] of [
        [1050, 680],
        [844, 390],
        [390, 844],
      ] as const) {
        const view = computeCameraView(
          { mode, zoom: 2.5, sensitivity: 1 },
          focus,
          ball,
          vw,
          vh,
        );
        // Skala tidak pernah lebih kecil dari fit-penuh yang
        // diperkecil taktis — dan pusat tampilan selalu di dalam
        // lapangan sehingga tidak ada bagian lapangan yang "kabur"
        // keluar kanvas.
        const fit = Math.min(vw / 105, vh / 68);
        expect(view.scale).toBeGreaterThanOrEqual(fit * 0.9);
        expect(view.centerX).toBeGreaterThanOrEqual(0);
        expect(view.centerX).toBeLessThanOrEqual(105);
        expect(view.centerY).toBeGreaterThanOrEqual(0);
        expect(view.centerY).toBeLessThanOrEqual(68);
        // Jendela pandang pada tiap sumbu: MENUTUPI lapangan (lebih
        // lebar/tinggi dari lapangan — mis. broadcast di viewport yang
        // lebih lebar dari rasio lapangan, lapangan terpusat dengan
        // latar gelap di sisi) ATAU BERADA DI DALAMNYA (mode zoom —
        // pusat dijepit clampCenter). Yang dilarang: memotong lapangan
        // di satu sisi saja (tengah bergeser keluar).
        const halfW = vw / view.scale / 2;
        const halfH = vh / view.scale / 2;
        const left = view.centerX - halfW;
        const right = view.centerX + halfW;
        const top = view.centerY - halfH;
        const bottom = view.centerY + halfH;
        const coversW = left <= 0.01 && right >= 104.99;
        const insideW = left >= -0.01 && right <= 105.01;
        const coversH = top <= 0.01 && bottom >= 67.99;
        const insideH = top >= -0.01 && bottom <= 68.01;
        expect(
          coversW || insideW,
          `mode ${mode} ${vw}x${vh}: jendela X [${left.toFixed(1)}, ${right.toFixed(1)}]`,
        ).toBe(true);
        expect(
          coversH || insideH,
          `mode ${mode} ${vw}x${vh}: jendela Y [${top.toFixed(1)}, ${bottom.toFixed(1)}]`,
        ).toBe(true);
      }
    }
  });

  it("tactical + broadcast menampilkan seluruh lapangan (pusat tengah)", () => {
    const focus = { x: 52.5, y: 34 };
    const ball = { x: 52.5, y: 34, speed: 0 };
    const fit = Math.min(1050 / 105, 680 / 68);
    const tactical = computeCameraView(
      { mode: "tactical", zoom: 1, sensitivity: 0.5 },
      focus,
      ball,
      1050,
      680,
    );
    expect(tactical.centerX).toBe(52.5);
    expect(tactical.centerY).toBe(34);
    expect(tactical.scale).toBeCloseTo(fit * 0.98, 6);
    const broadcast = computeCameraView(
      { mode: "broadcast", zoom: 1, sensitivity: 0.5 },
      focus,
      ball,
      1050,
      680,
    );
    expect(broadcast.scale).toBeCloseTo(fit, 6);
  });
});

describe("loadCameraSettings — migrasi default lama", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    });
    store.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tanpa simpanan -> default tactical", () => {
    expect(loadCameraSettings().mode).toBe("tactical");
  });

  it("simpanan persis default lama (broadcast/1.6/0.5) -> tactical", () => {
    saveCameraSettings({ mode: "broadcast", zoom: 1.6, sensitivity: 0.5 });
    expect(loadCameraSettings().mode).toBe("tactical");
  });

  it("pilihan eksplisit pengguna dihormati (mode lain / zoom diubah)", () => {
    saveCameraSettings({ mode: "broadcast", zoom: 2, sensitivity: 0.5 });
    expect(loadCameraSettings()).toEqual({
      mode: "broadcast",
      zoom: 2,
      sensitivity: 0.5,
    });
    saveCameraSettings({ mode: "player", zoom: 1.6, sensitivity: 0.5 });
    expect(loadCameraSettings().mode).toBe("player");
    saveCameraSettings({ mode: "broadcast", zoom: 1.6, sensitivity: 0.75 });
    expect(loadCameraSettings().sensitivity).toBe(0.75);
  });
});
