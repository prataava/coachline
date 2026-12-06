// COACHLINE — Direct Play: mode kamera (jembatan 2D ke Matchday 3D).
//
// Kanvas Direct Play adalah 2D top-down, jadi mode kamera di sini
// memengaruhi skala + titik fokus tampilan (bukan kamera 3D penuh —
// itu menunggu agen MATCHDAY-3D Gelombang 2). Pengaturan tersimpan di
// localStorage.

export type CameraMode =
  | "broadcast"
  | "tele"
  | "dynamic"
  | "player"
  | "tactical"
  | "custom";

export const CAMERA_MODES: {
  id: CameraMode;
  label: string;
  description: string;
}[] = [
  {
    id: "broadcast",
    label: "Broadcast",
    description: "Seluruh lapangan terlihat, seperti siaran TV lebar.",
  },
  {
    id: "tele",
    label: "Tele Broadcast",
    description: "Zoom sedang mengikuti bola dan pemain aktif.",
  },
  {
    id: "dynamic",
    label: "Dynamic",
    description: "Zoom berubah mengikuti kecepatan bola.",
  },
  {
    id: "player",
    label: "Player Follow",
    description: "Kamera mengikuti pemain yang dikontrol.",
  },
  {
    id: "tactical",
    label: "Tactical",
    description: "Seluruh lapangan, pemain lebih kecil — untuk membaca formasi.",
  },
  {
    id: "custom",
    label: "Custom",
    description: "Zoom dan sensitivitas sesuai pengaturanmu.",
  },
];

export interface CameraSettings {
  mode: CameraMode;
  /** 0,8–3,0 — hanya dipakai mode Custom (dan sebagai batas atas Dynamic). */
  zoom: number;
  /** 0–1 — kecepatan kamera mengikuti target (0 = lambat/halus, 1 = instan). */
  sensitivity: number;
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  // Rombak Total (Agen M): default Direct Play = "tactical" — seluruh
  // lapangan muat penuh, perbaikan bug "lapangan nge-zoom". Mode lain
  // tetap bisa dipilih pengguna; zoom di sini hanya dipakai mode
  // Custom (dan sebagai batas atas Dynamic).
  mode: "tactical",
  zoom: 1.6,
  sensitivity: 0.5,
};

/**
 * Nilai default LAMA (sebelum Rombak Total): mode "broadcast" + zoom 1.6
 * + sensitivitas 0.5. Pengaturan tersimpan yang PERSIS sama dengan
 * triple ini diperlakukan sebagai "belum pernah dipilih pengguna" —
 * kamera lama tersimpan di localStorage tidak boleh mengunci pengguna
 * di default lama. Pilihan eksplisit apa pun (mode lain, atau zoom /
 * sensitivitas yang diubah) dihormati apa adanya.
 */
const LEGACY_DEFAULT: CameraSettings = {
  mode: "broadcast",
  zoom: 1.6,
  sensitivity: 0.5,
};

export const CAMERA_STORAGE_KEY = "coachline:direct-camera:v1";

export function loadCameraSettings(): CameraSettings {
  if (typeof window === "undefined") return { ...DEFAULT_CAMERA_SETTINGS };
  try {
    const raw = window.localStorage.getItem(CAMERA_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAMERA_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CameraSettings>;
    const loaded: CameraSettings = {
      mode:
        CAMERA_MODES.some((m) => m.id === parsed.mode) && parsed.mode
          ? parsed.mode
          : DEFAULT_CAMERA_SETTINGS.mode,
      zoom:
        typeof parsed.zoom === "number"
          ? Math.min(3, Math.max(0.8, parsed.zoom))
          : DEFAULT_CAMERA_SETTINGS.zoom,
      sensitivity:
        typeof parsed.sensitivity === "number"
          ? Math.min(1, Math.max(0, parsed.sensitivity))
          : DEFAULT_CAMERA_SETTINGS.sensitivity,
    };
    // Migrasi default lama: tersimpan persis = default lama -> default
    // baru ("tactical") berlaku. Pilihan eksplisit pengguna dipertahankan.
    if (
      loaded.mode === LEGACY_DEFAULT.mode &&
      loaded.zoom === LEGACY_DEFAULT.zoom &&
      loaded.sensitivity === LEGACY_DEFAULT.sensitivity
    ) {
      return { ...DEFAULT_CAMERA_SETTINGS };
    }
    return loaded;
  } catch {
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
}

export function saveCameraSettings(s: CameraSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // abaikan
  }
}

export interface CameraView {
  /** Skala px per meter lapangan. */
  scale: number;
  /** Titik tengah tampilan (koordinat lapangan 105 x 68). */
  centerX: number;
  centerY: number;
}

function clampCenter(
  cx: number,
  cy: number,
  scale: number,
  vw: number,
  vh: number,
): { x: number; y: number } {
  const viewW = vw / scale;
  const viewH = vh / scale;
  // Bila tampilan lebih lebar dari lapangan, pusatkan; bila lebih sempit,
  // tahan agar tidak keluar batas lapangan.
  const x =
    viewW >= 105 ? 52.5 : Math.min(Math.max(cx, viewW / 2), 105 - viewW / 2);
  const y =
    viewH >= 68 ? 34 : Math.min(Math.max(cy, viewH / 2), 68 - viewH / 2);
  return { x, y };
}

/**
 * Hitung tampilan kamera dari mode + fokus. Murni (unit-testable).
 * focus = pemain yang dikontrol; ball = posisi + kecepatan bola.
 */
export function computeCameraView(
  settings: CameraSettings,
  focus: { x: number; y: number },
  ball: { x: number; y: number; speed: number },
  vw: number,
  vh: number,
): CameraView {
  const fit = Math.min(vw / 105, vh / 68);
  switch (settings.mode) {
    case "broadcast": {
      return { scale: fit, centerX: 52.5, centerY: 34 };
    }
    case "tactical": {
      return { scale: fit * 0.98, centerX: 52.5, centerY: 34 };
    }
    case "tele": {
      const scale = fit * 1.5;
      const c = clampCenter(
        (focus.x + ball.x) / 2,
        (focus.y + ball.y) / 2,
        scale,
        vw,
        vh,
      );
      return { scale, centerX: c.x, centerY: c.y };
    }
    case "dynamic": {
      // Bola cepat → zoom keluar sedikit agar lintasan terbaca.
      const zoom = 1.7 - Math.min(0.4, ball.speed * 0.02);
      const scale = fit * zoom;
      const c = clampCenter(ball.x, ball.y, scale, vw, vh);
      return { scale, centerX: c.x, centerY: c.y };
    }
    case "player": {
      const scale = fit * 2.1;
      const c = clampCenter(focus.x, focus.y, scale, vw, vh);
      return { scale, centerX: c.x, centerY: c.y };
    }
    case "custom": {
      const scale = fit * settings.zoom;
      const c = clampCenter(focus.x, focus.y, scale, vw, vh);
      return { scale, centerX: c.x, centerY: c.y };
    }
  }
}
