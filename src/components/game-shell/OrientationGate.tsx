// COACHLINE — OrientationGate (Phase 3, game shell).
// Orientasi utama LANDSCAPE. Bila perangkat portrait:
//   1. Coba Screen Orientation API lock("landscape") bila tersedia.
//   2. Bila tidak didukung / ditolak: tampilkan instruksi rotasi yang
//      ELEGAN (overlay game, bukan alert) + tombol:
//      "Lanjutkan dalam Portrait" (dismiss sesi ini) dan "Coba Lagi".
// Lock hanya dicoba setelah mount (bukan saat boot) dan gagal secara
// diam-diam bila browser menolak — tidak pernah memblokir game.
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  decideOrientationGate,
  isLandscapeViewport,
  isOrientationLockSupported,
  tryLockLandscape,
  type OrientationLockOutcome,
} from "@/lib/game/orientation";
import { playSound } from "@/lib/game/sound";

const DISMISSED_KEY = "coachline:game:orientation-dismissed";

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export default function OrientationGate() {
  // Nilai awal HARUS sama dengan render SSR (server: window undefined →
  // isLandscapeViewport() true, dismissed false) — kalau tidak, React
  // hydration mismatch (#418) di portrait: server me-render null,
  // client me-render dialog. Nilai nyata disinkronkan di effect
  // setelah mount (re-render biasa, bukan hydration).
  const [isLandscape, setIsLandscape] = useState<boolean>(true);
  const [lockSupported] = useState<boolean>(() => isOrientationLockSupported());
  const [lockOutcome, setLockOutcome] = useState<OrientationLockOutcome>("not-attempted");
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [attempts, setAttempts] = useState(0);

  // Sinkronisasi nilai nyata setelah mount (sekali).
  useEffect(() => {
    setIsLandscape(isLandscapeViewport());
    setDismissed(readDismissed());
  }, []);

  // Pantau perubahan orientasi / ukuran viewport.
  useEffect(() => {
    const onChange = () => setIsLandscape(isLandscapeViewport());
    window.addEventListener("resize", onChange);
    window.addEventListener("orientationchange", onChange);
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("orientationchange", onChange);
    };
  }, []);

  const tryLock = useCallback(async () => {
    const ok = await tryLockLandscape();
    // Bila API tak tersedia, tryLockLandscape false — sama artinya
    // dengan lock gagal: tampilkan instruksi rotasi.
    setLockOutcome(ok ? "succeeded" : "failed");
  }, []);

  // Coba lock sekali saat portrait terdeteksi (dan tiap "Coba Lagi").
  useEffect(() => {
    if (!isLandscape && lockSupported && lockOutcome === "not-attempted") {
      void tryLock();
    }
  }, [isLandscape, lockSupported, lockOutcome, tryLock, attempts]);

  const decision = decideOrientationGate({
    isLandscape,
    lockSupported,
    lockOutcome,
    dismissed,
  });

  const handleDismiss = useCallback(() => {
    playSound("back");
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // sessionStorage tak tersedia: dismiss tetap berlaku sesi render ini.
    }
    setDismissed(true);
  }, []);

  const handleRetry = useCallback(() => {
    playSound("click");
    setLockOutcome("not-attempted");
    setAttempts((n) => n + 1);
  }, []);

  if (decision !== "show-rotate-prompt") return null;

  return (
    <div
      data-testid="orientation-gate"
      className="cl-orientation-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cl-rotate-title"
    >
      <div className="cl-orientation-card">
        <div className="cl-rotate-icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64">
            <rect x="10" y="18" width="44" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="3" />
            <path
              d="M 50 8 A 22 22 0 0 1 58 22"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path d="M 58 14 L 58 22 L 50 22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 id="cl-rotate-title" className="cl-orientation-title">
          Putar Perangkatmu
        </h2>
        <p className="cl-orientation-text">
          COACHLINE dirancang untuk dimainkan dalam posisi landscape — seperti
          di pinggir lapangan. Putar perangkatmu ke samping untuk pengalaman
          terbaik.
        </p>
        <div className="cl-orientation-actions">
          <button type="button" className="cl-btn cl-btn-primary" onClick={handleRetry}>
            Coba Lagi
          </button>
          <button type="button" className="cl-btn cl-btn-ghost" onClick={handleDismiss}>
            Lanjutkan dalam Portrait
          </button>
        </div>
      </div>
    </div>
  );
}
