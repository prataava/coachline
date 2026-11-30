// COACHLINE — Direct Play: unit test pustaka kontrol/kamera/input.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_KEY_MAP,
  actionForCode,
  keyLabel,
  loadKeyMap,
  saveKeyMap,
} from "@/lib/direct/controls";
import {
  computeCameraView,
  DEFAULT_CAMERA_SETTINGS,
} from "@/lib/direct/camera";
import {
  buildDirectInput,
  deriveControlledPlayer,
  isHomeAttacking,
  nextSwitchTarget,
  offsideLine,
} from "@/lib/direct/input";
import type { MatchState } from "@/lib/engine/live/types";

function fakeState(over: Partial<MatchState> = {}): MatchState {
  return {
    clockSeconds: 0,
    phase: "playing",
    score: [0, 0],
    possession: 0,
    ball: { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "h9" },
    players: [
      { id: "h1", team: 0, name: "Kiper", position: "GK", x: 2, y: 34, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false },
      { id: "h9", team: 0, name: "Striker", position: "FW", x: 60, y: 34, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: true },
      { id: "h5", team: 0, name: "Gelandang", position: "MF", x: 55, y: 20, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false },
      { id: "a1", team: 1, name: "Kiper Lawan", position: "GK", x: 103, y: 34, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false },
      { id: "a4", team: 1, name: "Bek", position: "DF", x: 80, y: 30, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false },
      { id: "a5", team: 1, name: "Bek 2", position: "DF", x: 78, y: 40, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false },
    ],
    events: [],
    stats: {
      possession: [50, 50], shots: [0, 0], shotsOnTarget: [0, 0], xG: [0, 0],
      passAccuracy: [0, 0], tackles: [0, 0], interceptions: [0, 0],
      fouls: [0, 0], corners: [0, 0], offsides: [0, 0],
    },
    ...over,
  } as MatchState;
}

describe("key mapping", () => {
  it("default: WASD gerak, J/K/L aksi, Tab switch", () => {
    expect(DEFAULT_KEY_MAP.moveUp).toContain("KeyW");
    expect(DEFAULT_KEY_MAP.moveRight).toContain("KeyD");
    expect(DEFAULT_KEY_MAP.pass).toEqual(["KeyJ"]);
    expect(DEFAULT_KEY_MAP.through).toEqual(["KeyK"]);
    expect(DEFAULT_KEY_MAP.shoot).toEqual(["KeyL"]);
    expect(DEFAULT_KEY_MAP.switch).toEqual(["Tab"]);
    expect(DEFAULT_KEY_MAP.sprint).toContain("Space");
  });

  it("actionForCode menemukan aksi dari code", () => {
    expect(actionForCode(DEFAULT_KEY_MAP, "KeyL")).toBe("shoot");
    expect(actionForCode(DEFAULT_KEY_MAP, "ArrowUp")).toBe("moveUp");
    expect(actionForCode(DEFAULT_KEY_MAP, "KeyZ")).toBeUndefined();
  });

  it("keyLabel ramah dibaca", () => {
    expect(keyLabel("KeyW")).toBe("W");
    expect(keyLabel("Space")).toBe("Spasi");
    expect(keyLabel("ArrowUp")).toBe("↑");
  });

  it("save/load round-trip di localStorage", () => {
    const map = { ...DEFAULT_KEY_MAP, shoot: ["KeyP"] };
    saveKeyMap(map);
    expect(loadKeyMap().shoot).toEqual(["KeyP"]);
    saveKeyMap({ ...DEFAULT_KEY_MAP });
    expect(loadKeyMap().shoot).toEqual(["KeyL"]);
  });
});

