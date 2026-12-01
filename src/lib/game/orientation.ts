// COACHLINE — Logika OrientationGate (murni, bisa diuji tanpa browser).
// Screen Orientation API (screen.orientation.lock) hanya tersedia di
// sebagian browser (terutama Android Chrome) dan butuh fullscreen /
// interaksi pengguna; di iOS Safari + desktop umumnya tidak ada.
// Karena itu keputusan "tampilkan instruksi rotasi?" dipisah dari
// pemanggilan API-nya agar bisa diuji.
//
// LANDSCAPE DIPAKSA (FM VIDEO REBUILD, Gelombang B1-A): portrait
// SELALU menampilkan instruksi rotasi — TIDAK ADA lagi tombol
// "Lanjutkan dalam Portrait" / dismiss per-sesi. Dismiss itu dulu
// membiarkan pengguna bermain dalam portrait yang rusak (layout game
// landscape-first terpotong). Satu-satunya jalan keluar dari gate
// adalah memutar perangkat (atau, di desktop, melebarkan jendela
// sampai landscape) — begitu viewport landscape, gate hilang sendiri
// lewat listener resize/orientationchange.

export type OrientationLockOutcome = "not-attempted" | "succeeded" | "failed";

export interface OrientationGateInput {
  /** true bila viewport sedang landscape (lebar > tinggi). */
  isLandscape: boolean;
  /** true bila screen.orientation.lock tersedia di browser ini. */
  lockSupported: boolean;
  /** Hasil percobaan lock terakhir (bila pernah dicoba). */
  lockOutcome: OrientationLockOutcome;
}

export type OrientationGateDecision =
  | "ok"
  | "try-lock"
  | "show-rotate-prompt";

/**
 * Keputusan gate:
 * - landscape → ok.
 * - portrait + lock tersedia + belum dicoba → coba lock dulu.
 * - portrait + lock berhasil → ok (layar akan berputar sendiri).
 * - portrait + lock gagal / tak didukung → tampilkan instruksi rotasi.
 *   Instruksi ini TIDAK bisa di-dismiss: tidak ada jalan masuk ke
 *   game dalam portrait.
 */
export function decideOrientationGate(input: OrientationGateInput): OrientationGateDecision {
  if (input.isLandscape) return "ok";
  if (!input.lockSupported) return "show-rotate-prompt";
  if (input.lockOutcome === "not-attempted") return "try-lock";
  if (input.lockOutcome === "succeeded") return "ok";
  return "show-rotate-prompt";
}

/** Apakah browser ini punya Screen Orientation API lock? (guarded). */
export function isOrientationLockSupported(): boolean {
  if (typeof window === "undefined" || typeof screen === "undefined") return false;
  const orientation = screen.orientation as
    | (ScreenOrientation & { lock?: unknown })
    | undefined;
  return typeof orientation?.lock === "function";
}

// NOTE: lib.dom TS di proyek ini tidak mendeklarasikan
// ScreenOrientation.lock (hanya unlock), jadi lock diakses lewat cast
// lokal yang guarded — bukan lewat `any` global.
type ScreenOrientationWithLock = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

/**
 * Coba kunci orientasi ke landscape. Mengembalikan true bila lock
 * berhasil; false bila API tak tersedia / ditolak browser (bukan error).
 */
export async function tryLockLandscape(): Promise<boolean> {
  if (typeof window === "undefined" || typeof screen === "undefined") return false;
  const orientation = screen.orientation as ScreenOrientationWithLock | undefined;
  const lock = orientation?.lock;
  if (typeof lock !== "function" || !orientation) return false;
  try {
    await lock.call(orientation, "landscape");
    return true;
  } catch {
    return false;
  }
}

/** Apakah viewport saat ini landscape? (guarded, SSR-safe). */
export function isLandscapeViewport(): boolean {
  if (typeof window === "undefined") return true;
  return window.innerWidth > window.innerHeight;
}
