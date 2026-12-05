// COACHLINE Phase 3 — GameScreen wrapper (INTRO-MENU).
// Transisi antar layar (framer-motion AnimatePresence) + SATU tombol
// kembali yang konsisten di tiap layar (kecuali intro / title / menu).
//
// ATURAN SATU TOMBOL KEMBALI (FM VIDEO REBUILD, B1-A): tombol
// `.cl-back-btn` di bawah ini — sticky di dalam flow, di atas konten
// layar — adalah SATU-SATUNYA tombol kembali shell. Karena in-flow,
// ia mereservasi ruang di zona header sehingga TIDAK PERNAH menutupi
// heading layar (V2 must-fix #6: pill fixed lama menutupi heading di
// 844×390 dan 1280×720). Layar di dalam shell TIDAK BOLEH me-render
// tombol kembali sendiri ("← Kembali" / "← Menu Utama" / "← Main
// Menu" duplikat); pengecualian hanya navigasi INTERNAL langkah
// wizard/sub-view di dalam layar itu sendiri, dan itu pun harus
// berlabel langkahnya, bukan "Kembali" generik. Daftar duplikat yang
// ditemukan saat rebuild ada di laporan B1-A — agen layar masing-masing
// yang menghapusnya dari file layar mereka.
//
// Settings / Load / Profile dulu inline di file ini; sejak B1-A mereka
// tinggal di file sendiri (SettingsScreen.tsx, LoadScreen.tsx,
// ProfileScreen.tsx) supaya agen layar lain bisa bekerja tanpa
// menyentuh router ini. Layar yang belum dibangun agen lain tampil
// sebagai layar info JUJUR (bukan layar kosong) dengan tautan ke rute
// lama yang masih berfungsi, bila ada.
//
// Hook useGameScreens: state machine + persist layar terakhir.
// Inisialisasi di useEffect (bukan saat render) supaya SSR dan
// hydrasi pertama sama-sama "intro" — tidak ada hydration mismatch.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import {
  createInitialState,
  goBack,
  navigate,
  resolveInitialState,
  type GameScreen,
  type ScreenState,
} from "@/lib/game/screens";
import { loadSaves } from "@/lib/store/career-store";
import { getClub } from "@/lib/data/loader";
import {
  CAREER_CHANGED_EVENT,
  listGameCareerSlots,
  loadUnifiedCareer,
} from "@/lib/game/career-store";
import {
  loadGameGraphicsSettings,
  saveGameGraphicsSettings,
  uiDensityClass,
  type GameGraphicsSettings,
} from "@/lib/game/graphics-settings";
import { GameCareerWizard } from "@/components/game/career/CareerWizardRoute";
import { GameCareerHubRoute } from "@/components/game/career/CareerHubRoute";
import { GameMyClubRoute } from "@/components/game/myclub/MyClubRoute";
import { GamePlayerCareerRoute } from "@/components/game/player-career/PlayerCareerRoute";
import QuickPlayScreen from "@/components/game/quickplay/QuickPlayScreen";
import WatchScreen from "@/components/game/watch/WatchScreen";
import OnlineScreen from "@/components/game/online/OnlineScreen";
import "@/components/game/online/online.css";
import LegendsCollection from "@/components/game/legends/LegendsCollection";
import { HISTORICAL_SQUADS, LEGENDS } from "@/lib/data/legends";
import Intro from "./Intro";
import MainMenu from "./MainMenu";
import ModeSelector from "./ModeSelector";
import ChallengeScreen from "./challenge/ChallengeScreen";
import TrainingScreen from "./training/TrainingScreen";
import "@/components/game/training/training.css";
import "@/components/game/challenge/challenge.css";
import PhotoBackdrop from "./PhotoBackdrop";
import "@/components/game/photo-screen.css";
import SettingsScreen from "./SettingsScreen";
import LoadScreen from "./LoadScreen";
import ProfileScreen from "./ProfileScreen";
import DressingRoomScreen from "./dressing-room/DressingRoomScreen";
import "@/components/game/dressing-room/dressing-room.css";
import PlaceholderScreen from "./PlaceholderScreen";
import { gameSound } from "./sound-shim";

