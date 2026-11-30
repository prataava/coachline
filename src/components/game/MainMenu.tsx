// COACHLINE Phase 3 — Main menu fullscreen (INTRO-MENU).
// Background stadion HD (CSS/SVG cinematic, bukan foto berlisensi),
// logo COACHLINE di atas, tombol PLAY paling menonjol di tengah.
// CONTINUE GAME jujur disabled bila tidak ada save — dengan alasan
// yang ditampilkan, bukan tombol mati tanpa penjelasan. EXIT di web
// tampil sebagai "Back to Title" (tidak pura-pura menutup aplikasi).
"use client";

import type { GameScreen } from "@/lib/game/screens";
import { gameSound } from "./sound-shim";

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

  return (
    <div
      className="cl-menu"
      role="region"
      aria-label="Main menu COACHLINE"
      data-testid="main-menu"
    >
      {/* Background stadion cinematic (CSS murni) */}
      <div aria-hidden className="cl-menu-bg">
        <div className="cl-menu-sky" />
        <div className="cl-menu-flare cl-menu-flare-left" />
        <div className="cl-menu-flare cl-menu-flare-right" />
        <div className="cl-menu-floodlight cl-menu-floodlight-left" />
        <div className="cl-menu-floodlight cl-menu-floodlight-right" />
        <div className="cl-menu-stands" />
        <div className="cl-menu-crowd" />
        <div className="cl-menu-crowd-b" />
        <div className="cl-menu-hoardings" />
        <div className="cl-menu-pitch" />
      </div>
      <div aria-hidden className="cl-grain" />
      <div aria-hidden className="cl-vignette" />

      <div className="cl-menu-inner">
        <header className="cl-menu-header">
          <p className="cl-menu-eyebrow">Real Football Manager</p>
          <h1 className="cl-menu-logo">
            Coach<span>line</span>
          </h1>
          <p className="cl-menu-season">Musim 2026/27 · 7.977 pemain · 250 klub</p>
        </header>

        <nav aria-label="Menu utama" className="cl-menu-actions">
          <button
            type="button"
            className="cl-menu-play"
            data-testid="menu-play"
            onClick={go("modes")}
          >
            <span className="cl-menu-play-icon" aria-hidden>
              ▶
            </span>
            PLAY
          </button>

          <div className="cl-menu-grid">
            <button
              type="button"
              className="cl-menu-btn"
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
              Continue Game
              {hasSave && saveSummary ? (
                <span className="cl-menu-btn-sub">{saveSummary}</span>
              ) : null}
            </button>
            {!hasSave ? (
              <p className="cl-menu-continue-note" data-testid="continue-note">
                Belum ada save — mulai New Game dulu untuk melanjutkan karier.
              </p>
            ) : null}

            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-new-game"
              onClick={go("career-wizard")}
            >
              New Game
            </button>
            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-load"
              onClick={go("load")}
            >
              Load Game
            </button>
            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-quickplay"
              onClick={go("quickplay")}
            >
              Quick Play
            </button>
            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-online"
              onClick={go("online")}
            >
              Online
              <span className="cl-menu-btn-badge">Segera Hadir</span>
            </button>
            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-settings"
              onClick={go("settings")}
            >
              Settings
            </button>
            <button
              type="button"
              className="cl-menu-btn"
              data-testid="menu-profile"
              onClick={go("profile")}
            >
              Profile
            </button>
            <button
              type="button"
              className="cl-menu-btn cl-menu-btn-quiet"
              data-testid="menu-exit"
              onClick={() => {
                gameSound.playBack();
                onNavigate("title");
              }}
            >
              Back to Title
            </button>
          </div>
        </nav>

        <p className="cl-menu-foot">
          Bukan tiruan Football Manager · Data pemain hasil riset manual
          2026/27
        </p>
      </div>
    </div>
  );
}
