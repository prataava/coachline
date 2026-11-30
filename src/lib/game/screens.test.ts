// COACHLINE Phase 3 — unit test screen state machine (INTRO-MENU).
import { describe, expect, it, beforeEach } from "vitest";
import {
  canGoBack,
  createInitialState,
  goBack,
  hasSeenIntro,
  INTRO_SEEN_KEY,
  loadPersistedScreen,
  markIntroSeen,
  navigate,
  parentScreen,
  persistScreen,
  resolveInitialScreen,
  SCREEN_STORAGE_KEY,
  shouldShowIntro,
} from "./screens";

beforeEach(() => {
  window.localStorage.clear();
});

describe("navigate / goBack", () => {
  it("mendorong layar saat ini ke history dan pindah", () => {
    const s0 = createInitialState("menu");
    const s1 = navigate(s0, "modes");
    expect(s1.current).toBe("modes");
    expect(s1.history).toEqual(["menu"]);
    const s2 = navigate(s1, "career-wizard");
    expect(s2.history).toEqual(["menu", "modes"]);
  });

  it("navigasi ke layar yang sama adalah no-op", () => {
    const s0 = createInitialState("menu");
    expect(navigate(s0, "menu")).toBe(s0);
  });

  it("goBack pop history secara berurutan", () => {
    let s = createInitialState("menu");
    s = navigate(s, "modes");
    s = navigate(s, "career-wizard");
    s = goBack(s);
    expect(s.current).toBe("modes");
    s = goBack(s);
    expect(s.current).toBe("menu");
  });

  it("goBack dengan history kosong memakai layar induk", () => {
    const s = goBack(createInitialState("career-wizard"));
    expect(s.current).toBe("modes");
    const s2 = goBack(createInitialState("modes"));
    expect(s2.current).toBe("menu");
  });

  it("goBack di title/intro tetap (tidak ada induk)", () => {
    expect(goBack(createInitialState("title")).current).toBe("title");
    expect(goBack(createInitialState("intro")).current).toBe("intro");
  });

  it("replace tidak menambah history (intro -> menu)", () => {
    const s = navigate(createInitialState("intro"), "menu", {
      replace: true,
    });
    expect(s.current).toBe("menu");
    expect(s.history).toEqual([]);
  });

  it("intro tidak pernah masuk history", () => {
    const s = navigate(createInitialState("intro"), "menu");
    expect(s.history).toEqual([]);
  });

  it("canGoBack benar di tiap kondisi", () => {
    expect(canGoBack(createInitialState("title"))).toBe(false);
    expect(canGoBack(createInitialState("intro"))).toBe(false);
    expect(canGoBack(createInitialState("modes"))).toBe(true);
    expect(
      canGoBack(navigate(createInitialState("menu"), "modes")),
    ).toBe(true);
  });

  it("parentScreen konsisten dengan peta layar", () => {
    expect(parentScreen("career-wizard")).toBe("modes");
    expect(parentScreen("quickplay")).toBe("modes");
    expect(parentScreen("legends")).toBe("modes");
    expect(parentScreen("settings")).toBe("menu");
    expect(parentScreen("menu")).toBe("title");
    expect(parentScreen("title")).toBe(null);
  });

  it("legends terdaftar sebagai layar mode (INTEGRATE-A F3)", async () => {
    const { ALL_SCREENS, isGameScreen } = await import("./screens");
    expect(ALL_SCREENS).toContain("legends");
    expect(isGameScreen("legends")).toBe(true);
    expect(isGameScreen("bukan-layar")).toBe(false);
  });
});

describe("persist + intro auto-skip", () => {
  it("persist menyimpan layar terakhir, kecuali intro", () => {
    persistScreen("modes");
    expect(window.localStorage.getItem(SCREEN_STORAGE_KEY)).toBe("modes");
    persistScreen("intro");
    expect(window.localStorage.getItem(SCREEN_STORAGE_KEY)).toBe("modes");
  });

  it("loadPersistedScreen menolak nilai tidak dikenal dan intro", () => {
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "bukan-layar");
    expect(loadPersistedScreen()).toBe(null);
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "intro");
    expect(loadPersistedScreen()).toBe(null);
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "modes");
    expect(loadPersistedScreen()).toBe("modes");
  });

  it("navigate ikut mem-persist layar tujuan", () => {
    navigate(createInitialState("menu"), "modes");
    expect(window.localStorage.getItem(SCREEN_STORAGE_KEY)).toBe("modes");
  });

  it("pengguna baru -> intro; pengguna lama -> layar terakhir (kecuali layar daun -> menu)", () => {
    expect(shouldShowIntro()).toBe(true);
    expect(resolveInitialScreen()).toBe("intro");

    markIntroSeen();
    expect(hasSeenIntro()).toBe(true);
    expect(shouldShowIntro()).toBe(false);
    expect(resolveInitialScreen()).toBe("menu");

    // Layar terakhir dipulihkan saat boot (reload di hub kembali ke hub).
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "modes");
    expect(resolveInitialScreen()).toBe("modes");
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "career-hub");
    expect(resolveInitialScreen()).toBe("career-hub");

    // Layar daun (settings/profile/load) TIDAK dipulihkan — boot ke menu.
    for (const leaf of ["settings", "profile", "load"] as const) {
      window.localStorage.setItem(SCREEN_STORAGE_KEY, leaf);
      expect(resolveInitialScreen()).toBe("menu");
    }
  });

  it("markIntroSeen menulis key coachline:game:seen-intro", () => {
    markIntroSeen();
    expect(window.localStorage.getItem(INTRO_SEEN_KEY)).toBe("1");
  });
});
