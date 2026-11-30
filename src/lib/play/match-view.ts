// COACHLINE — Preferensi tampilan pertandingan 2D / 3D (Gelombang 3,
// INTEGRASI-B). Dipakai KEDUA match shell (Coach Mode + Direct Play).
// Default 2D top-down (tanpa risiko performa); pilihan tersimpan di
// localStorage dan dipakai ulang di laga berikutnya.

export type MatchView = "2d" | "3d";

const KEY = "coachline:match-view";

export function loadMatchView(): MatchView {
  if (typeof window === "undefined") return "2d";
  try {
    return window.localStorage.getItem(KEY) === "3d" ? "3d" : "2d";
  } catch {
    return "2d";
  }
}

export function saveMatchView(view: MatchView): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, view);
  } catch {
    // localStorage tidak tersedia — abaikan, tampilan tetap jalan di sesi ini.
  }
}
