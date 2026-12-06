// COACHLINE Phase 3 — Pembungkus rute legacy di dalam shell game
// (INTEGRATE-A, F3/F2). Route Phase 1–2 (Tactics, Training, Squad,
// Players, Analysis) tetap berfungsi apa adanya — komponen ini HANYA
// menambah chrome game di atasnya: HUD atas ala game + SIDEBAR
// VERTIKAL navigasi antar layar klasik (GELOMBANG 2, menggantikan
// .cl2-navrail horizontal) + tombol "Back to Title" yang konsisten
// kembali ke game entry "/". Logika fitur di dalam halaman TIDAK diubah
// (pembungkus murni). Dipakai dengan pola: default export halaman jadi
// wrapper, komponen halaman asli jadi komponen dalam.
//
// Catatan layout: sidebar di sini TIDAK sticky — HUD atas sudah sticky
// dan tingginya bervariasi (wrap), jadi sidebar yang sticky akan
// tertutup HUD saat halaman di-scroll. Sidebar ikut ter-scroll bersama
// halaman, sama seperti navrail horizontal sebelumnya.
"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import AppSidebar, {
  useSidebarCollapsed,
} from "@/components/game-shell/AppSidebar";
import GameHud from "@/components/game-shell/GameHud";

export default function GameLegacyWrapper({
  children,
  title,
}: {
  children: ReactNode;
  /** Label layar, mis. "Taktik". */
  title?: string;
}) {
  const pathname = usePathname();
  const { collapsed, toggle } = useSidebarCollapsed();
  return (
    <div data-testid="game-legacy-wrapper" className="cl-legacy-shell">
      <GameHud screenTitle={title ?? "Mode Klasik"} />
      <div
        className={`cl-legacy-body${collapsed ? " cl-sidebar-collapsed" : " cl-sidebar-full"}`}
      >
        <AppSidebar
          variant="legacy"
          activePath={pathname}
          collapsed={collapsed}
          onToggleCollapse={toggle}
        />
        <div className="cl-legacy-content cl-anim-enter">
          <p
            style={{
              padding: "6px 16px 0",
              fontSize: 11,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "var(--cl-text-3)",
            }}
          >
            Mode Klasik — fitur Phase 1–2
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}
