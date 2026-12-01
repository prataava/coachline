// COACHLINE Phase 3 — Screen state machine (INTRO-MENU).
// Navigasi berbasis layar (screen-based), BUKAN URL: root "/" adalah
// game entry (intro → main menu → mode selector → layar game).
// Route Next.js lama (/play, /career, ...) TETAP ada dan diakses dari
// shell sebagai layar "legacy" — file ini tidak menyentuh routing URL.
//
// Fungsi-fungsi di sini murni (pure) agar bisa diuji tanpa DOM,
// kecuali helper storage yang di-guard typeof window (aman di server).

export type GameScreen =
  | "intro"
  | "title"
  | "menu"
  | "modes"
  | "career-wizard"
  | "career-hub"
  | "dressing-room"
  | "quickplay"
  | "player-career"
  | "myclub"
  | "online"
  | "challenge"
  | "training"
  | "watch"
  | "legends"
  | "settings"
  | "profile"
  | "load"
  | "legacy";

export const ALL_SCREENS: readonly GameScreen[] = [
  "intro",
  "title",
  "menu",
  "modes",
  "career-wizard",
  "career-hub",
  "dressing-room",
  "quickplay",
  "player-career",
  "myclub",
  "online",
  "challenge",
  "training",
  "watch",
  "legends",
  "settings",
  "profile",
  "load",
  "legacy",
] as const;

export function isGameScreen(value: unknown): value is GameScreen {
  return (
    typeof value === "string" &&
    (ALL_SCREENS as readonly string[]).includes(value)
  );
}

export interface ScreenState {
  current: GameScreen;
  /** Stack layar sebelumnya; back = pop. Intro tidak pernah masuk stack. */
  history: GameScreen[];
}

export const SCREEN_STORAGE_KEY = "coachline:game:screen";
export const INTRO_SEEN_KEY = "coachline:game:seen-intro";

/** Layar induk tiap layar — fallback "back" bila history kosong. */
export const PARENT_SCREEN: Record<GameScreen, GameScreen | null> = {
  intro: null,
  title: null,
  menu: "title",
  modes: "menu",
  "career-wizard": "modes",
  "career-hub": "menu",
  "dressing-room": "career-hub",
  quickplay: "modes",
  "player-career": "modes",
  myclub: "modes",
  online: "modes",
  challenge: "modes",
  training: "modes",
  watch: "modes",
  legends: "modes",
  settings: "menu",
  profile: "menu",
  load: "menu",
  legacy: "menu",
};

export function parentScreen(screen: GameScreen): GameScreen | null {
  return PARENT_SCREEN[screen];
}

export function createInitialState(current: GameScreen): ScreenState {
  return { current, history: [] };
}

/* ------------------------- storage (guarded) ------------------------- */

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh / tidak tersedia: abaikan, jangan crash game.
  }
}

export function hasSeenIntro(): boolean {
  return readStorage(INTRO_SEEN_KEY) === "1";
}

export function markIntroSeen(): void {
  writeStorage(INTRO_SEEN_KEY, "1");
}

/** Apakah intro harus ditampilkan untuk pengguna ini (belum pernah lihat). */
export function shouldShowIntro(): boolean {
  return !hasSeenIntro();
}

export function loadPersistedScreen(): GameScreen | null {
  const raw = readStorage(SCREEN_STORAGE_KEY);
  if (!raw) return null;
  // Intro tidak pernah dipersist — bila ada nilai usang, abaikan.
  if (raw === "intro") return null;
  return isGameScreen(raw) ? raw : null;
}

/**
 * Persist layar terakhir (kecuali intro). Dipanggil setiap transisi;
 * intro sengaja tidak disimpan supaya pengguna lama tidak terjebak
 * di intro saat kembali.
 */
export function persistScreen(screen: GameScreen): void {
  if (screen === "intro") return;
  writeStorage(SCREEN_STORAGE_KEY, screen);
}

/** Hapus layar terakhir yang dipersist (dipakai "Back to Title": kembali
 *  ke menu utama, bukan ke layar terakhir). */
export function clearPersistedScreen(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SCREEN_STORAGE_KEY);
  } catch {
    // localStorage tak tersedia: abaikan.
  }
}

