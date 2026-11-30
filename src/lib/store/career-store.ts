// COACHLINE — career store (Impl-2).
// Kontrak antar-track: localStorage, key "coachline:career" +
// "coachline:saves" + "coachline:graphics-quality". Semua fungsi aman
// dipanggil di server (guard typeof window) dan mengembalikan null /
// nilai default bila belum ada data. Key "coachline:manager" menyimpan
// draf manager dari Manager Creator sampai kontrak ditandatangani.

import type {
  CareerState,
  Manager,
  SaveSlotData,
} from "@/lib/data/types";

export const CAREER_KEY = "coachline:career";
export const SAVES_KEY = "coachline:saves";
export const MANAGER_KEY = "coachline:manager";
export const GRAPHICS_QUALITY_KEY = "coachline:graphics-quality";

export type GraphicsQuality = "ultra" | "high" | "medium" | "low";

const QUALITIES: GraphicsQuality[] = ["ultra", "high", "medium", "low"];

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage penuh / tidak tersedia: abaikan, jangan crash game.
  }
}

function remove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // abaikan
  }
}

export function loadCareer(): CareerState | null {
  const raw = read(CAREER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CareerState;
  } catch {
    return null;
  }
}

export function saveCareer(state: CareerState): void {
  write(CAREER_KEY, JSON.stringify(state));
}

export function clearCareer(): void {
  remove(CAREER_KEY);
}

export function loadSaves(): SaveSlotData[] {
  const raw = read(SAVES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SaveSlotData[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveToSlot(
  slot: number,
  label: string,
  career: CareerState,
): void {
  const saves = loadSaves().filter((s) => s.slot !== slot);
  saves.push({
    slot,
    label,
    savedAt: new Date().toISOString(),
    career,
  });
  saves.sort((a, b) => a.slot - b.slot);
  write(SAVES_KEY, JSON.stringify(saves));
}

export function loadFromSlot(slot: number): SaveSlotData | null {
  return loadSaves().find((s) => s.slot === slot) ?? null;
}

export function deleteSlot(slot: number): void {
  write(
    SAVES_KEY,
    JSON.stringify(loadSaves().filter((s) => s.slot !== slot)),
  );
}

export function getGraphicsQuality(): GraphicsQuality {
  const raw = read(GRAPHICS_QUALITY_KEY);
  if (raw && (QUALITIES as string[]).includes(raw)) {
    return raw as GraphicsQuality;
  }
  return "high";
}

export function setGraphicsQuality(q: GraphicsQuality): void {
  if (!(QUALITIES as string[]).includes(q)) return;
  write(GRAPHICS_QUALITY_KEY, q);
}

/** Draf manager dari Manager Creator (sebelum kontrak ditandatangani). */
export function saveManagerDraft(manager: Manager): void {
  write(MANAGER_KEY, JSON.stringify(manager));
}

export function loadManagerDraft(): Manager | null {
  const raw = read(MANAGER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Manager;
  } catch {
    return null;
  }
}

export function clearManagerDraft(): void {
  remove(MANAGER_KEY);
}
