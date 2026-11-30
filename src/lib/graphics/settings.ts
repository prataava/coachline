// COACHLINE — Graphics settings (Matchday 3D, Phase 2).
//
// Satu sumber kebenaran untuk kualitas grafis. Setiap pengaturan di sini
// BENAR-BENAR mengubah beban render di StadiumScene — bukan label:
//   - quality        -> jumlah penonton instanced, shadow map, pixel ratio,
//                       kepadatan partikel cuaca, segmentasi geometri.
//   - resolutionScale-> pengali pixel ratio (0.5–1.0 dari DPR).
//   - shadows        -> shadowMap on/off + jumlah lampu berbayang.
//   - crowdDensity   -> pengali jumlah penonton (0–1).
//   - viewDistance   -> jarak far camera + jangkauan kabut.
//   - adaptive       -> turunkan kualitas otomatis bila fps < target.
// Tersimpan di localStorage ("coachline:graphics") dan disinkronkan ke
// key lama "coachline:graphics-quality" agar CoachAvatar tetap konsisten.

export type GraphicsQuality = "low" | "medium" | "high" | "ultra";

export const GRAPHICS_QUALITIES: GraphicsQuality[] = [
  "low",
  "medium",
  "high",
  "ultra",
];

export const GRAPHICS_STORAGE_KEY = "coachline:graphics";
export const LEGACY_QUALITY_KEY = "coachline:graphics-quality";

export interface GraphicsSettings {
  quality: GraphicsQuality;
  /** Turunkan kualitas otomatis bila fps di bawah target. */
  adaptive: boolean;
  /** FPS target untuk adaptive (dan pembacaan di preview). */
  targetFps: number;
  /** Pengali pixel ratio, 0.5–1.0. */
  resolutionScale: number;
  /** Bayangan dinamis (shadow map + lampu berbayang). */
  shadows: boolean;
  /** Pengali jumlah penonton, 0–1. */
  crowdDensity: number;
  /** Jarak pandang (meter, jarak far camera). */
  viewDistance: number;
}

export interface ResolvedGraphics {
  settings: GraphicsSettings;
  /** Jumlah penonton instanced yang benar-benar dibuat. */
  crowdCount: number;
  /** Pixel ratio efektif yang dipakai renderer. */
  pixelRatio: number;
  /** Shadow map aktif? */
  shadowsEnabled: boolean;
  /** Ukuran shadow map (px). 0 = mati. */
  shadowMapSize: number;
  /** Jumlah partikel cuaca yang dibuat. */
  weatherParticles: number;
  /** Antialiasing aktif? */
  antialias: boolean;
  /** Segmentasi geometri figur (radial segments). */
  figureSegments: number;
}

const BASE_CROWD: Record<GraphicsQuality, number> = {
  low: 800,
  medium: 2500,
  high: 6000,
  ultra: 12000,
};

const SHADOW_MAP_SIZE: Record<GraphicsQuality, number> = {
  low: 0,
  medium: 1024,
  high: 2048,
  ultra: 2048,
};

const PIXEL_RATIO_CAP: Record<GraphicsQuality, number> = {
  low: 1,
  medium: 1.25,
  high: 1.5,
  ultra: 2,
};

const WEATHER_PARTICLES: Record<GraphicsQuality, number> = {
  low: 400,
  medium: 1200,
  high: 2500,
  ultra: 4000,
};

export const DEFAULT_GRAPHICS: GraphicsSettings = {
  quality: "medium",
  adaptive: true,
  targetFps: 60,
  resolutionScale: 1,
  shadows: true,
  crowdDensity: 1,
  viewDistance: 220,
};

export const QUALITY_LABELS: Record<GraphicsQuality, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  ultra: "Ultra",
};

export const QUALITY_DESCRIPTIONS: Record<GraphicsQuality, string> = {
  low: "800 penonton, tanpa bayangan, pixel ratio 1 — untuk perangkat lemah.",
  medium:
    "2.500 penonton, bayangan 1024px, pixel ratio ≤1,25 — target 60 FPS.",
  high: "6.000 penonton, bayangan 2048px, pixel ratio ≤1,5.",
  ultra: "12.000 penonton, bayangan 2048px, pixel ratio ≤2, cuaca 4.000 partikel.",
};