/**
 * Layar yang TIDAK dipulihkan saat boot — kembali ke menu. Ini layar
 * daun dari menu (settings/profile/load): mendarat di sana setelah
 * reload membingungkan (tak ada konteks game yang dilanjutkan).
 * "title" tidak ada di sini — ia me-render MainMenu yang sama dengan
 * "menu", jadi memulihkannya tetap mendarat di main menu.
 */
export const NON_RESTORABLE_SCREENS: readonly GameScreen[] = [
  "settings",
  "profile",
  "load",
];

/**
 * Jenis pemuatan halaman ini (Navigation Timing API) — dipakai untuk
 * membedakan "pengguna mengklik tautan ke /" dari "pengguna me-reload".
 *
 * - "navigate": pemuatan baru lewat tautan/URL — mis. tombol
 *   "← Menu Utama" di layar game (Legends, Online, Quick Play, ...)
 *   yang berupa `<a href="/">` dan memuat ulang halaman penuh.
 * - "reload" / "back_forward": F5 / tombol reload / back browser.
 * - "unknown": API tak tersedia (jsdom, browser lama) — diperlakukan
 *   seperti reload supaya perilaku lama (pulihkan layar terakhir)
 *   tetap berlaku.
 *
 * BUG YANG DIPERBAIKI (B1-A, audit Legends): "Menu Utama" dulu
 * memuat "/" lalu boot memulihkan layar Legends terakhir — pengguna
 * sempat melihat intro sekilas lalu terlempar kembali ke Legends.
 * Alternatif yang dipertimbangkan dan DITOLAK:
 *  (a) mengubah tiap tautan "Menu Utama" agar menghapus layar
 *      tersimpan dulu — tautan itu ada di file layar lain (bukan
 *      screens.ts) dan polanya sudah dipakai GameLegacyWrapper;
 *      perbaikan di sini memperbaiki SEMUA layar sekaligus.
 *  (b) selalu boot ke menu — mematahkan reload-di-hub-kembali-ke-hub.
 *  (c) membedakan lewat sessionStorage flag — flag harus ditulis
 *      pengklik tautan, kembali ke masalah (a).
 * Navigation Timing adalah satu-satunya sinyal yang bisa dibaca
 * murni dari screens.ts.
 */
export type PageLoadKind = "navigate" | "reload" | "back_forward" | "unknown";

