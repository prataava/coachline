// COACHLINE — Direct Play: pemetaan kontrol keyboard (remappable).
//
// ASUMSI (dari kontrak engine src/lib/engine/live/types.ts):
// - DirectInput engine hanya mengenal: moveX/moveY, sprint, pass,
//   through, shoot, cross, skill, tackle, slide, switch. TIDAK ADA
//   long-pass khusus, power tembakan, atau vektor arah tembakan —
//   operan panjang diwakili through/cross, tembakan dieksekusi engine
//   dari atribut pemain (finishing/shooting/composure), dan skill
//   adalah burst kecepatan (engine v1 belum mengaitkannya ke atribut
//   Flair/Dribbling — lihat laporan Direct Play).
// - Mapping disimpan di localStorage agar bertahan antar sesi.

export type ControlActionId =
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "sprint"
  | "pass"
  | "through"
  | "shoot"
  | "cross"
  | "skill"
  | "tackle"
  | "slide"
  | "switch";

/** Daftar aksi berurutan untuk halaman pengaturan. */
export const CONTROL_ACTIONS: {
  id: ControlActionId;
  label: string;
  hint: string;
}[] = [
  { id: "moveUp", label: "Gerak ke atas", hint: "Atas lapangan (y kecil)" },
  { id: "moveDown", label: "Gerak ke bawah", hint: "Bawah lapangan (y besar)" },
  { id: "moveLeft", label: "Gerak ke kiri", hint: "Mundur (x kecil)" },
  { id: "moveRight", label: "Gerak ke kanan", hint: "Maju (x besar)" },
  { id: "sprint", label: "Sprint", hint: "Lari cepat — menguras stamina" },
  { id: "pass", label: "Operan (Pass)", hint: "Ke rekan terbaik searah serangan" },
  { id: "through", label: "Through Pass", hint: "Ke ruang di depan rekan" },
  { id: "shoot", label: "Tembak (Shoot)", hint: "Tembakan ke gawang (langsung)" },
  { id: "cross", label: "Crossing", hint: "Umpan silang dari sayap" },
  { id: "skill", label: "Skill Move", hint: "Burst kecepatan (cooldown 3 dtk)" },
  { id: "tackle", label: "Tackle", hint: "Saat bertahan, dekat pembawa bola" },
  { id: "slide", label: "Sliding Tackle", hint: "Risiko pelanggaran lebih tinggi" },
  { id: "switch", label: "Ganti Pemain (Switch)", hint: "Ke rekan terdekat bola" },
];

export type KeyMap = Record<ControlActionId, string[]>;

/** Default (spec §2B): WASD/panah gerak, Space/Shift sprint, J/K/L/U/I/X/C/Tab. */
export const DEFAULT_KEY_MAP: KeyMap = {
  moveUp: ["KeyW", "ArrowUp"],
  moveDown: ["KeyS", "ArrowDown"],
  moveLeft: ["KeyA", "ArrowLeft"],
  moveRight: ["KeyD", "ArrowRight"],
  sprint: ["Space", "ShiftLeft", "ShiftRight"],
  pass: ["KeyJ"],
  through: ["KeyK"],
  shoot: ["KeyL"],
  cross: ["KeyU"],
  skill: ["KeyI"],
  tackle: ["KeyX"],
  slide: ["KeyC"],
  switch: ["Tab"],
};

export const CONTROLS_STORAGE_KEY = "coachline:direct-controls:v1";

/** Label ramah untuk KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  const map: Record<string, string> = {
    Space: "Spasi",
    ShiftLeft: "Shift kiri",
    ShiftRight: "Shift kanan",
    ControlLeft: "Ctrl kiri",
    ControlRight: "Ctrl kanan",
    AltLeft: "Alt kiri",
    AltRight: "Alt kanan",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Tab: "Tab",
    Enter: "Enter",
    Escape: "Esc",
    CapsLock: "Caps Lock",
  };
  return map[code] ?? code;
}

function isValidKeyMap(raw: unknown): raw is KeyMap {
  if (typeof raw !== "object" || raw === null) return false;
  const obj = raw as Record<string, unknown>;
  return CONTROL_ACTIONS.every(
    (a) =>
      Array.isArray(obj[a.id]) &&
      (obj[a.id] as unknown[]).every((k) => typeof k === "string"),
  );
}

export function loadKeyMap(): KeyMap {
  if (typeof window === "undefined") return { ...DEFAULT_KEY_MAP };
  try {
    const raw = window.localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEY_MAP };
    const parsed: unknown = JSON.parse(raw);
    if (!isValidKeyMap(parsed)) return { ...DEFAULT_KEY_MAP };
    return parsed;
  } catch {
    return { ...DEFAULT_KEY_MAP };
  }
}

export function saveKeyMap(map: KeyMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // localStorage tidak tersedia: abaikan, jangan crash.
  }
}

/** Cari aksi untuk sebuah KeyboardEvent.code (undefined bila tidak terikat). */
export function actionForCode(map: KeyMap, code: string): ControlActionId | undefined {
  for (const a of CONTROL_ACTIONS) {
    if (map[a.id].includes(code)) return a.id;
  }
  return undefined;
}

/** Apakah code ini tombol gerak / sprint (ditahan), bukan aksi sekali tekan. */
export function isHoldAction(id: ControlActionId): boolean {
  return (
    id === "moveUp" ||
    id === "moveDown" ||
    id === "moveLeft" ||
    id === "moveRight" ||
    id === "sprint"
  );
}
