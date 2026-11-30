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
 * Layar awal saat aplikasi dibuka: intro untuk pengguna baru,
 * layar terakhir yang dipersist untuk pengguna lama (kecuali layar
 * daun → menu).
 *
 * Aturan ini menyeimbangkan dua kebutuhan: "Back to Title" HARUS
 * mendarat di main menu (tombol itu menghapus layar tersimpan dulu —
 * lihat GameLegacyWrapper), sementara reload biasa di tengah karier
 * (mis. hub) kembali ke tempat pengguna berada. Boot yang selalu ke
 * menu akan mematahkan (e) — reload di hub harus kembali ke hub.
 */
export function resolveInitialScreen(): GameScreen {
  if (shouldShowIntro()) return "intro";
  const saved = loadPersistedScreen();
  if (saved && !NON_RESTORABLE_SCREENS.includes(saved)) return saved;
  return "menu";
}

export function resolveInitialState(): ScreenState {
  return createInitialState(resolveInitialScreen());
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
    return next;
  }
  const parent = parentScreen(state.current);
  if (parent === null) return state;
  const next: ScreenState = { current: parent, history: [] };
  persistScreen(parent);
  return next;
}
