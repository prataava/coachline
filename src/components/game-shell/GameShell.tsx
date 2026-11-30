// COACHLINE — GameShell: wrapper fullscreen aplikasi game (Phase 3).
// 100dvh, safe-area notch/gesture, overflow hidden, tanpa chrome website.
// Bukan halaman web: tidak ada header/footer/sidebar di dalam shell.
"use client";

import type { ReactNode } from "react";

export interface GameShellProps {
  children: ReactNode;
  /** Kelas tambahan (mis. latar cinematic per layar). */
  className?: string;
}

export default function GameShell({ children, className = "" }: GameShellProps) {
  return (
    <div
      data-testid="game-shell"
      className={`cl-game-shell ${className}`.trim()}
    >
      {children}
    </div>
  );
}
