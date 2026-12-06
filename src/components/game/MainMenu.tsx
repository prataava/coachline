// COACHLINE — Main menu fullscreen (Wave B2-A, FM VIDEO REBUILD).
// Gaya FM27: judul besar + background stadion penuh, PLAY paling
// menonjol, menu sebagai tile berikon berlabel kata penuh (tanpa
// singkatan), tombol kecil di bawah, banner event selebar layar.
// Landscape-first: kolom brand kiri (logo + PLAY + Continue) dan
// grid tile kanan memakai lebar layar — bukan tumpukan pill vertikal
// di tengah ruang hitam. Background = foto stadion malam asli.
// CONTINUE GAME jujur disabled bila tidak ada save — dengan alasan
// yang ditampilkan, bukan tombol mati tanpa penjelasan. EXIT di web
// tampil sebagai "Back to Title" (tidak pura-pura menutup aplikasi).
// Tidak ada layar Achievements / Support & Legal di game ini, jadi
// tombol kecil di bawah hanya memakai layar yang BENAR-BENAR ADA:
// Tonton Pertandingan (Watch) + Mode Klasik (Legacy).
"use client";

import type { GameScreen } from "@/lib/game/screens";
import { gameSound } from "./sound-shim";
import "./main-menu.css";

function MenuIcon({ kind }: { kind: string }) {
  const common = {
    width: 26,
    height: 26,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (kind) {
    case "new":
      // Bola + tanda tambah: karier baru.
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3.5 L13.8 8.2 L18.5 9 L14.8 12 L16 16.8 L12 14.2 L8 16.8 L9.2 12 L5.5 9 L10.2 8.2 Z" fill="currentColor" stroke="none" opacity="0.9" />
        </svg>
      );
    case "load":
      return (
        <svg {...common}>
          <path d="M3 7 a2 2 0 0 1 2-2 h4 l2 2 h8 a2 2 0 0 1 2 2 v8 a2 2 0 0 1-2 2 H5 a2 2 0 0 1-2-2 Z" />
          <path d="M3 9 h18" />
        </svg>
      );
    case "quick":
      return (
        <svg {...common}>
          <path d="M13 2 L4.5 13.5 H11 L9.5 22 L19 10 H12.5 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "online":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12 h18 M12 3 c-5 5.5-5 12.5 0 18 M12 3 c5 5.5 5 12.5 0 18" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2.5 v3 M12 18.5 v3 M2.5 12 h3 M18.5 12 h3 M5 5 l2.1 2.1 M16.9 16.9 L19 19 M19 5 l-2.1 2.1 M7.1 16.9 L5 19" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20 C 4.5 15.5 8 13.5 12 13.5 C 16 13.5 19.5 15.5 19.5 20" />
        </svg>
      );
    case "watch":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <path d="M10 9.5 L15 12 L10 14.5 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "legacy":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7 v5 l3.5 2" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

export default function MainMenu({
  onNavigate,
  hasSave,
  saveSummary,
}: {
  onNavigate: (screen: GameScreen) => void;
  /** Ada save karier yang bisa dilanjutkan (coachline:career / saves). */
  hasSave: boolean;
  /** Ringkasan save untuk ditampilkan di tombol Continue, bila ada. */
  saveSummary?: string | null;
}) {
  const go = (screen: GameScreen) => () => {
    gameSound.playSelect();
    onNavigate(screen);
  };

  const tiles: {
    id: string;
    testId: string;
    label: string;
    sub: string;
    icon: string;
    screen: GameScreen;
    badge?: string;
  }[] = [
    { id: "new", testId: "menu-new-game", label: "New Game", sub: "Mulai karier pelatih baru", icon: "new", screen: "career-wizard" },
    { id: "load", testId: "menu-load", label: "Load Game", sub: "Buka save yang tersimpan", icon: "load", screen: "load" },
    { id: "quick", testId: "menu-quickplay", label: "Quick Play", sub: "Langsung main lawan AI", icon: "quick", screen: "quickplay" },
    { id: "online", testId: "menu-online", label: "Online", sub: "Draft Arena lokal bisa dimainkan · Lawan pemain nyata belum tersedia (butuh server)", icon: "online", screen: "online", badge: "Sebagian bisa dimainkan" },
    { id: "settings", testId: "menu-settings", label: "Settings", sub: "Grafis, suara & bahasa", icon: "settings", screen: "settings" },
    { id: "profile", testId: "menu-profile", label: "Profile", sub: "Profil & statistik pelatih", icon: "profile", screen: "profile" },
  ];

  return (
    <div
      className="cl-menu cl-menu-glass cl-anim-enter"
      role="region"
      aria-label="Main menu COACHLINE"
      data-testid="main-menu"
    >
      {/* Background foto stadion malam asli (bukan backdrop SVG) + scrim */}
      <div aria-hidden className="cl-menu-bg">
        <img
          src="/modes/stadium-night-crowd.jpg"
          alt=""
          className="cl2-menu-photo"
        />
        <div className="cl-menu-scrim" />
      </div>
      <div aria-hidden className="cl-grain" />
      <div aria-hidden className="cl-vignette" />

      <div className="cl-menu-inner">
        <div className="cl-menu-main">
          {/* Kolom kiri: brand + PLAY + Continue */}
          <div className="cl-menu-brand">
            <p className="cl-menu-eyebrow">Simulasi Manajer Sepak Bola</p>
            <h1 className="cl-menu-logo">
              Coach<span>line</span>
            </h1>
            <p className="cl-menu-season">Musim 2026/27 · 11.976 pemain · 382 klub · 21 liga</p>

            <button
              type="button"
              className="cl-menu-play cl-press"
              data-testid="menu-play"
              onClick={go("modes")}
            >
              <span className="cl-menu-play-icon" aria-hidden>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z" />
                </svg>
              </span>
              PLAY
            </button>

            <button
              type="button"
              className="cl-menu-continue cl-press"
              data-testid="menu-continue"
              disabled={!hasSave}
              aria-disabled={!hasSave}
              title={
                hasSave
                  ? (saveSummary ?? "Lanjutkan karier tersimpan")
                  : "Belum ada save — mulai New Game dulu"
              }
              onClick={go("career-hub")}
            >
              <span className="cl-menu-continue-label">Continue Game</span>
              {hasSave && saveSummary ? (
                <span className="cl-menu-btn-sub">{saveSummary}</span>
              ) : null}
            </button>
            {!hasSave ? (
              <p className="cl-menu-continue-note" data-testid="continue-note">
                Belum ada save — mulai New Game dulu untuk melanjutkan karier.
              </p>
            ) : null}
          </div>

          {/* Kolom kanan: tile menu berikon, label kata penuh — tiap
              tile punya tone sendiri (S4: bukan 6 kartu template
              identik): chip ikon + aksen berbeda per tile. */}
          <nav aria-label="Menu utama" className="cl-menu-tiles cl-stagger">
            {tiles.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`cl-menu-tile cl-menu-tile--${t.id} cl-press`}
                data-testid={t.testId}
                onClick={go(t.screen)}
              >
                <span className="cl-menu-tile-icon" aria-hidden>
                  <MenuIcon kind={t.icon} />
                </span>
                <span className="cl-menu-tile-text">
                  <span className="cl-menu-tile-label">
                    {t.label}
                    {t.badge ? (
                      <span className="cl-menu-btn-badge">{t.badge}</span>
                    ) : null}
                  </span>
                  <span className="cl-menu-tile-sub">{t.sub}</span>
                </span>
              </button>
            ))}
          </nav>
        </div>

        {/* Banner event selebar layar */}
        <div className="cl-menu-banner" role="region" aria-label="Musim baru">
          <div className="cl-menu-banner-text">
            <p className="cl-menu-banner-title">Musim 2026/27 telah dimulai</p>
            <p className="cl-menu-banner-sub">
              21 liga · 382 klub · 11.976 pemain — pilih klubmu dan bangun dinasti.
            </p>
          </div>
          <button
            type="button"
            className="cl-menu-banner-cta cl-press"
            data-testid="menu-banner-new-game"
            onClick={go("career-wizard")}
          >
            Mulai Karier Baru →
          </button>
        </div>

        {/* Tombol kecil di bawah (hanya layar yang benar-benar ada) */}
        <div className="cl-menu-util">
          <button
            type="button"
            className="cl-menu-util-btn cl-press"
            data-testid="menu-watch"
            onClick={go("watch")}
          >
            <MenuIcon kind="watch" />
            Tonton Pertandingan
          </button>
          <button
            type="button"
            className="cl-menu-util-btn cl-press"
            data-testid="menu-legacy"
            onClick={go("legacy")}
          >
            <MenuIcon kind="legacy" />
            Mode Klasik
          </button>
          <button
            type="button"
            className="cl-menu-util-btn cl-menu-btn-quiet cl-press"
            data-testid="menu-exit"
            onClick={() => {
              gameSound.playBack();
              onNavigate("title");
            }}
          >
            Back to Title
          </button>
          <p className="cl-menu-foot">
            Data pemain hasil riset manual 2026/27
          </p>
        </div>
      </div>
    </div>
  );
}
