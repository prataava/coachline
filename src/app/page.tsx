// COACHLINE Phase 3 — Game entry (INTRO-MENU + INTEGRATE-A, F2).
// ROMBAK TOTAL: homepage dashboard lama diganti game entry fullscreen:
// Boot (Splash → Loading dengan progres NYATA dari pemuatan database
// liga) → Intro (atau skip untuk pengguna lama) → MainMenu →
// ModeSelector → layar game aktif. TIDAK ada navbar website / footer di
// root ini — Nav horizontal sudah dihapus di Gelombang 2; navigasi utama
// adalah sidebar vertikal.
// OrientationGate selalu terpasang: di portrait menampilkan instruksi
// rotasi (tidak ada lanjut dalam portrait — Wave B1-A).
// /career, ...) TETAP ada dan diakses dari shell sebagai layar
// "legacy".
"use client";

import { useCallback, useEffect, useState } from "react";
import GameShell from "@/components/game-shell/GameShell";
import AppSidebar, {
  useSidebarCollapsed,
} from "@/components/game-shell/AppSidebar";
import { GameScreenView, useGameScreens } from "@/components/game/GameScreen";
import OrientationGate from "@/components/game-shell/OrientationGate";
import SplashScreen from "@/components/game-shell/SplashScreen";
import LoadingScreen from "@/components/game-shell/LoadingScreen";
import { getLeagues } from "@/lib/data/loader";
import "./game.css";

type BootPhase = "splash" | "loading" | "ready";

export default function GameEntryPage() {
  const [phase, setPhase] = useState<BootPhase>("splash");
  const [progress, setProgress] = useState(15);
  const [label, setLabel] = useState("Memuat database liga…");

  // GELOMBANG 2: state machine layar diangkat ke sini supaya AppSidebar
  // berbagi state + navigasi yang sama dengan GameScreenView.
  const screens = useGameScreens();
  const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed();

  // Sidebar SEMBUNYI saat splash/loading/intro/title — TitleScreen itu
  // click-anywhere, sidebar akan mencegat klik. Pertama muncul di menu.
  const showSidebar =
    phase === "ready" &&
    screens.state.current !== "intro" &&
    screens.state.current !== "title";

  // Splash brand: tampil cukup lama untuk dibaca + tombol "Lewati"
  // sempat ditekan — dulu auto-maju setelah 700 ms sehingga "Lewati"
  // nyaris tidak berguna (splash hilang sebelum pengguna sempat
  // bereaksi). Sekarang SplashScreen sendiri yang mengatur timer
  // (durationMs) dan onSkip membatalkannya saat ditekan.
  const splashDurationMs = 2500;
  const handleSplashFinish = useCallback(() => setPhase("loading"), []);
  const handleSplashSkip = useCallback(() => setPhase("loading"), []);

  // Loading dengan progres NYATA: benar-benar memuat daftar liga
  // (fetch public/data) sebelum masuk intro — bukan spinner palsu.
  useEffect(() => {
    if (phase !== "loading") return;
    let cancelled = false;
    (async () => {
      try {
        setProgress(35);
        const leagues = await getLeagues();
        if (cancelled) return;
        setProgress(85);
        setLabel(`Memuat database liga… ${leagues.length} liga siap`);
        // Jeda singkat agar bar progres terbaca (bukan kedip).
        await new Promise((r) => setTimeout(r, 350));
        if (cancelled) return;
        setProgress(100);
        setLabel("Siap — selamat datang di pinggir lapangan.");
        setPhase("ready");
      } catch {
        if (cancelled) return;
        setProgress(100);
        setLabel("Database liga gagal dimuat — lanjut tanpa pramuat.");
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [phase]);

  return (
    <GameShell className="cl-game-root">
      <OrientationGate />
      {phase === "splash" ? (
        <SplashScreen
          durationMs={splashDurationMs}
          onFinish={handleSplashFinish}
          onSkip={handleSplashSkip}
        />
      ) : phase === "loading" ? (
        <LoadingScreen
          progress={progress}
          label={label}
          tip="Tekan Continue di hub karier untuk maju ke hari pertandingan berikutnya."
        />
      ) : (
        <div
          className={`cl-game-body${collapsed ? " cl-sidebar-collapsed" : " cl-sidebar-full"}`}
        >
          {showSidebar ? (
            <AppSidebar
              current={screens.state.current}
              onNavigate={screens.goTo}
              collapsed={collapsed}
              onToggleCollapse={toggleSidebar}
            />
          ) : null}
          <GameScreenView
            state={screens.state}
            ready={screens.ready}
            goTo={screens.goTo}
            back={screens.back}
          />
        </div>
      )}
    </GameShell>
  );
}
