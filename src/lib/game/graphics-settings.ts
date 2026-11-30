// COACHLINE — Pengaturan grafis game-wide (Phase 3 + Global DB Quality §14).
//
// Lapisan di atas src/lib/graphics/settings.ts (yang mengatur beban render
// stadion 3D). File ini menambahkan yang berlaku ke SELURUH game:
//   - animationQuality: animasi UI/non-esensial (full/reduced/minimal)
//   - uiDensity: kepadatan UI (compact/standard/expanded) — memengaruhi
//     jumlah elemen yang di-render per layar, bukan sekadar ukuran font
//   - renderResolution: skala resolusi render game (0.5–1, alias
//     resolutionScale dari settings 3D — satu nilai, dua nama)
//   - prefersReducedMotion: hormati preferensi sistem (media query)
// Disimpan di localStorage "coachline:game:graphics" — key BARU sesuai
// kontrak Phase 3 (coachline:game:*), TIDAK menimpa key lama
// "coachline:graphics" (pengaturan stadion 3D tetap di sana; kedua key
// disinkronkan satu arah: game-wide -> stadion).
//
// Murni model + persistensi + deteksi (tanpa DOM kecuali load/save) agar
// bisa diuji unit. Tidak mengubah engine, replay, atau AI.

import {
  ANIMATION_QUALITIES,
  DEFAULT_GRAPHICS,
  detectDeviceCapabilities,
  detectDeviceTier,
  getEffectiveSettings,
  loadGraphicsSettings,
  resolveGraphics,
  sanitizeGraphics,
  saveGraphicsSettings,
  type AnimationQuality,
  type DeviceCapabilities,
  type GraphicsQuality,
  type GraphicsQualityMode,
  type GraphicsSettings,
  type ResolvedGraphics,
} from "@/lib/graphics/settings";

export const GAME_GRAPHICS_STORAGE_KEY = "coachline:game:graphics";

/** Kepadatan UI: compact = lebih sedikit elemen per layar (daftar lebih
 *  pendek, panel diciutkan) — membantu perangkat lemah & layar kecil;
 *  expanded = lapang, untuk layar besar. */
export type UiDensity = "compact" | "standard" | "expanded";

export const UI_DENSITIES: UiDensity[] = ["compact", "standard", "expanded"];

export interface GameGraphicsSettings {
  /** Kualitas render game-wide (diteruskan ke pengaturan stadion 3D). */
  quality: GraphicsQuality;
  /** "auto" = baca kemampuan perangkat; preset = pakai apa adanya. */
  qualityMode: GraphicsQualityMode;
  /** Animasi UI + non-esensial (selebrasi, cuaca, transisi berat). */
  animationQuality: AnimationQuality;
  /** Kepadatan UI game-wide. */
  uiDensity: UiDensity;
  /** Skala resolusi render (0.5–1). 1 = resolusi penuh. */
  renderResolution: number;
  /** Bayangan dinamis (stadion 3D). */
  shadows: boolean;
  /** Pengali jumlah penonton (0–1). */
  crowdDensity: number;
  /** Hormati prefers-reduced-motion sistem (default true). */
  respectReducedMotion: boolean;
  /** Turunkan kualitas otomatis bila fps di bawah target. */
  adaptive: boolean;
  /** FPS target adaptive. */
  targetFps: number;
}

