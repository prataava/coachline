// COACHLINE — Layar judul kaca (ROMBAK TOTAL, Agen T).
// Mengikuti konsep title-glass: hero stadion sinematik (foto floodlight
// vivid milik sendiri) + logo COACHLINE besar + "MANAJER SEPAKBOLA" +
// 3 kartu kaca (Game Baru / Muat Game / Lanjutkan Karier) + tab bawah
// kaca (Beranda / Skuad / Taktik / Pasar Transfer / Profil).
//
// PERINGATAN KONSEP (dipatuhi): gambar konsep memuat pil permata +
// "12.540" — mata uang gem palsu yang DILARANG, TIDAK dibangun; kanan
// atas hanya ikon Pengaturan + Profil. Musim "2025/26" dan "Versi
// 1.2.0" di gambar adalah placeholder — dipakai musim 2026/27 kita,
// tanpa nomor versi. Tidak ada crest/aset FM/Sega/liga asli.
//
// Alur: intro → judul → (kartu/tab) → layar tujuan, atau klik di mana
// saja / Enter / "Masuk ke Menu Utama" → menu (onEnter). Kartu/tab
// memanggil onNavigate langsung (stopPropagation, tidak jatuh ke
// onEnter); tanpa onNavigate, kartu jatuh ke onEnter.
//
// JUJUR: Beranda/Skuad/Taktik/Pasar Transfer hidup di dalam Career Hub
// dan butuh karier aktif — tanpa save, tab-tab itu membuka panel info
// inline (bukan layar palsu) yang mengarahkan ke Game Baru. Profil dan
// Pengaturan punya layar sendiri dan selalu bisa dibuka. Lanjutkan
// Karier disabled jujur bila tidak ada save, dengan alasan.
"use client";

import { useEffect, useState } from "react";
import type { GameScreen } from "@/lib/game/screens";
import { gameSound } from "./sound-shim";
import "./title-screen.css";

export interface TitleScreenProps {
  /** Masuk ke menu utama (klik latar / Enter / tombol Masuk). */
  onEnter: () => void;
  /** Lompat langsung ke layar tujuan (kartu/tab). Bila tidak diisi,
   *  kartu/tab jatuh ke onEnter. */
  onNavigate?: (screen: GameScreen) => void;
  /** Ada save karier yang bisa dilanjutkan. */
  hasSave?: boolean;
  /** Ringkasan save untuk kartu Lanjutkan, bila ada. */
  saveSummary?: string | null;
}

type CareerPanel = "need-career" | null;

