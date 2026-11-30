// COACHLINE — Unit test: adaptive graphics AUTO + game-wide settings.
// Dijalankan eksplisit (di luar include vitest default):
//   npx vitest run tests/perf/game-graphics-settings.test.ts
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GRAPHICS,
  detectDeviceTier,
  getEffectiveSettings,
  resolveEffectiveQuality,
  resolveGraphics,
  sanitizeGraphics,
  type DeviceCapabilities,
} from "@/lib/graphics/settings";
import {
  DEFAULT_GAME_GRAPHICS,
  densityPageSize,
  loadGameGraphicsSettings,
  resolveGameGraphics,
  resolveGameQuality,
  sanitizeGameGraphics,
  saveGameGraphicsSettings,
  shouldReduceMotion,
  uiDensityClass,
  GAME_GRAPHICS_STORAGE_KEY,
} from "@/lib/game/graphics-settings";

const desktopKuat: DeviceCapabilities = {
  hardwareConcurrency: 8,
  deviceMemoryGB: 16,
  devicePixelRatio: 1,
  isMobile: false,
};
const ponselLemah: DeviceCapabilities = {
  hardwareConcurrency: 2,
  deviceMemoryGB: 2,
  devicePixelRatio: 2.5,
  isMobile: true,
};

describe("detectDeviceTier — AUTO konservatif", () => {
  it("desktop kuat -> ultra; ponsel lemah -> low; menengah -> medium", () => {
    expect(detectDeviceTier(desktopKuat)).toBe("ultra");
    expect(detectDeviceTier(ponselLemah)).toBe("low");
    expect(
      detectDeviceTier({ hardwareConcurrency: 4, deviceMemoryGB: 4, devicePixelRatio: 1, isMobile: false }),
    ).toBe("medium");
  });

  it("ponsel TIDAK pernah dapat ultra dari deteksi", () => {
    expect(
      detectDeviceTier({ hardwareConcurrency: 12, deviceMemoryGB: 16, devicePixelRatio: 3, isMobile: true }),
    ).not.toBe("ultra");
  });

  it("resolveEffectiveQuality: auto -> tier; eksplisit -> preset itu", () => {
    expect(resolveEffectiveQuality({ ...DEFAULT_GRAPHICS, qualityMode: "auto" }, desktopKuat)).toBe("ultra");
    expect(resolveEffectiveQuality({ ...DEFAULT_GRAPHICS, qualityMode: "auto" }, ponselLemah)).toBe("low");
    expect(resolveEffectiveQuality({ ...DEFAULT_GRAPHICS, qualityMode: "low" }, desktopKuat)).toBe("low");
    // Literal lama tanpa qualityMode = preset yang tertulis.
    expect(resolveEffectiveQuality({ ...DEFAULT_GRAPHICS, quality: "high", qualityMode: undefined }, desktopKuat)).toBe("high");
  });

  it("sanitize: pengaturan lama tanpa qualityMode memakai quality-nya", () => {
    const s = sanitizeGraphics({ quality: "low" });
    expect(s.qualityMode).toBe("low");
    expect(sanitizeGraphics(null).qualityMode).toBe("medium");
    expect(sanitizeGraphics({ qualityMode: "auto" }).qualityMode).toBe("auto");
  });

  it("animationQuality memangkas partikel cuaca; minimal = 0", () => {
    const full = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "high", animationQuality: "full" }, 1);
    const reduced = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "high", animationQuality: "reduced" }, 1);
    const minimal = resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "high", animationQuality: "minimal" }, 1);
    expect(full.weatherParticles).toBe(2500);
    expect(reduced.weatherParticles).toBe(1250);
    expect(minimal.weatherParticles).toBe(0);
  });

  it("shadowCasters: low/medium key-only, high/ultra all", () => {
    expect(resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "low" }, 1).shadowCasters).toBe("key-only");
    expect(resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "medium" }, 1).shadowCasters).toBe("key-only");
    expect(resolveGraphics({ ...DEFAULT_GRAPHICS, quality: "ultra" }, 1).shadowCasters).toBe("all");
  });

  it("getEffectiveSettings tidak mengubah settings asli", () => {
    const s = { ...DEFAULT_GRAPHICS, qualityMode: "auto" as const };
    const eff = getEffectiveSettings(s, desktopKuat);
    expect(eff.quality).toBe("ultra");
    expect(s.quality).toBe("medium");
  });
});

describe("game-wide graphics settings (coachline:game:graphics)", () => {
  it("sanitize: nilai rusak kembali ke default; density + resolusi di-clamp", () => {
    const s = sanitizeGameGraphics({
      uiDensity: "mega" as never,
      renderResolution: 5,
      crowdDensity: -2,
      targetFps: 999,
    });
    expect(s.uiDensity).toBe("standard");
    expect(s.renderResolution).toBe(1);
    expect(s.crowdDensity).toBe(0);
    expect(s.targetFps).toBe(120);
  });

  it("save/load round-trip di key baru + sinkron ke key stadion lama", () => {
    const saved = saveGameGraphicsSettings({
      ...DEFAULT_GAME_GRAPHICS,
      quality: "low",
      qualityMode: "low",
      uiDensity: "compact",
      renderResolution: 0.5,
    });
    expect(saved.uiDensity).toBe("compact");
    expect(loadGameGraphicsSettings().uiDensity).toBe("compact");
    expect(window.localStorage.getItem(GAME_GRAPHICS_STORAGE_KEY)).toContain("compact");
    // Sinkronisasi satu arah: key stadion lama ikut berubah.
    const legacy = JSON.parse(window.localStorage.getItem("coachline:graphics") ?? "{}") as Record<string, unknown>;
    expect(legacy.quality).toBe("low");
    expect(legacy.resolutionScale).toBe(0.5);
    saveGameGraphicsSettings({ ...DEFAULT_GAME_GRAPHICS });
  });

  it("resolveGameQuality + resolveGameGraphics konsisten dengan stadion", () => {
    const auto = resolveGameQuality({ ...DEFAULT_GAME_GRAPHICS, qualityMode: "auto" }, desktopKuat);
    expect(auto).toBe("ultra");
    const r = resolveGameGraphics({ ...DEFAULT_GAME_GRAPHICS, quality: "high", qualityMode: "high" }, 2);
    expect(r.crowdCount).toBe(6000);
    expect(r.pixelRatio).toBe(1.5);
  });

  it("shouldReduceMotion: minimal selalu; sistem dihormati bila diaktifkan", () => {
    expect(shouldReduceMotion({ ...DEFAULT_GAME_GRAPHICS, animationQuality: "minimal" }, false)).toBe(true);
    expect(shouldReduceMotion({ ...DEFAULT_GAME_GRAPHICS, animationQuality: "full" }, true)).toBe(true);
    expect(shouldReduceMotion({ ...DEFAULT_GAME_GRAPHICS, animationQuality: "full" }, false)).toBe(false);
    expect(
      shouldReduceMotion({ ...DEFAULT_GAME_GRAPHICS, animationQuality: "full", respectReducedMotion: false }, true),
    ).toBe(false);
  });

  it("uiDensityClass + densityPageSize", () => {
    expect(uiDensityClass("compact")).toBe("cl-density-compact");
    expect(uiDensityClass("expanded")).toBe("cl-density-expanded");
    expect(densityPageSize("compact", 60)).toBe(30);
    expect(densityPageSize("standard", 60)).toBe(60);
  });
});