export function getPageLoadKind(): PageLoadKind {
  if (typeof window === "undefined" || typeof performance === "undefined") {
    return "unknown";
  }
  try {
    const getEntries = performance.getEntriesByType;
    if (typeof getEntries !== "function") return "unknown";
    const entries = getEntries.call(
      performance,
      "navigation",
    ) as PerformanceNavigationTiming[];
    const type = entries?.[0]?.type;
    if (type === "navigate" || type === "reload" || type === "back_forward") {
      return type;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Layar awal saat aplikasi dibuka: intro untuk pengguna baru,
 * layar terakhir yang dipersist untuk pengguna lama (kecuali layar
 * daun → menu).
 *
 * Aturan ini menyeimbangkan dua kebutuhan: "Back to Title" HARUS
 * mendarat di main menu (tombol itu menghapus layar tersimpan dulu —
 * lihat GameLegacyWrapper), sementara reload biasa di tengah karier
 * (mis. hub) kembali ke tempat pengguna berada. Boot yang selalu ke
 * menu akan mematahkan (e) — reload di hub harus kembali ke hub.
 *
 * Pengecualian B1-A (bug "Menu Utama" Legends): pemuatan BARU ke "/"
 * (navigation type "navigate" — mis. klik tautan `<a href="/">`
 * "← Menu Utama" di layar game) berarti pengguna MEMINTA main menu,
 * jadi layar terakhir TIDAK dipulihkan dan simpanan layar dihapus —
 * kalau tidak, reload berikutnya akan membangkitkan lagi layar lama
 * itu. Resume hanya berlaku untuk reload / back-forward browser.
 * Konsekuensi yang disadari: membuka situs segar (ketik URL /
 * bookmark) setelah sesi sebelumnya juga mendarat di menu, bukan
 * melanjutkan layar terakhir — itu perilaku "masuk dari pintu depan"
 * yang konsisten dengan tombol "Menu Utama".
 */
export function resolveInitialScreen(): GameScreen {
  if (shouldShowIntro()) return "intro";
  const saved = loadPersistedScreen();
  if (!saved || NON_RESTORABLE_SCREENS.includes(saved)) return "menu";
  if (getPageLoadKind() === "navigate") {
    clearPersistedScreen();
    return "menu";
  }
  return saved;
}

/**
 * State layar terakhir yang BENAR-BENAR dicapai shell di dokumen ini
 * (diperbarui navigate()/goBack()). Modul ini hidup selama dokumen
 * hidup: soft navigation (router.push / browser-back) TIDAK me-reset
 * variabel ini, sedangkan full reload / buka tab baru me-resetnya —
 * tepat pembeda yang TIDAK bisa dibaca dari Navigation Timing.
 * Dipakai resolveInitialState() untuk membedakan "dokumen dimuat
 * segar" dari "shell di-mount ulang setelah navigasi lunak".
 */
let lastLiveState: ScreenState | null = null;

export function resolveInitialState(): ScreenState {
  // REMOUNT LUNAK (FIX-4, V2 §5): kembalinya browser (back/forward)
  // atau <Link href="/"> dari rute legacy ke "/" adalah navigasi
  // client-side — dokumen TIDAK dimuat ulang. Akibatnya
  // getPageLoadKind() masih mengembalikan jenis pemuatan dokumen ASLI
  // (mis. "navigate" dari page.goto / ketik URL) dan aturan B1-A
  // ("navigate" → menu) salah mengira pengguna meminta menu utama,
  // padahal ia baru saja menekan back dari Ruang Ganti / rute legacy.
  // Bila shell sudah boot di dokumen ini (lastLiveState terisi) DAN
  // layar yang dipersist masih sama dengan layar live terakhir
  // (tidak ada yang menghapusnya — "Back to Title" memanggil
  // clearPersistedScreen sehingga saved === null), kembalikan state
  // live itu apa adanya, termasuk history tombol back.
  const saved = loadPersistedScreen();
  if (
    lastLiveState !== null &&
    saved !== null &&
    saved === lastLiveState.current &&
    lastLiveState.current !== "intro" &&
    !NON_RESTORABLE_SCREENS.includes(lastLiveState.current)
  ) {
    return {
      current: lastLiveState.current,
      history: [...lastLiveState.history],
    };
  }
  const next = createInitialState(resolveInitialScreen());
  lastLiveState = next;
  return next;
}

/* ------------------------- transisi (pure) ------------------------- */

/**
 * Pindah ke layar tujuan. Layar saat ini masuk history (kecuali intro
 * dan kecuali layar tujuan sama dengan layar saat ini). Dengan
 * `replace: true`, history tidak bertambah (mis. intro → menu).
 */
export function navigate(
  state: ScreenState,
  to: GameScreen,
  opts?: { replace?: boolean },
): ScreenState {
  if (to === state.current) return state;
  const history =
    opts?.replace || state.current === "intro"
      ? state.history
      : [...state.history, state.current];
  const next: ScreenState = { current: to, history };
  persistScreen(to);
  // FIX-4: jejak state live dokumen ini (dipakai resolveInitialState
  // untuk membedakan remount lunak dari pemuatan segar).
  lastLiveState = next;
  return next;
}

/** Apakah tombol kembali punya tujuan (history ada atau ada induk). */
export function canGoBack(state: ScreenState): boolean {
  if (state.history.length > 0) return true;
  return parentScreen(state.current) !== null;
}

/**
 * Kembali satu langkah: pop history; bila kosong, pakai layar induk;
 * bila tidak ada induk (intro/title), tetap di layar saat ini.
 */
export function goBack(state: ScreenState): ScreenState {
  if (state.history.length > 0) {
    const history = [...state.history];
    const prev = history.pop() as GameScreen;
    const next: ScreenState = { current: prev, history };
    persistScreen(prev);
    // FIX-4: jejak state live dokumen ini (lihat navigate()).
    lastLiveState = next;
    return next;
  }
  const parent = parentScreen(state.current);
  if (parent === null) return state;
  const next: ScreenState = { current: parent, history: [] };
  persistScreen(parent);
  // FIX-4: jejak state live dokumen ini (lihat navigate()).
  lastLiveState = next;
  return next;
}