function TitleIcon({
  kind,
}: {
  kind:
    | "new"
    | "load"
    | "continue"
    | "settings"
    | "profile"
    | "home"
    | "squad"
    | "tactics"
    | "transfer";
}) {
  const common = {
    width: 24,
    height: 24,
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
    case "continue":
      return (
        <svg {...common}>
          <path d="M8 5 L19 12 L8 19 Z" fill="currentColor" stroke="none" />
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
    case "home":
      return (
        <svg {...common}>
          <path d="M3.5 11 L12 4 L20.5 11" />
          <path d="M5.5 10.5 V20 H18.5 V10.5" />
        </svg>
      );
    case "squad":
      // Jersey: skuad.
      return (
        <svg {...common}>
          <path d="M8.5 4 L4 6.5 L5.5 10 L7.5 9 V20 H16.5 V9 L18.5 10 L20 6.5 L15.5 4 C15.5 6 13.8 7 12 7 C10.2 7 8.5 6 8.5 4 Z" />
        </svg>
      );
    case "tactics":
      // Papan taktik: lapangan + bidak.
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 12 h18" />
          <circle cx="8.5" cy="8" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="16" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );
    case "transfer":
      return (
        <svg {...common}>
          <path d="M4 7.5 h11 M12 4.5 L15 7.5 L12 10.5" />
          <path d="M20 16.5 H9 M12 13.5 L9 16.5 L12 19.5" />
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

export default function TitleScreen({
  onEnter,
  onNavigate,
  hasSave = false,
  saveSummary = null,
}: TitleScreenProps) {
  const [panel, setPanel] = useState<CareerPanel>(null);

  // Enter / Spasi dari latar → masuk menu. Bila fokus sedang di tombol,
  // biarkan tombol itu yang bekerja (jangan telan aksinya).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "BUTTON" || target.tagName === "A")
      ) {
        return;
      }
      e.preventDefault();
      onEnter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnter]);

  const go = (screen: GameScreen) => () => {
    gameSound.playSelect();
    if (onNavigate) onNavigate(screen);
    else onEnter();
  };

  /** Tab yang hidup di dalam Career Hub: butuh karier aktif. Ada save →
   *  langsung ke hub; belum ada → panel info jujur, bukan layar palsu. */
  const goHubTab = (label: string) => () => {
    gameSound.playSelect();
    if (hasSave) {
      if (onNavigate) onNavigate("career-hub");
      else onEnter();
      return;
    }
    setPanel("need-career");
    void label;
  };

  return (
    <div
      className="cl-ts"
      role="region"
      aria-label="Layar judul COACHLINE"
      data-testid="title-screen"
      onClick={onEnter}
      style={{ cursor: "pointer" }}
    >
      <div aria-hidden className="cl-ts-bg">
        <img src="/modes/floodlights-twilight.jpg" alt="" />
        <div className="cl-ts-scrim" />
      </div>
      <div aria-hidden className="cl-grain" />
      <div aria-hidden className="cl-vignette" />

      {/* Kanan atas: Pengaturan + Profil saja — TANPA pil gem/koin
          (gambar konsep memuat mata uang palsu yang dilarang). */}
      <div
        className="cl-glass cl-ts-corners"
        role="group"
        aria-label="Pengaturan dan profil"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="cl-ts-corner-btn cl-press"
          data-testid="title-corner-settings"
          aria-label="Pengaturan"
          onClick={go("settings")}
        >
          <TitleIcon kind="settings" />
        </button>
        <span aria-hidden className="cl-ts-corner-divider" />
        <button
          type="button"
          className="cl-ts-corner-btn cl-press"
          data-testid="title-corner-profile"
          aria-label="Profil"
          onClick={go("profile")}
        >
          <TitleIcon kind="profile" />
        </button>
      </div>

      <div className="cl-ts-inner">
        <p className="cl-ts-eyebrow cl-anim-enter">Real Football Manager</p>
        <h1 className="cl-ts-logo cl-anim-enter">
          Coach<span>line</span>
        </h1>
        <p className="cl-ts-subtitle cl-anim-enter">Manajer Sepakbola</p>
        <p className="cl-ts-season cl-anim-enter">
          Musim 2026/27 · 21 liga · 382 klub · 11.976 pemain
        </p>

        <div className="cl-ts-cards cl-stagger">
          <button
            type="button"
            className="cl-glass-card cl-ts-card cl-press"
            data-testid="title-new-game"
            onClick={(e) => {
              e.stopPropagation();
              go("career-wizard")();
            }}
          >
            <span className="cl-ts-card-icon" aria-hidden>
              <TitleIcon kind="new" />
            </span>
            <span className="cl-ts-card-text">
              <span className="cl-ts-card-label">Game Baru</span>
              <span className="cl-ts-card-sub">Mulai karier pelatih baru</span>
            </span>
          </button>

          <button
            type="button"
            className="cl-glass-card cl-ts-card cl-press"
            data-testid="title-load-game"
            onClick={(e) => {
              e.stopPropagation();
              go("load")();
            }}
          >
            <span className="cl-ts-card-icon" aria-hidden>
              <TitleIcon kind="load" />
            </span>
            <span className="cl-ts-card-text">
              <span className="cl-ts-card-label">Muat Game</span>
              <span className="cl-ts-card-sub">Buka save yang tersimpan</span>
            </span>
          </button>

          <button
            type="button"
            className="cl-glass-card cl-ts-card is-primary cl-press"
            data-testid="title-continue"
            disabled={!hasSave}
            aria-disabled={!hasSave}
            title={
              hasSave
                ? (saveSummary ?? "Lanjutkan karier tersimpan")
                : "Belum ada save — mulai Game Baru dulu"
            }
            onClick={(e) => {
              e.stopPropagation();
              go("career-hub")();
            }}
          >
            <span className="cl-ts-card-icon" aria-hidden>
              <TitleIcon kind="continue" />
            </span>
            <span className="cl-ts-card-text">
              <span className="cl-ts-card-label">Lanjutkan Karier</span>
              <span className="cl-ts-card-sub">
                {hasSave
                  ? (saveSummary ?? "Lanjutkan karier tersimpan")
                  : "Belum ada save — mulai Game Baru dulu"}
              </span>
            </span>
          </button>
        </div>

        <button
          type="button"
          className="cl-ts-enter cl-press"
          data-testid="title-enter"
          onClick={(e) => {
            e.stopPropagation();
            onEnter();
          }}
        >
          Masuk ke Menu Utama →
        </button>
        <p className="cl-ts-hint">Tekan di mana saja atau Enter untuk masuk</p>

        {panel === "need-career" ? (
          <div
            className="cl-glass cl-ts-panel cl-anim-enter-scale"
            data-testid="title-career-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <strong>Belum ada karier aktif.</strong> Beranda, Skuad, Taktik,
            dan Pasar Transfer dibuka dari dalam karier — mulai{" "}
            <strong>Game Baru</strong> dulu, atau muat save yang tersimpan.
            <button
              type="button"
              className="cl-ts-panel-cta cl-press"
              data-testid="title-career-panel-new-game"
              onClick={(e) => {
                e.stopPropagation();
                go("career-wizard")();
              }}
            >
              Mulai Game Baru →
            </button>
          </div>
        ) : null}

        {/* Tab bawah kaca — sesuai konsep (Beranda / Skuad / Taktik /
            Pasar Transfer / Profil). Skuad/Taktik/Transfer tidak punya
            layar shell sendiri: mereka hidup di Career Hub. */}
        <div
          className="cl-glass cl-ts-tabbar"
          role="group"
          aria-label="Menu bawah layar judul"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="cl-ts-tab cl-press"
            data-testid="title-tab-home"
            onClick={goHubTab("Beranda")}
          >
            <TitleIcon kind="home" />
            Beranda
          </button>
          <button
            type="button"
            className="cl-ts-tab cl-press"
            data-testid="title-tab-squad"
            onClick={goHubTab("Skuad")}
          >
            <TitleIcon kind="squad" />
            Skuad
          </button>
          <button
            type="button"
            className="cl-ts-tab cl-press"
            data-testid="title-tab-tactics"
            onClick={goHubTab("Taktik")}
          >
            <TitleIcon kind="tactics" />
            Taktik
          </button>
          <button
            type="button"
            className="cl-ts-tab cl-press"
            data-testid="title-tab-transfer"
            onClick={goHubTab("Pasar Transfer")}
          >
            <TitleIcon kind="transfer" />
            Pasar Transfer
          </button>
          <button
            type="button"
            className="cl-ts-tab cl-press"
            data-testid="title-tab-profile"
            onClick={go("profile")}
          >
            <TitleIcon kind="profile" />
            Profil
          </button>
        </div>

        <p className="cl-ts-foot">
          Data pemain hasil riset manual 2026/27 · Real Football Manager
        </p>
      </div>
    </div>
  );
}
