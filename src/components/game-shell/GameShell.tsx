// COACHLINE — GameShell: wrapper fullscreen aplikasi game (Phase 3).
// 100dvh, safe-area notch/gesture, overflow hidden, tanpa chrome website.
// Bukan halaman web: tidak ada header/footer/sidebar di dalam shell.
//
// ROMBAK TOTAL — latar stadion VIVID di balik kaca SEMUA layar:
// StadiumBackdrop (foto stadion milik sendiri, public/stadium) dirender
// sebagai lapisan latar shell (fill + eager), dengan scrim linear di
// atasnya (.cl-shell-scrim) supaya panel kaca tetap terbaca. Foto
// samar terlihat di balik panel kaca di mana pun layar di bawahnya
// transparan; layar yang melukis latar sendiri (judul/menu/foto mode)
// tetap di atasnya. Kredit foto disembunyikan di sini (pil kredit
// akan menumpuk konten layar) — kredit tampil di pemakaian layar
// StadiumBackdrop (Intro/Menu).
"use client";

import type { ReactNode } from "react";
import StadiumBackdrop from "@/components/game/StadiumBackdrop";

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
      <StadiumBackdrop
        variant="night"
        fill
        eager
        showCredit={false}
        className="cl-shell-backdrop"
      />
      <div aria-hidden className="cl-shell-scrim" />
      {children}
    </div>
  );
}
