// COACHLINE — ServiceWorkerRegister (Phase 3, game shell).
// Daftarkan /sw.js HANYA di production, dan hanya bila browser mendukung.
// Update TIDAK dipaksa: bila ada SW baru (waiting), komponen ini memberi
// tahu parent lewat onUpdateAvailable agar UI game bisa meminta
// persetujuan pengguna sebelum mengirim SKIP_WAITING.
"use client";

import { useEffect } from "react";

export interface ServiceWorkerRegisterProps {
  /** Dipanggil saat versi SW baru sudah menunggu (update tersedia). */
  onUpdateAvailable?: () => void;
}

/** Minta SW yang sedang menunggu untuk aktif (dipanggil dari UI setelah
 *  pengguna menyetujui update). */
export async function activateWaitingServiceWorker(): Promise<boolean> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  const registration = await navigator.serviceWorker.getRegistration();
  const waiting = registration?.waiting;
  if (!waiting) return false;
  waiting.postMessage({ type: "SKIP_WAITING" });
  return true;
}

export default function ServiceWorkerRegister({ onUpdateAvailable }: ServiceWorkerRegisterProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    // Reload HANYA bila sebelumnya sudah ada SW yang mengontrol halaman
    // (update SW: shell baru menggantikan yang lama). Pada instalasi
    // PERTAMA controller masih null — reload di sana tidak perlu dan
    // justru menghancurkan konteks eksekusi + membatalkan fetch data
    // yang sedang berjalan (terbukti di E2E My Club: goto → evaluate
    // gagal "Execution context was destroyed" + /data/index.json
    // ERR_ABORTED; reload juga bisa menghapus progres wizard yang
    // sedang diisi pada kunjungan pertama).
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (!hadController) return;
      // SW baru aktif: muat ulang sekali agar shell baru dipakai.
      window.location.reload();
    };

    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        if (cancelled) return;
        if (registration.waiting) onUpdateAvailable?.();
        registration.addEventListener("updatefound", () => {
          const next = registration.installing;
          if (!next) return;
          next.addEventListener("statechange", () => {
            if (next.state === "installed" && navigator.serviceWorker.controller) {
              onUpdateAvailable?.();
            }
          });
        });
      })
      .catch(() => {
        // Registrasi gagal (mis. konteks non-HTTPS / SW diblokir):
        // game tetap jalan tanpa offline cache.
      });

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, [onUpdateAvailable]);

  return null;
}
