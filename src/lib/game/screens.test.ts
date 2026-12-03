// COACHLINE Phase 3 — unit test screen state machine (INTRO-MENU).
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  canGoBack,
  clearPersistedScreen,
  createInitialState,
  getPageLoadKind,
  goBack,
  hasSeenIntro,
  INTRO_SEEN_KEY,
  loadPersistedScreen,
  markIntroSeen,
  navigate,
  parentScreen,
  persistScreen,
  resolveInitialScreen,
  resolveInitialState,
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

  it("goBack dari load kembali ke menu (audit live 3 Des 2026 — klik Kembali Load Game)", () => {
    // Parent load = menu; klik pertama HARUS sudah kembali, bukan
    // tanpa reaksi.
    expect(goBack(createInitialState("load")).current).toBe("menu");
    const fromMenu = navigate(createInitialState("menu"), "load");
    expect(goBack(fromMenu).current).toBe("menu");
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

describe("resolveInitialScreen: navigasi baru vs reload (B1-A)", () => {
  // Stub Navigation Timing: jsdom mengembalikan [] (unknown) secara
  // default — perilaku lama (pulihkan) dipertahankan di sana.
  const originalGetEntriesByType = window.performance.getEntriesByType.bind(
    window.performance,
  );
  let restore: (() => void) | null = null;

  function stubNavigationType(type: string | null) {
    Object.defineProperty(window.performance, "getEntriesByType", {
      value: () => (type === null ? [] : [{ type }]),
      configurable: true,
    });
    restore = () => {
      Object.defineProperty(window.performance, "getEntriesByType", {
        value: originalGetEntriesByType,
        configurable: true,
      });
    };
  }

  afterEach(() => {
    restore?.();
    restore = null;
  });

  it("tanpa entri navigasi (jsdom) → unknown → pulihkan layar terakhir", () => {
    markIntroSeen();
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "career-hub");
    expect(getPageLoadKind()).toBe("unknown");
    expect(resolveInitialScreen()).toBe("career-hub");
  });

  it("navigasi BARU ke / (klik 'Menu Utama') → menu + simpanan layar dihapus", () => {
    markIntroSeen();
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "legends");
    stubNavigationType("navigate");
    expect(getPageLoadKind()).toBe("navigate");
    expect(resolveInitialScreen()).toBe("menu");
    // Simpanan dihapus: reload berikutnya tidak membangkitkan Legends lagi.
    expect(window.localStorage.getItem(SCREEN_STORAGE_KEY)).toBe(null);
  });

  it("reload → pulihkan layar terakhir (hub tetap kembali ke hub)", () => {
    markIntroSeen();
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "career-hub");
    stubNavigationType("reload");
    expect(resolveInitialScreen()).toBe("career-hub");
  });

  it("back/forward browser → pulihkan layar terakhir", () => {
    markIntroSeen();
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "modes");
    stubNavigationType("back_forward");
    expect(resolveInitialScreen()).toBe("modes");
  });
});

describe("resolveInitialState: remount lunak vs pemuatan segar (FIX-4)", () => {
  // Remount lunak = GameScreen di-mount ulang setelah navigasi
  // client-side (browser-back dari rute legacy / <Link href="/">) —
  // dokumen TIDAK dimuat ulang, jadi Navigation Timing masih berisi
  // jenis pemuatan dokumen ASLI. Tes-tes ini men-stub jenis itu ke
  // "navigate": tanpa jejak state live, resolveInitialScreen akan
  // mengembalikan menu (aturan B1-A); DENGAN jejak state live yang
  // cocok, resolveInitialState harus memulihkan layar live.
  const originalGetEntriesByType = window.performance.getEntriesByType.bind(
    window.performance,
  );
  let restore: (() => void) | null = null;

  function stubNavigationType(type: string | null) {
    Object.defineProperty(window.performance, "getEntriesByType", {
      value: () => (type === null ? [] : [{ type }]),
      configurable: true,
    });
    restore = () => {
      Object.defineProperty(window.performance, "getEntriesByType", {
        value: originalGetEntriesByType,
        configurable: true,
      });
    };
  }

  afterEach(() => {
    restore?.();
    restore = null;
  });

  it("remount lunak ke hub → pulihkan hub walau pemuatan dokumen 'navigate'", () => {
    markIntroSeen();
    // Shell mencapai hub di dokumen ini (jejak state live).
    navigate(createInitialState("menu"), "career-hub");
    expect(loadPersistedScreen()).toBe("career-hub");
    stubNavigationType("navigate");
    // Aturan B1-A saja (resolveInitialScreen) akan mengembalikan
    // "menu" di sini — dibuktikan blok describe di atas. Remount
    // lunak harus memulihkan hub.
    expect(resolveInitialState().current).toBe("career-hub");
  });

  it("remount lunak mempertahankan history tombol back", () => {
    markIntroSeen();
    let s = navigate(createInitialState("menu"), "modes");
    s = navigate(s, "career-hub");
    expect(s.history).toEqual(["menu", "modes"]);
    stubNavigationType("navigate");
    const restored = resolveInitialState();
    expect(restored.current).toBe("career-hub");
    expect(restored.history).toEqual(["menu", "modes"]);
    // goBack dari state pulihan kembali ke modes (bukan menu).
    expect(goBack(restored).current).toBe("modes");
  });

  it("persist dihapus (Back to Title) → menu walau shell pernah boot", () => {
    markIntroSeen();
    navigate(createInitialState("menu"), "career-hub");
    clearPersistedScreen();
    stubNavigationType("navigate");
    expect(resolveInitialState().current).toBe("menu");
  });

  it("layar live ≠ layar tersimpan → aturan B1-A berlaku (menu)", () => {
    markIntroSeen();
    // Jejak live: modes. Simpanan: career-hub (tidak cocok).
    navigate(createInitialState("menu"), "modes");
    window.localStorage.setItem(SCREEN_STORAGE_KEY, "career-hub");
    stubNavigationType("navigate");
    expect(resolveInitialState().current).toBe("menu");
  });

  it("layar daun (settings) tidak dipulihkan saat remount", () => {
    markIntroSeen();
    navigate(createInitialState("menu"), "settings");
    stubNavigationType("navigate");
    expect(resolveInitialState().current).toBe("menu");
  });
});