export const DEFAULT_GAME_GRAPHICS: GameGraphicsSettings = {
  quality: "medium",
  // Sama seperti pengaturan stadion: default preset eksplisit Medium;
  // AUTO opt-in (lihat DEFAULT_GRAPHICS).
  qualityMode: "medium",
  animationQuality: "full",
  uiDensity: "standard",
  renderResolution: 1,
  shadows: true,
  crowdDensity: 1,
  respectReducedMotion: true,
  adaptive: true,
  targetFps: 60,
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function isUiDensity(v: unknown): v is UiDensity {
  return typeof v === "string" && (UI_DENSITIES as string[]).includes(v);
}

function isQualityMode(v: unknown): v is GraphicsQualityMode {
  return v === "auto" || (typeof v === "string" && ["low", "medium", "high", "ultra"].includes(v));
}

export function sanitizeGameGraphics(
  raw: Partial<GameGraphicsSettings> | null | undefined,
): GameGraphicsSettings {
  const r = raw ?? {};
  const quality: GraphicsQuality =
    typeof r.quality === "string" && ["low", "medium", "high", "ultra"].includes(r.quality)
      ? (r.quality as GraphicsQuality)
      : DEFAULT_GAME_GRAPHICS.quality;
  return {
    quality,
    qualityMode: isQualityMode(r.qualityMode)
      ? r.qualityMode
      : typeof r.quality === "string" && ["low", "medium", "high", "ultra"].includes(r.quality)
        ? (r.quality as GraphicsQuality)
        : DEFAULT_GAME_GRAPHICS.qualityMode,
    animationQuality:
      typeof r.animationQuality === "string" &&
      (ANIMATION_QUALITIES as string[]).includes(r.animationQuality)
        ? (r.animationQuality as AnimationQuality)
        : DEFAULT_GAME_GRAPHICS.animationQuality,
    uiDensity: isUiDensity(r.uiDensity) ? r.uiDensity : DEFAULT_GAME_GRAPHICS.uiDensity,
    renderResolution:
      typeof r.renderResolution === "number" && Number.isFinite(r.renderResolution)
        ? clamp(r.renderResolution, 0.5, 1)
        : DEFAULT_GAME_GRAPHICS.renderResolution,
    shadows: typeof r.shadows === "boolean" ? r.shadows : DEFAULT_GAME_GRAPHICS.shadows,
    crowdDensity:
      typeof r.crowdDensity === "number" && Number.isFinite(r.crowdDensity)
        ? clamp(r.crowdDensity, 0, 1)
        : DEFAULT_GAME_GRAPHICS.crowdDensity,
    respectReducedMotion:
      typeof r.respectReducedMotion === "boolean"
        ? r.respectReducedMotion
        : DEFAULT_GAME_GRAPHICS.respectReducedMotion,
    adaptive: typeof r.adaptive === "boolean" ? r.adaptive : DEFAULT_GAME_GRAPHICS.adaptive,
    targetFps:
      typeof r.targetFps === "number" && Number.isFinite(r.targetFps)
        ? clamp(Math.round(r.targetFps), 30, 120)
        : DEFAULT_GAME_GRAPHICS.targetFps,
  };
}

export function loadGameGraphicsSettings(): GameGraphicsSettings {
  if (typeof window === "undefined") return { ...DEFAULT_GAME_GRAPHICS };
  try {
    const raw = window.localStorage.getItem(GAME_GRAPHICS_STORAGE_KEY);
    if (raw) return sanitizeGameGraphics(JSON.parse(raw) as Partial<GameGraphicsSettings>);
  } catch {
    // localStorage rusak: jangan crash game.
  }
  // Belum ada pengaturan game-wide: turunkan dari pengaturan stadion 3D
  // yang sudah ada (bila pengguna sudah mengubahnya dari default Phase 2).
  try {
    const legacy = loadGraphicsSettings();
    const changed =
      legacy.quality !== DEFAULT_GRAPHICS.quality ||
      legacy.qualityMode !== DEFAULT_GRAPHICS.qualityMode ||
      legacy.animationQuality !== DEFAULT_GRAPHICS.animationQuality ||
      legacy.shadows !== DEFAULT_GRAPHICS.shadows ||
      legacy.crowdDensity !== DEFAULT_GRAPHICS.crowdDensity ||
      legacy.adaptive !== DEFAULT_GRAPHICS.adaptive ||
      legacy.targetFps !== DEFAULT_GRAPHICS.targetFps ||
      legacy.resolutionScale !== DEFAULT_GRAPHICS.resolutionScale;
    if (changed) {
      return sanitizeGameGraphics({
        quality: legacy.quality,
        qualityMode: legacy.qualityMode ?? legacy.quality,
        animationQuality: legacy.animationQuality,
        shadows: legacy.shadows,
        crowdDensity: legacy.crowdDensity,
        adaptive: legacy.adaptive,
        targetFps: legacy.targetFps,
        renderResolution: legacy.resolutionScale,
      });
    }
  } catch {
    // Abaikan — pakai default.
  }
  return { ...DEFAULT_GAME_GRAPHICS };
}

export function saveGameGraphicsSettings(s: GameGraphicsSettings): GameGraphicsSettings {
  const clean = sanitizeGameGraphics(s);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GAME_GRAPHICS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // localStorage penuh: abaikan, jangan crash game.
    }
  }
  // Sinkronkan satu arah ke pengaturan stadion 3D (key lama) agar
  // StadiumScene yang membaca key itu ikut berubah — tanpa restart.
  try {
    const base: GraphicsSettings = sanitizeGraphics({
      ...loadGraphicsSettings(),
      quality: clean.quality,
      qualityMode: clean.qualityMode,
      animationQuality: clean.animationQuality,
      shadows: clean.shadows,
      crowdDensity: clean.crowdDensity,
      adaptive: clean.adaptive,
      targetFps: clean.targetFps,
      resolutionScale: clean.renderResolution,
    });
    saveGraphicsSettings(base);
  } catch {
    // Sinkronisasi gagal: pengaturan game-wide tetap tersimpan di atas.
  }
  return clean;
}