export function useGameScreens() {
  const [state, setState] = useState<ScreenState>(() =>
    createInitialState("intro"),
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(resolveInitialState());
    setReady(true);
  }, []);

  const goTo = useCallback((screen: GameScreen) => {
    setState((s) => navigate(s, screen));
  }, []);

  const back = useCallback(() => {
    // Suara TIDAK BOLEH menggagalkan navigasi: bila playBack melempar
    // (mis. AudioContext di browser tertentu), back tetap jalan.
    // Temuan audit live 3 Des 2026: klik "Kembali" pertama di Load
    // Game sekali tanpa reaksi — logika goBack-nya sendiri benar
    // (parent load = menu, teruji), jadi pastikan tidak ada yang bisa
    // mencegatnya di tengah jalan.
    try {
      gameSound.playBack();
    } catch {
      // abaikan — navigasi tetap jalan
    }
    setState((s) => goBack(s));
  }, []);

  return { state, ready, goTo, back };
}

/** Save karier terdeteksi dari key BARU dulu, lalu key lama (F1).
 *  Continue aktif bila ada karier yang benar-benar bisa dibuka hub:
 *  karier game aktif/slot game, ATAU karier legacy (hub menawarkan
 *  migrasi satu klik). Key lama dibaca, TIDAK dihapus/diubah.
 *  Batch 1 ROOT: baca lewat loadUnifiedCareer (pointer hilang pun
 *  slot tetap ketemu), refresh otomatis saat karier berubah
 *  (event `coachline:career-changed` dari wizard/migrasi/save) dan
 *  saat storage berubah di tab lain — Continue tidak lagi disabled
 *  sampai reload. Ringkasan legacy menampilkan NAMA klub, bukan raw
 *  contract.clubId. */