export function isGraphicsQuality(v: unknown): v is GraphicsQuality {
  return (
    typeof v === "string" &&
    (GRAPHICS_QUALITIES as string[]).includes(v)
  );
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function sanitizeGraphics(
  raw: Partial<GraphicsSettings> | null | undefined,
): GraphicsSettings {
  const r = raw ?? {};
  return {
    quality: isGraphicsQuality(r.quality) ? r.quality : DEFAULT_GRAPHICS.quality,
    adaptive: typeof r.adaptive === "boolean" ? r.adaptive : DEFAULT_GRAPHICS.adaptive,
    targetFps:
      typeof r.targetFps === "number" && Number.isFinite(r.targetFps)
        ? clamp(Math.round(r.targetFps), 30, 120)
        : DEFAULT_GRAPHICS.targetFps,
    resolutionScale:
      typeof r.resolutionScale === "number" && Number.isFinite(r.resolutionScale)
        ? clamp(r.resolutionScale, 0.5, 1)
        : DEFAULT_GRAPHICS.resolutionScale,
    shadows: typeof r.shadows === "boolean" ? r.shadows : DEFAULT_GRAPHICS.shadows,
    crowdDensity:
      typeof r.crowdDensity === "number" && Number.isFinite(r.crowdDensity)
        ? clamp(r.crowdDensity, 0, 1)
        : DEFAULT_GRAPHICS.crowdDensity,
    viewDistance:
      typeof r.viewDistance === "number" && Number.isFinite(r.viewDistance)
        ? clamp(Math.round(r.viewDistance), 120, 400)
        : DEFAULT_GRAPHICS.viewDistance,
  };
}

export function loadGraphicsSettings(): GraphicsSettings {
  if (typeof window === "undefined") return { ...DEFAULT_GRAPHICS };
  try {
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (raw) return sanitizeGraphics(JSON.parse(raw) as Partial<GraphicsSettings>);
    // Migrasi dari key lama (hanya kualitas).
    const legacy = window.localStorage.getItem(LEGACY_QUALITY_KEY);
    if (isGraphicsQuality(legacy)) {
      return { ...DEFAULT_GRAPHICS, quality: legacy };
    }
  } catch {
    // localStorage rusak / tidak tersedia: pakai default, jangan crash.
  }
  return { ...DEFAULT_GRAPHICS };
}

export function saveGraphicsSettings(s: GraphicsSettings): GraphicsSettings {
  const clean = sanitizeGraphics(s);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, JSON.stringify(clean));
      window.localStorage.setItem(LEGACY_QUALITY_KEY, clean.quality);
    } catch {
      // localStorage penuh: abaikan, jangan crash game.
    }
  }
  return clean;
}

/** Turunkan satu preset kualitas ke preset di bawahnya (untuk adaptive). */
export function stepDownQuality(q: GraphicsQuality): GraphicsQuality | null {
  const i = GRAPHICS_QUALITIES.indexOf(q);
  return i > 0 ? GRAPHICS_QUALITIES[i - 1] : null;
}

/** Naikkan satu preset (dipakai adaptive saat fps stabil tinggi). */
export function stepUpQuality(q: GraphicsQuality): GraphicsQuality | null {
  const i = GRAPHICS_QUALITIES.indexOf(q);
  return i >= 0 && i < GRAPHICS_QUALITIES.length - 1
    ? GRAPHICS_QUALITIES[i + 1]
    : null;
}

/**
 * Terjemahkan pengaturan menjadi angka beban render konkret.
 * Dipakai StadiumScene saat membangun/membangun-ulang scene — satu-satunya
 * tempat angka-angka ini dihitung, agar probe bisa memverifikasi
 * (crowdCount / shadowsEnabled / pixelRatio) dari luar.
 */
export function resolveGraphics(
  settings: GraphicsSettings,
  devicePixelRatio = 1,
): ResolvedGraphics {
  const q = settings.quality;
  const crowdCount = Math.round(BASE_CROWD[q] * settings.crowdDensity);
  const shadowsEnabled = settings.shadows && SHADOW_MAP_SIZE[q] > 0;
  const pixelRatio = Math.min(
    devicePixelRatio * settings.resolutionScale,
    PIXEL_RATIO_CAP[q],
  );
  return {
    settings,
    crowdCount,
    pixelRatio,
    shadowsEnabled,
    shadowMapSize: shadowsEnabled ? SHADOW_MAP_SIZE[q] : 0,
    weatherParticles: WEATHER_PARTICLES[q],
    antialias: q !== "low",
    figureSegments: q === "low" ? 8 : q === "medium" ? 12 : 16,
  };
}

/**
 * Pengontrol adaptive: diberi sampel fps (EMA), memutuskan kapan kualitas
 * harus diturunkan/dinaikkan. Murni logika (tanpa DOM) agar bisa diuji unit.
 * - Turun bila fps < target - 5 selama `downgradeAfterMs`.
 * - Naik bila fps > target - 2 selama `upgradeAfterMs` (dan belum di Ultra).
 */
export class AdaptiveGraphics {
  private belowSince: number | null = null;
  private aboveSince: number | null = null;

  constructor(
    private targetFps = 60,
    private downgradeAfterMs = 3000,
    private upgradeAfterMs = 15000,
  ) {}

  /**
   * @param fps fps rata-rata saat ini (EMA).
   * @param nowMs jam monotonik (performance.now()).
   * @param current kualitas saat ini.
   * @returns kualitas baru bila harus berubah, null bila tetap.
   */
  update(
    fps: number,
    nowMs: number,
    current: GraphicsQuality,
  ): GraphicsQuality | null {
    if (fps < this.targetFps - 5) {
      this.aboveSince = null;
      if (this.belowSince === null) this.belowSince = nowMs;
      if (nowMs - this.belowSince >= this.downgradeAfterMs) {
        const next = stepDownQuality(current);
        this.belowSince = null;
        return next;
      }
      return null;
    }
    if (fps > this.targetFps - 2) {
      this.belowSince = null;
      if (this.aboveSince === null) this.aboveSince = nowMs;
      if (nowMs - this.aboveSince >= this.upgradeAfterMs) {
        const next = stepUpQuality(current);
        this.aboveSince = null;
        return next;
      }
    } else {
      this.belowSince = null;
      this.aboveSince = null;
    }
    return null;
  }

  reset(): void {
    this.belowSince = null;
    this.aboveSince = null;
  }
}