/** Kualitas efektif game-wide (AUTO -> deteksi perangkat). */
export function resolveGameQuality(
  settings: GameGraphicsSettings,
  caps?: DeviceCapabilities | null,
): GraphicsQuality {
  if (settings.qualityMode !== "auto") return settings.qualityMode;
  const c = caps ?? detectDeviceCapabilities();
  return c ? detectDeviceTier(c) : "medium";
}

/** Terjemahkan pengaturan game-wide menjadi beban render 3D konkret
 *  (dipakai StadiumScene / probe). */
export function resolveGameGraphics(
  settings: GameGraphicsSettings,
  devicePixelRatio = 1,
  caps?: DeviceCapabilities | null,
): ResolvedGraphics {
  const base: GraphicsSettings = getEffectiveSettings(
    sanitizeGraphics({
      quality: settings.quality,
      qualityMode: settings.qualityMode,
      animationQuality: settings.animationQuality,
      shadows: settings.shadows,
      crowdDensity: settings.crowdDensity,
      adaptive: settings.adaptive,
      targetFps: settings.targetFps,
      resolutionScale: settings.renderResolution,
    }),
    caps,
  );
  return resolveGraphics(base, devicePixelRatio);
}

/** Kelas CSS kepadatan UI — dipakai shell game untuk mengatur density
 *  tanpa mengubah komponen satu per satu. */
export function uiDensityClass(density: UiDensity): string {
  return density === "compact"
    ? "cl-density-compact"
    : density === "expanded"
      ? "cl-density-expanded"
      : "cl-density-standard";
}

/** Apakah animasi non-esensial harus dimatikan? Preferensi sistem
 *  (prefers-reduced-motion) menang bila respectReducedMotion aktif. */
export function shouldReduceMotion(
  settings: GameGraphicsSettings,
  systemPrefersReduced?: boolean,
): boolean {
  if (settings.animationQuality === "minimal") return true;
  if (settings.animationQuality === "reduced") return true;
  if (!settings.respectReducedMotion) return false;
  if (typeof systemPrefersReduced === "boolean") return systemPrefersReduced;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}

/** Jumlah baris daftar yang dirender per halaman menurut density —
 *  compact merender lebih sedikit (hemat DOM + layout). */
export function densityPageSize(density: UiDensity, base = 60): number {
  return density === "compact" ? Math.max(20, Math.floor(base / 2)) : base;
}