function useSaveInfo() {
  const [info, setInfo] = useState<{
    hasSave: boolean;
    summary: string | null;
  }>({ hasSave: false, summary: null });

  const refresh = useCallback(() => {
    try {
      const unified = loadUnifiedCareer();
      const active = unified.game;
      if (active) {
        setInfo({
          hasSave: true,
          summary: `${active.manager.name} · ${active.clubName ?? "Tanpa Klub"} · ${active.season} (game)`,
        });
        return;
      }
      const gameSlots = listGameCareerSlots();
      if (gameSlots.length > 0) {
        setInfo({
          hasSave: true,
          summary: `${gameSlots.length} slot karier game`,
        });
        return;
      }
      if (unified.corruptSlots.length > 0) {
        setInfo({
          hasSave: false,
          summary: `Slot karier rusak (${unified.corruptSlots.map((s) => s.slot).join(", ")}) — buka Load Game untuk detailnya.`,
        });
        return;
      }
      const career = unified.legacy;
      const saves = loadSaves();
      if (career) {
        const clubId = career.contract.clubId;
        setInfo({
          hasSave: true,
          summary: `${career.manager.name} · ${clubId} · ${career.season} (lama — bisa dimigrasikan)`,
        });
        // Resolve nama klub async (best-effort) — ringkasan menampilkan
        // nama, bukan raw ID.
        void getClub(clubId)
          .then((club) => {
            if (!club) return;
            setInfo({
              hasSave: true,
              summary: `${career.manager.name} · ${club.name} · ${career.season} (lama — bisa dimigrasikan)`,
            });
          })
          .catch(() => undefined);
      } else if (saves.length > 0) {
        setInfo({ hasSave: true, summary: `${saves.length} slot save lama` });
      } else {
        setInfo({ hasSave: false, summary: null });
      }
    } catch {
      setInfo({ hasSave: false, summary: null });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onChange = () => refresh();
    window.addEventListener(CAREER_CHANGED_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(CAREER_CHANGED_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [refresh]);

  return { ...info, refresh };
}

function LegacyScreen() {
  // Link rute lama dibuka DARI shell (?shell=1): halaman dibungkus
  // GameLegacyWrapper (sidebar vertikal + tombol "Back to Title").
  // Dibuka langsung via URL, halaman yang sama dibungkus wrapper juga
  // (GELOMBANG 2: Nav horizontal sudah dihapus — tidak ada lagi Nav
  // website di rute mana pun).
  const links: { href: string; label: string }[] = [
    { href: "/play?shell=1", label: "Play Center" },
    { href: "/creator?shell=1", label: "Manager Creator" },
    { href: "/career?shell=1", label: "Karier" },
    { href: "/squad?shell=1", label: "Skuad" },
    { href: "/players?shell=1", label: "Database Pemain" },
    { href: "/tactics?shell=1", label: "Taktik" },
    { href: "/training?shell=1", label: "Latihan" },
    { href: "/saves?shell=1", label: "Save Game" },
  ];
  return (
    <div
      className="cl-placeholder"
      data-testid="legacy-screen"
      // HP landscape pendek (844×390): padding 80px/40px bawaan
      // .cl-placeholder membuat heading + 8 link tidak muat tanpa scroll
      // panjang — rapatkan padding vertikal (layout saja, bukan perilaku).
      style={{ paddingTop: 24, paddingBottom: 24 }}
    >
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>Mode Klasik</h2>
      <p>
        Semua fitur Phase 1–2 tetap berfungsi di rute lamanya. Pilih salah
        satu:
      </p>
      <ul
        className="cl-load-list"
        // 2 kolom supaya 8 link tersusun dalam 4 baris dan muat di
        // viewport landscape pendek tanpa tumpukan.
        style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}
      >
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="cl-placeholder-link"
              // AKAR BUG: <a> itu inline — padding vertikal 12px dari
              // .cl-placeholder-link TIDAK menambah tinggi baris grid
              // (baris hanya setinggi line-height teks), jadi pil meluber
              // ~12px ke atas/bawah dan menumpuk pil tetangga.
              // display:block membuat <li> setinggi pil penuh.
              style={{ display: "block", textAlign: "center" }}
            >
              {l.label} →
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- wrapper ---------------- */

/**
 * Layar judul (title) — BENAR-BENAR berbeda dari main menu (temuan live
 * #2, diagnosis Batch 12): dulu "title" dan "menu" me-render MainMenu
 * yang sama persis, jadi onNavigate("title") ("Back to Title") tidak
 * mengubah apa pun yang terlihat. Layar ini hanya logo + ajakan masuk —
 * tanpa tile menu, tanpa Continue, tanpa banner — dan klik di mana saja
 * / Enter / tombol "Masuk" → main menu. Memakai kelas .cl-menu yang
 * sama (background stadion + scrim) supaya tampil konsisten, tapi
 * kontennya jelas bukan menu.
 */
function TitleScreen({ onEnter }: { onEnter: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onEnter();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnter]);

  return (
    <div
      className="cl-menu"
      role="region"
      aria-label="Layar judul COACHLINE"
      data-testid="title-screen"
      onClick={onEnter}
      style={{ cursor: "pointer" }}
    >
      <div aria-hidden className="cl-menu-bg">
        <img
          src="/modes/floodlights-twilight.jpg"
          alt=""
          className="cl2-menu-photo"
        />
        <div className="cl-menu-scrim" />
      </div>
      <div
        className="cl-menu-inner"
        style={{ alignItems: "center", textAlign: "center" }}
      >
        <p className="cl-menu-eyebrow">Real Football Manager</p>
        <h1 className="cl-menu-logo">
          Coach<span>line</span>
        </h1>
        <p className="cl-menu-season">
          Musim 2026/27 · 7.977 pemain · 250 klub · 13 liga
        </p>
        <button
          type="button"
          className="cl-menu-play"
          data-testid="title-enter"
          style={{ width: "auto", minWidth: 320 }}
          onClick={(e) => {
            e.stopPropagation();
            onEnter();
          }}
        >
          Masuk ke Menu Utama →
        </button>
        <p className="cl-menu-season">
          Tekan di mana saja atau Enter untuk masuk
        </p>
      </div>
    </div>
  );
}

const NO_BACK: readonly GameScreen[] = ["intro", "title", "menu"];

export interface GameScreenProps {
  state: ScreenState;
  ready: boolean;
  goTo: (screen: GameScreen) => void;
  back: () => void;
}

/**
 * GameScreenView — versi presentasional GameScreen yang menerima state
 * + navigasi dari luar (page.tsx mengangkat useGameScreens() supaya
 * AppSidebar bisa memakai state yang sama). Default export GameScreen
 * di bawah tetap memanggil useGameScreens() sendiri, jadi pemakaian
 * lama `<GameScreen />` tanpa props tetap berfungsi.
 *
 * TRANSISI SLIDE BERARAH (GELOMBANG 2): arah navigasi dilacak di ref
 * lokal — goTo = maju (+1, layar baru masuk dari kanan, layar lama
 * keluar ke kiri), back = mundur (-1, sebaliknya). screens.ts TIDAK
 * diubah (API useGameScreens tetap sama); arah hanya hidup di view
 * ini. prefers-reduced-motion → hanya opacity, tanpa x.
 */
export function GameScreenView({ state, ready, goTo, back }: GameScreenProps) {
  const dirRef = useRef(1);
  const reduceMotion = useReducedMotion();
  const goForward = useCallback(
    (screen: GameScreen) => {
      dirRef.current = 1;
      goTo(screen);
    },
    [goTo],
  );
  const goBackDir = useCallback(() => {
    dirRef.current = -1;
    back();
  }, [back]);
  const saveInfo = useSaveInfo();
  const screen = state.current;
  // Batch 1 ROOT: tiap ganti layar (mis. kembali ke menu setelah wizard
  // / migrasi) baca ulang save info — Continue tidak basi.
  useEffect(() => {
    saveInfo.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);
  // Kepadatan UI game-wide (F3 Settings): dibaca sekali saat mount,
  // diubah dari SettingsScreen, dipasang sebagai kelas di root.
  const [gfx, setGfx] = useState<GameGraphicsSettings>(() =>
    loadGameGraphicsSettings(),
  );
  useEffect(() => {
    setGfx(loadGameGraphicsSettings());
  }, []);
  const handleGfxChange = useCallback((next: GameGraphicsSettings) => {
    setGfx(saveGameGraphicsSettings(next));
  }, []);

  // Scroll-reset (V2 must-fix #10): `.cl-game-screen` adalah SATU-SATUNYA
  // scroll container shell; client-side navigation mempertahankan
  // scrollTop sehingga layar bisa mendarat tergulir melewati pitch /
  // header (844×390). Reset di onExitComplete AnimatePresence — yaitu
  // tepat saat layar lama selesai keluar dan layar baru ter-mount —
  // supaya layar lama tidak melonjak ke atas selama animasi keluarnya
  // dan transisi framer-motion tidak terganggu. Reset memakai
  // behavior "instant" agar tidak ada animasi gulir yang terlihat.
  // TIDAK ada layar shell yang sengaja memulihkan posisi scroll, jadi
  // tidak ada pengecualian (scrollIntoView di
  // src/app/analysis/match/[id]/page.tsx:539 adalah rute legacy di
  // luar shell dan tidak tersentuh reset ini).
  const screenRef = useRef<HTMLDivElement | null>(null);
  const resetScreenScroll = useCallback(() => {
    screenRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const showBack = !NO_BACK.includes(screen);

  const renderScreen = () => {
    switch (screen) {
      case "intro":
        return (
          <Intro
            onDone={() => {
              gameSound.playConfirm();
              goForward("menu");
            }}
          />
        );
      case "title":
        // Layar judul tersendiri — BUKAN MainMenu (temuan live #2).
        return <TitleScreen onEnter={() => goForward("menu")} />;
      case "menu":
        return (
          <MainMenu
            onNavigate={goForward}
            hasSave={saveInfo.hasSave}
            saveSummary={saveInfo.summary}
          />
        );
      case "modes":
        return <ModeSelector onNavigate={goForward} />;
      case "career-wizard":
        // F3: wizard 13 langkah NYATA di dalam shell (bukan placeholder).
        // Selesai wizard → hub di dalam shell (tanpa navigasi URL).
        return (
          <GameCareerWizard
            onStarted={() => goForward("career-hub")}
            onOpenHub={() => goForward("career-hub")}
          />
        );
      case "career-hub":
        // F3 + F1: hub NYATA di dalam shell. Tanpa karier game tapi ada
        // karier legacy → panel migrasi satu klik (key lama utuh).
        return <GameCareerHubRoute />;
      case "dressing-room":
        // FM VIDEO REBUILD B2-G: Ruang Ganti — team talk, shouts,
        // dynamics, talk to player. Dibangun dari TeamTalkModal +
        // lib/coach/tweaks; efeknya dicatat di log ruang ganti (lihat
        // layar untuk batasan jujur vs engine live).
        // Latar foto (ITEM 2, 3 Des 2026): sama seperti rute
        // /game/dressing-room — shell sebelumnya me-render layar
        // langsung tanpa pembungkus PhotoBackdrop.
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/locker-room-empty.jpg"
              credit="Foto: ubeyde oral / Pexels"
            />
            <div className="cl-photo-screen-content">
              <DressingRoomScreen />
            </div>
          </div>
        );
      case "quickplay":
        // F3: Quick Play NYATA di dalam shell (QUICKPLAY-WATCH).
        // START MATCH membuka match shell Phase 2 (/match/[id] atau
        // /match/direct/[id]) — matchday shell belum ada (dependensi
        // Gelombang 2/3), dicatat jujur di layar Quick Play.
        // Latar foto (ITEM 2, 3 Des 2026): sama seperti rute
        // /game/quickplay.
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/free-kick.jpg"
              credit="Foto: Franco Monsalvo / Pexels"
            />
            <div className="cl-photo-screen-content">
              <QuickPlayScreen />
            </div>
          </div>
        );
      case "myclub":
        // F3 (INTEGRATE-A): My Club NYATA di dalam shell — wizard 10
        // langkah + Club Hub (bukan placeholder). Bila sudah ada klub
        // aktif, layar lanjutkan klub yang sama seperti rute /game/myclub.
        return <GameMyClubRoute />;
      case "player-career":
        // F3 (INTEGRATE-A): Player Career NYATA di dalam shell — Creator
        // 3D + Hub (latihan, transfer, timnas).
        return <GamePlayerCareerRoute />;
      case "challenge":
        // Latar foto (ITEM 2, 3 Des 2026): sama seperti rute
        // /game/challenge.
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/trophy-team.jpg"
              credit="Foto: Anastasia Shuraeva / Pexels"
            />
            <div className="cl-photo-screen-content">
              <ChallengeScreen />
            </div>
          </div>
        );
      case "training":
        // Latar foto (ITEM 2, 3 Des 2026): sama seperti rute
        // /game/training.
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/training-team.jpg"
              credit="Foto: Franco Monsalvo / Pexels"
            />
            <div className="cl-photo-screen-content">
              <TrainingScreen />
            </div>
          </div>
        );
      case "watch":
        // F3 (INTEGRATE-A): Watch Match NYATA di dalam shell — replay +
        // highlights + statistik dari laga tersimpan (bila belum ada laga,
        // state kosong yang jujur, bukan dummy).
        // Latar foto (Sisa Visual, 3 Des 2026): sama seperti kartu mode
        // Watch (ModeArt: /modes/stadium-night-crowd.jpg).
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/stadium-night-crowd.jpg"
              credit="Foto: Pexels"
            />
            <div className="cl-photo-screen-content">
              <WatchScreen />
            </div>
          </div>
        );
      case "online":
        // F3 (INTEGRATE-A): Online NYATA di dalam shell — Draft Arena
        // lokal + Private Room. Vs pemain nyata tetap jujur "Segera
        // Hadir — Butuh Server" DI DALAM layar ini (tanpa server nyata
        // tidak ada matchmaking palsu).
        // Latar foto (ITEM 2, 3 Des 2026): sama seperti rute
        // /game/online.
        return (
          <div className="cl-photo-screen">
            <PhotoBackdrop
              src="/modes/fans-stadium.jpg"
              credit="Foto: Sami TÜRK / Pexels"
            />
            <div className="cl-photo-screen-content">
              <OnlineScreen />
            </div>
          </div>
        );
      case "legends":
        // F3 (INTEGRATE-A): Legends Collection NYATA di dalam shell —
        // 63 legenda + 10 skuad historis + Classic Match playable.
        return (
          <LegendsCollection legends={LEGENDS} squads={HISTORICAL_SQUADS} />
        );
      case "settings":
        return <SettingsScreen gfx={gfx} onGfxChange={handleGfxChange} />;
      case "profile":
        return <ProfileScreen />;
      case "load":
        return <LoadScreen onOpenCareerHub={() => goForward("career-hub")} />;
      case "legacy":
        return <LegacyScreen />;
      default:
        return (
          <PlaceholderScreen
            title="Layar belum dikenal"
            body="State layar tidak valid — kembali ke main menu."
          />
        );
    }
  };

  return (
    <div
      ref={screenRef}
      className={`cl-game-screen ${uiDensityClass(gfx.uiDensity)}${showBack ? " cl-has-back" : ""}`}
      data-testid="game-screen"
      data-screen={screen}
      data-ui-density={gfx.uiDensity}
    >
      {/* Back pill in-flow (V2 must-fix #6): dirender SEBELUM layar dan
          position: sticky (lihat game.css) — mereservasi ruang di zona
          header sehingga heading layar tidak pernah tertutup pill, di
          844×390 maupun 1280×720. Tetap SATU tombol kembali per layar,
          tetap terlihat + bisa diketuk saat konten di-scroll. */}
      {showBack ? (
        <button
          type="button"
          className="cl-back-btn"
          data-testid="game-back"
          aria-label="Kembali"
          onClick={goBackDir}
        >
          ← Kembali
        </button>
      ) : null}

      <AnimatePresence mode="wait" onExitComplete={resetScreenScroll}>
        <motion.div
          key={ready ? screen : "boot"}
          className="cl-screen-motion"
          initial={{ opacity: 0, x: reduceMotion ? 0 : dirRef.current * 48 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: reduceMotion ? 0 : dirRef.current * -48 }}
          transition={{ duration: 0.25, ease: [0.2, 0.7, 0.3, 1] }}
        >
          {renderScreen()}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Pemakaian lama: <GameScreen /> tanpa props — state machine milik
 *  komponen sendiri. page.tsx memakai GameScreenView + useGameScreens
 *  yang diangkat supaya AppSidebar berbagi state yang sama. */
export default function GameScreen() {
  const { state, ready, goTo, back } = useGameScreens();
  return <GameScreenView state={state} ready={ready} goTo={goTo} back={back} />;
}
