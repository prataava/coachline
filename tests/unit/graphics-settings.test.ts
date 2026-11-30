// COACHLINE — Unit test: graphics settings + adaptive + demo state.
import { describe, expect, it } from "vitest";
import {
  AdaptiveGraphics,
  DEFAULT_GRAPHICS,
  loadGraphicsSettings,
  resolveGraphics,
  sanitizeGraphics,
  saveGraphicsSettings,
  stepDownQuality,
  stepUpQuality,
} from "@/lib/graphics/settings";
import { getStadiumParams } from "@/lib/graphics/stadiums";
import { createDemoMatch } from "@/lib/graphics/demo";

describe("resolveGraphics — kualitas benar-benar mengubah beban render", () => {
  it("Low jauh lebih ringan dari Ultra", () => {
    const low = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "low" }, 2);
    const ultra = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "ultra" }, 2);
    expect(low.crowdCount).toBe(800);
    expect(ultra.crowdCount).toBe(12000);
    expect(low.shadowsEnabled).toBe(false);
    expect(low.shadowMapSize).toBe(0);
    expect(ultra.shadowsEnabled).toBe(true);
    expect(ultra.shadowMapSize).toBe(2048);
    expect(low.pixelRatio).toBe(1);
    expect(ultra.pixelRatio).toBe(2);
    expect(low.weatherParticles).toBeLessThan(ultra.weatherParticles);
    expect(low.antialias).toBe(false);
    expect(ultra.antialias).toBe(true);
  });

  it("Medium = target default: 2500 penonton, bayangan 1024", () => {
    const med = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "medium" }, 2);
    expect(med.crowdCount).toBe(2500);
    expect(med.shadowMapSize).toBe(1024);
    expect(med.pixelRatio).toBe(1.25);
  });

  it("crowdDensity + resolutionScale mengalikan beban", () => {
    const r = resolveGraphics(
      { ...DEFAULT_GRAPHICS, quality: "high", crowdDensity: 0.5, resolutionScale: 0.5 },
      2,
    );
    expect(r.crowdCount).toBe(3000);
    expect(r.pixelRatio).toBe(1);
  });

  it("shadows=false mematikan bayangan di kualitas apa pun", () => {
    const r = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "ultra", shadows: false }, 2);
    expect(r.shadowsEnabled).toBe(false);
    expect(r.shadowMapSize).toBe(0);
  });
});

describe("sanitizeGraphics + localStorage", () => {
  it("nilai rusak dikembalikan ke default", () => {
    const s = sanitizeGraphics({ quality: "extreme" as never, targetFps: 9999, crowdDensity: -1 });
    expect(s.quality).toBe("medium");
    expect(s.targetFps).toBe(120);
    expect(s.crowdDensity).toBe(0);
  });

  it("save/load round-trip", () => {
    const saved = saveGraphicsSettings({ ...DEFAULT_GRAPHICS, quality: "low", adaptive: false });
    expect(saved.quality).toBe("low");
    expect(loadGraphicsSettings().quality).toBe("low");
    saveGraphicsSettings({ ...DEFAULT_GRAPHICS });
    expect(loadGraphicsSettings().quality).toBe("medium");
  });
});

describe("AdaptiveGraphics", () => {
  it("turun kualitas bila fps rendah 3 detik", () => {
    const a = new AdaptiveGraphics(60, 3000, 15000);
    expect(a.update(45, 0, "high")).toBeNull();
    expect(a.update(45, 2000, "high")).toBeNull();
    expect(a.update(45, 3000, "high")).toBe("medium");
  });

  it("tidak turun dari Low; naik bila fps stabil tinggi 15 detik", () => {
    const a = new AdaptiveGraphics(60, 3000, 15000);
    expect(a.update(20, 5000, "low")).toBeNull();
    const b = new AdaptiveGraphics(60, 3000, 15000);
    expect(b.update(59, 0, "medium")).toBeNull();
    expect(b.update(59, 15000, "medium")).toBe("high");
  });

  it("stepDown/stepUp di ujung", () => {
    expect(stepDownQuality("low")).toBeNull();
    expect(stepUpQuality("ultra")).toBeNull();
    expect(stepDownQuality("ultra")).toBe("high");
  });
});

describe("getStadiumParams", () => {
  it("preset dikenal + stadion asing deterministik", () => {
    expect(getStadiumParams("Stadion Utama").capacity).toBe(60000);
    const a = getStadiumParams("Stadion Entah");
    const b = getStadiumParams("Stadion Entah");
    expect(a).toEqual(b);
    expect(a.capacity).toBeGreaterThan(10000);
  });
});

describe("createDemoMatch — demo sintetis", () => {
  it("22 pemain + bola mengikuti pembawa; gol menambah skor", () => {
    const demo = createDemoMatch();
    const s0 = demo.tick(0.1);
    expect(s0.players).toHaveLength(22);
    expect(s0.phase).toBe("playing");
    const s1 = demo.tick(0.1);
    expect(s1.clockSeconds).toBeGreaterThan(s0.clockSeconds);
    demo.injectGoal(0);
    const s2 = demo.getState();
    expect(s2.score).toEqual([1, 0]);
    expect(s2.events.some((e) => e.type === "goal")).toBe(true);
    demo.injectRed(1);
    expect(demo.getState().events.some((e) => e.type === "red")).toBe(true);
  });
});