describe("kamera", () => {
  it("broadcast menampilkan seluruh lapangan (pusat 52.5,34)", () => {
    const v = computeCameraView(
      { ...DEFAULT_CAMERA_SETTINGS, mode: "broadcast" },
      { x: 60, y: 34 },
      { x: 60, y: 34, speed: 0 },
      1050,
      680,
    );
    expect(v.centerX).toBe(52.5);
    expect(v.centerY).toBe(34);
    expect(v.scale).toBeCloseTo(Math.min(1050 / 105, 680 / 68), 5);
  });

  it("player follow berpusat di pemain yang dikontrol dan lebih zoom", () => {
    const b = computeCameraView(
      { ...DEFAULT_CAMERA_SETTINGS, mode: "broadcast" },
      { x: 80, y: 20 },
      { x: 80, y: 20, speed: 0 },
      1050,
      680,
    );
    const f = computeCameraView(
      { ...DEFAULT_CAMERA_SETTINGS, mode: "player" },
      { x: 80, y: 20 },
      { x: 80, y: 20, speed: 0 },
      1050,
      680,
    );
    expect(f.scale).toBeGreaterThan(b.scale);
    expect(f.centerX).toBeCloseTo(80, 5);
    expect(f.centerY).toBeCloseTo(20, 5);
  });

  it("custom memakai zoom pengaturan", () => {
    const v = computeCameraView(
      { mode: "custom", zoom: 2.5, sensitivity: 0.5 },
      { x: 50, y: 34 },
      { x: 50, y: 34, speed: 0 },
      1050,
      680,
    );
    expect(v.scale).toBeCloseTo(Math.min(1050 / 105, 680 / 68) * 2.5, 5);
  });
});

describe("pemain yang dikontrol", () => {
  it("saat home menguasai bola → pembawa bola", () => {
    expect(deriveControlledPlayer(fakeState(), null)).toBe("h9");
  });

  it("saat bertahan tanpa riwayat → home non-GK terdekat bola", () => {
    const s = fakeState({
      ball: { x: 70, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "a4" },
      possession: 1,
    });
    expect(deriveControlledPlayer(s, null)).toBe("h9");
  });

  it("switch bertahan mempertahankan pemain yang dipilih", () => {
    const s = fakeState({
      ball: { x: 70, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "a4" },
      possession: 1,
    });
    expect(deriveControlledPlayer(s, "h5")).toBe("h5");
  });

  it("nextSwitchTarget = rekan terdekat bola selain pemain aktif", () => {
    const s = fakeState({
      ball: { x: 70, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "a4" },
      possession: 1,
    });
    expect(nextSwitchTarget(s, "h9")).toBe("h5");
  });

  it("isHomeAttacking benar untuk kedua tim", () => {
    expect(isHomeAttacking(fakeState())).toBe(true);
    const s = fakeState({
      ball: { x: 70, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "a4" },
      possession: 1,
    });
    expect(isHomeAttacking(s)).toBe(false);
  });

  it("garis offside = bek kedua dari belakang tim bertahan", () => {
    // Home menyerang +x; bek lawan di x=80 dan x=78, kiper 103 → garis 80.
    expect(offsideLine(fakeState(), 0, 1)).toBe(80);
  });
});

describe("buildDirectInput", () => {
  it("menggabungkan gerak + edge sekali tekan", () => {
    const d = buildDirectInput({
      moveX: 1,
      moveY: -0.5,
      sprint: true,
      edges: new Set(["shoot", "switch"]),
    });
    // Vektor (1, -0.5) bermagnitudo > 1 → dinormalisasi ke panjang 1.
    expect(d.moveX).toBeCloseTo(1 / Math.hypot(1, 0.5), 5);
    expect(d.moveY).toBeCloseTo(-0.5 / Math.hypot(1, 0.5), 5);
    expect(d.shoot).toBe(true);
    expect(d.switch).toBe(true);
    expect(d.pass).toBeUndefined();
  });

  it("menormalisasi vektor gerak > 1", () => {
    const d = buildDirectInput({
      moveX: 1,
      moveY: 1,
      sprint: false,
      edges: new Set(),
    });
    expect(Math.hypot(d.moveX, d.moveY)).toBeCloseTo(1, 5);
  });
});
