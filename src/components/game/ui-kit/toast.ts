// COACHLINE — Toast imperatif (ROMBAK TOTAL, Agen A).
//
// showToast(pesan, tone?) me-mount sendiri ke document.body — tanpa
// provider, tanpa wiring shell, tanpa ubah komponen apa pun. Styling
// + animasi masuk/keluar hidup di src/app/motion.css (.cl-toast-stack,
// .cl-toast). Toast diposisikan bawah-tengah; stack pointer-events none
// supaya tombol di bawahnya tetap bisa diklik.
//
//   import { showToast } from "@/components/game/ui-kit/toast";
//   showToast("Klub tersimpan", "success");
//   showToast("Gagal memuat data", "error");
//
// SSR-aman: no-op bila document tidak ada. Pesan dirender sebagai teks
// (textContent), bukan HTML — aman dari injeksi markup.

export type ToastTone = "info" | "success" | "error";

export type ShowToastOptions = {
  /** Default "info". */
  tone?: ToastTone;
  /** Lama toast tampil sebelum animasi keluar (ms). Default 3200. */
  durationMs?: number;
};

/** Durasi animasi keluar (ms) — harus sama dengan --cl-motion-exit di motion.css. */
const EXIT_MS = 180;

/** Maksimal toast yang tampil bersamaan; yang tertua dibuang. */
const MAX_TOASTS = 3;

const DEFAULT_DURATION_MS = 3200;

const STACK_CLASS = "cl-toast-stack";
const TOAST_CLASS = "cl-toast";

let stack: HTMLDivElement | null = null;

function getStack(): HTMLDivElement | null {
  if (typeof document === "undefined") return null;
  if (stack && document.contains(stack)) return stack;
  const el = document.createElement("div");
  el.className = STACK_CLASS;
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  stack = el;
  return el;
}

function removeToast(el: HTMLDivElement) {
  if (el.parentNode) el.parentNode.removeChild(el);
  const s = stack;
  if (s && s.childElementCount === 0 && s.parentNode) {
    s.parentNode.removeChild(s);
    stack = null;
  }
}

function scheduleRemoval(el: HTMLDivElement, delayMs: number) {
  window.setTimeout(() => {
    el.setAttribute("data-closing", "true");
    window.setTimeout(() => removeToast(el), EXIT_MS);
  }, delayMs);
}

export function showToast(
  message: string,
  toneOrOptions?: ToastTone | ShowToastOptions,
): void {
  const host = getStack();
  if (!host) return;
  const opts: ShowToastOptions =
    typeof toneOrOptions === "string" ? { tone: toneOrOptions } : (toneOrOptions ?? {});
  const tone: ToastTone = opts.tone ?? "info";
  const durationMs = opts.durationMs ?? DEFAULT_DURATION_MS;

  // Batasi tumpukan: buang yang tertua (tanpa animasi keluar — ia sudah
  // digantikan pesan yang lebih baru).
  while (host.childElementCount >= MAX_TOASTS && host.firstElementChild) {
    removeToast(host.firstElementChild as HTMLDivElement);
  }

  const el = document.createElement("div");
  el.className = TOAST_CLASS;
  el.setAttribute("role", "status");
  el.setAttribute("data-tone", tone);
  // textContent, bukan innerHTML — pesan tidak pernah di-parse sebagai markup.
  el.textContent = message;
  host.appendChild(el);
  scheduleRemoval(el, durationMs);
}

/** Hapus semua toast yang sedang tampil (dipakai pembersihan/test). */
export function dismissAllToasts(): void {
  if (!stack) return;
  const children = Array.from(stack.children) as HTMLDivElement[];
  children.forEach((el) => removeToast(el));
}
