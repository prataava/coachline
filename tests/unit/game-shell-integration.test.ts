// Unit test INTEGRATE-A — Settings grafis game-wide (F3):
// sanitize/load/save graphics-settings + kelas density + page size.
// Murni kecuali localStorage (jsdom) untuk round-trip save/load.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GAME_GRAPHICS,
  GAME_GRAPHICS_STORAGE_KEY,
  densityPageSize,
  loadGameGraphicsSettings,
  sanitizeGameGraphics,
  saveGameGraphicsSettings,
  uiDensityClass,
} from "../../src/lib/game/graphics-settings";
import { isGameRoute } from "../../src/components/NavGate";

describe("F3 — sanitizeGameGraphics", () => {
  it("default utuh bila input kosong", () => {
    expect(sanitizeGameGraphics(null)).toEqual(DEFAULT_GAME_GRAPHICS);
    expect(sanitizeGameGraphics({})).toEqual(DEFAULT_GAME_GRAPHICS);
  });

  it("menolak nilai di luar daftar, memakai default", () => {
    const s = sanitizeGameGraphics({
      quality: "extreme" as never,
      qualityMode: "turbo" as never,
      uiDensity: "mega" as never,
      renderResolution: 5,
      crowdDensity: -1,
      targetFps: 999,
    });
    expect(s.quality).toBe(DEFAULT_GAME_GRAPHICS.quality);
    expect(s.qualityMode).toBe(DEFAULT_GAME_GRAPHICS.qualityMode);
    expect(s.uiDensity).toBe(DEFAULT_GAME_GRAPHICS.uiDensity);
    expect(s.renderResolution).toBe(1);
    expect(s.crowdDensity).toBe(0);
    expect(s.targetFps).toBe(120);
  });

  it("menerima nilai valid apa adanya", () => {
    const s = sanitizeGameGraphics({
      quality: "ultra",
      qualityMode: "auto",
      uiDensity: "compact",
      renderResolution: 0.75,
    });
    expect(s.quality).toBe("ultra");
    expect(s.qualityMode).toBe("auto");
    expect(s.uiDensity).toBe("compact");
    expect(s.renderResolution).toBe(0.75);
  });
});

describe("F3 — uiDensityClass / densityPageSize benar-benar mengubah density", () => {
  it("tiga density → tiga kelas berbeda", () => {
    expect(uiDensityClass("compact")).toBe("cl-density-compact");
    expect(uiDensityClass("standard")).toBe("cl-density-standard");
    expect(uiDensityClass("expanded")).toBe("cl-density-expanded");
  });

  it("compact merender setengah baris daftar dibanding standard", () => {
    expect(densityPageSize("compact", 60)).toBe(30);
    expect(densityPageSize("standard", 60)).toBe(60);
    expect(densityPageSize("expanded", 60)).toBe(60);
  });
});

describe("F3 — save/load round-trip (localStorage)", () => {
  it("menyimpan density + kualitas lalu terbaca kembali", () => {
    window.localStorage.removeItem(GAME_GRAPHICS_STORAGE_KEY);
    const saved = saveGameGraphicsSettings({
      ...DEFAULT_GAME_GRAPHICS,
      quality: "low",
      qualityMode: "low",
      uiDensity: "expanded",
    });
    expect(saved.uiDensity).toBe("expanded");
    expect(loadGameGraphicsSettings().uiDensity).toBe("expanded");
    expect(loadGameGraphicsSettings().qualityMode).toBe("low");
    // Key stadion 3D ikut tersinkron (satu arah game-wide -> stadion).
    expect(window.localStorage.getItem("coachline:graphics")).toContain(
      '"low"',
    );
  });
});

describe("F2 — isGameRoute (NavGate, struktural)", () => {
  it("rute game + ?shell=1 menyembunyikan Nav; rute legacy langsung tidak", () => {
    expect(isGameRoute("/", false)).toBe(true);
    expect(isGameRoute("/game/career", false)).toBe(true);
    expect(isGameRoute("/game/career/hub", false)).toBe(true);
    expect(isGameRoute("/players", true)).toBe(true);
    expect(isGameRoute("/squad", true)).toBe(true);
    expect(isGameRoute("/players", false)).toBe(false);
    expect(isGameRoute("/squad", false)).toBe(false);
    expect(isGameRoute("/play", false)).toBe(false);
    expect(isGameRoute(null, false)).toBe(false);
  });
});
