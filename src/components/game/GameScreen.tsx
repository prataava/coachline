// COACHLINE Phase 3 — GameScreen wrapper (INTRO-MENU).
// Transisi antar layar (framer-motion AnimatePresence) + tombol kembali
// konsisten di tiap layar (kecuali intro / title / menu). Layar yang
// belum dibangun agen lain tampil sebagai layar info JUJUR (bukan layar
// kosong) dengan tautan ke rute lama yang masih berfungsi, bila ada.
//
// Hook useGameScreens: state machine + persist layar terakhir.
// Inisialisasi di useEffect (bukan saat render) supaya SSR dan
// hydrasi pertama sama-sama "intro" — tidak ada hydration mismatch.
"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import {
  createInitialState,
  goBack,
  navigate,
  resolveInitialState,
  type GameScreen,
  type ScreenState,
} from "@/lib/game/screens";
import { loadCareer, loadSaves } from "@/lib/store/career-store";
import {
  listGameCareerSlots,
  loadActiveGameCareer,
} from "@/lib/game/career-store";
import {
  loadGameGraphicsSettings,
  saveGameGraphicsSettings,
  uiDensityClass,
  type GameGraphicsSettings,
  type UiDensity,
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
    gameSound.playBack();
    setState((s) => goBack(s));
  }, []);

  return { state, ready, goTo, back };
}

/** Save karier terdeteksi dari key BARU dulu, lalu key lama (F1).
 *  Continue aktif bila ada karier yang benar-benar bisa dibuka hub:
 *  karier game aktif/slot game, ATAU karier legacy (hub menawarkan
 *  migrasi satu klik). Key lama dibaca, TIDAK dihapus/diubah. */
function useSaveInfo() {
  const [info, setInfo] = useState<{
    hasSave: boolean;
    summary: string | null;
  }>({ hasSave: false, summary: null });
  useEffect(() => {
    try {
      const active = loadActiveGameCareer();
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
      const career = loadCareer();
      const saves = loadSaves();
      if (career) {
        setInfo({
          hasSave: true,
          summary: `${career.manager.name} · ${career.contract.clubId} · ${career.season} (lama — bisa dimigrasikan)`,
        });
      } else if (saves.length > 0) {
        setInfo({ hasSave: true, summary: `${saves.length} slot save lama` });
      }
    } catch {
      setInfo({ hasSave: false, summary: null });
    }
  }, []);
  return info;
}

/* ---------------- layar info jujur (placeholder) ---------------- */

function PlaceholderScreen({
  title,
  body,
  owner,
  legacyHref,
  legacyLabel,
}: {
  title: string;
  body: string;
  /** Agen/gelombang yang membangun layar ini. */
  owner: string;
  legacyHref?: string;
  legacyLabel?: string;
}) {
  return (
    <div className="cl-placeholder" data-testid="placeholder-screen">
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>{title}</h2>
      <p>{body}</p>
      <p className="cl-placeholder-owner">Status: {owner}</p>
      {legacyHref ? (
        <Link href={legacyHref} className="cl-placeholder-link">
          {legacyLabel ?? "Buka versi lama yang masih berfungsi"} →
        </Link>
      ) : null}
    </div>
  );
}

function LoadScreen({ onOpenCareerHub }: { onOpenCareerHub?: () => void }) {
  const [slots, setSlots] = useState<
    { slot: number; label: string }[]
  >([]);
  const [gameSlots, setGameSlots] = useState<
    { slot: number; label: string }[]
  >([]);
  useEffect(() => {
    try {
      setSlots(
        loadSaves().map((s) => ({
          slot: s.slot,
          label: `Slot ${s.slot} — ${s.career.manager.name} · ${s.career.contract.clubId}`,
        })),
      );
      setGameSlots(
        listGameCareerSlots().map((s) => ({
          slot: s.slot,
          label: `Slot ${s.slot} — ${s.managerName} · ${s.clubName ?? "Tanpa Klub"}`,
        })),
      );
    } catch {
      setSlots([]);
      setGameSlots([]);
    }
  }, []);
  return (
    <div className="cl-placeholder" data-testid="load-screen">
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>Load Game</h2>
      {gameSlots.length > 0 ? (
        <>
          <p>Karier game (format baru):</p>
          <ul className="cl-load-list">
            {gameSlots.map((s) => (
              <li key={s.slot}>
                <button
                  type="button"
                  className="cl-placeholder-link"
                  data-testid={`load-game-slot-${s.slot}`}
                  onClick={() => onOpenCareerHub?.()}
                >
                  {s.label} →
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {slots.length === 0 && gameSlots.length === 0 ? (
        <p>
          Belum ada save game. Mulai New Game dulu — save akan muncul di sini.
        </p>
      ) : slots.length > 0 ? (
        <>
          <p>Save lama (Phase 1–2):</p>
          <ul className="cl-load-list">
            {slots.map((s) => (
              <li key={s.slot}>
                <Link href="/saves" className="cl-placeholder-link">
                  {s.label} →
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="cl-placeholder-owner">
        Save lama (coachline:saves) dibaca apa adanya — tidak dihapus.
        Karier game tersimpan di coachline:game:career:*.
      </p>
    </div>
  );
}

/* Settings game sungguhan (F3/F5a): suara + kualitas grafis (PERF) +
   kepadatan UI Compact/Standard/Expanded yang benar-benar mengubah
   density layar (kelas cl-density-* di root GameScreen). Tersimpan di
   coachline:game:graphics dan tersinkron ke pengaturan stadion 3D. */
const GRAPHICS_MODES = ["auto", "low", "medium", "high", "ultra"] as const;
const DENSITIES: UiDensity[] = ["compact", "standard", "expanded"];

function SettingsScreen({
  gfx,
  onGfxChange,
}: {
  gfx: GameGraphicsSettings;
  onGfxChange: (next: GameGraphicsSettings) => void;
}) {
  const [soundOn, setSoundOn] = useState(true);
  const [savedNote, setSavedNote] = useState(false);
  useEffect(() => {
    setSoundOn(gameSound.isEnabled());
  }, []);
  const update = (patch: Partial<GameGraphicsSettings>) => {
    onGfxChange({ ...gfx, ...patch });
    setSavedNote(true);
  };
  return (
    <div className="cl-placeholder" data-testid="settings-screen">
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>Settings</h2>
      <label className="cl-settings-row">
        <span>Sound effect</span>
        <button
          type="button"
          role="switch"
          aria-checked={soundOn}
          data-testid="sound-toggle"
          className="cl-settings-toggle"
          onClick={() => {
            const next = !soundOn;
            gameSound.setEnabled(next);
            setSoundOn(next);
            if (next) gameSound.playClick();
          }}
        >
          {soundOn ? "ON" : "OFF"}
        </button>
      </label>
      <div className="cl-settings-row">
        <span>Kualitas grafis</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {GRAPHICS_MODES.map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`graphics-mode-${m}`}
              aria-pressed={gfx.qualityMode === m}
              className="cl-settings-toggle"
              style={
                gfx.qualityMode === m
                  ? { background: "var(--cl-pitch-bright)", color: "#06130b" }
                  : undefined
              }
              onClick={() =>
                update({
                  qualityMode: m,
                  quality: m === "auto" ? gfx.quality : m,
                })
              }
            >
              {m === "auto" ? "Auto" : m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <p className="cl-placeholder-owner">
        Kualitas grafis tersimpan dan tersinkron ke pengaturan stadion 3D
        (key coachline:graphics). Saat ini:{" "}
        <strong data-testid="graphics-current">
          {gfx.qualityMode === "auto"
            ? `Auto (kualitas dasar ${gfx.quality})`
            : gfx.qualityMode}
        </strong>
      </p>
      <div className="cl-settings-row">
        <span>Kepadatan UI</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {DENSITIES.map((d) => (
            <button
              key={d}
              type="button"
              data-testid={`ui-density-${d}`}
              aria-pressed={gfx.uiDensity === d}
              className="cl-settings-toggle"
              style={
                gfx.uiDensity === d
                  ? { background: "var(--cl-pitch-bright)", color: "#06130b" }
                  : undefined
              }
              onClick={() => update({ uiDensity: d })}
            >
              {d === "compact"
                ? "Compact"
                : d === "standard"
                  ? "Standard"
                  : "Expanded"}
            </button>
          ))}
        </div>
      </div>
      <p className="cl-placeholder-owner">
        Kepadatan UI mengubah ukuran tombol dan jarak antar elemen di
        seluruh layar game (kelas{" "}
        <code>{uiDensityClass(gfx.uiDensity)}</code>). Saat ini:{" "}
        <strong data-testid="ui-density-current">{gfx.uiDensity}</strong>
        {savedNote ? " — tersimpan." : ""}
      </p>
      <p className="cl-placeholder-owner">
        Pengaturan bahasa, kontrol keyboard, dan aksesibilitas mengikuti
        Gelombang 3 (rute lama /play/controls tetap berfungsi).
      </p>
    </div>
  );
}

function LegacyScreen() {
  // Link rute lama dibuka DARI shell (?shell=1): Nav website tidak
  // di-mount (NavGate) dan halaman menampilkan "Back to Title"
  // (GameLegacyWrapper). Dibuka langsung via URL, Nav tetap ada.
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
    <div className="cl-placeholder" data-testid="legacy-screen">
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>Mode Klasik</h2>
      <p>
        Semua fitur Phase 1–2 tetap berfungsi di rute lamanya. Pilih salah
        satu:
      </p>
      <ul className="cl-load-list">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="cl-placeholder-link">
              {l.label} →
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- wrapper ---------------- */

const NO_BACK: readonly GameScreen[] = ["intro", "title", "menu"];

export default function GameScreen() {
  const { state, ready, goTo, back } = useGameScreens();
  const saveInfo = useSaveInfo();
  const screen = state.current;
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

  const renderScreen = () => {
    switch (screen) {
      case "intro":
        return (
          <Intro
            onDone={() => {
              gameSound.playConfirm();
              goTo("menu");
            }}
          />
        );
      case "title":
      case "menu":
        return (
          <MainMenu
            onNavigate={goTo}
            hasSave={saveInfo.hasSave}
            saveSummary={saveInfo.summary}
          />
        );
      case "modes":
        return <ModeSelector onNavigate={goTo} />;
      case "career-wizard":
        // F3: wizard 13 langkah NYATA di dalam shell (bukan placeholder).
        // Selesai wizard → hub di dalam shell (tanpa navigasi URL).
        return (
          <GameCareerWizard
            onStarted={() => goTo("career-hub")}
            onOpenHub={() => goTo("career-hub")}
          />
        );
      case "career-hub":
        // F3 + F1: hub NYATA di dalam shell. Tanpa karier game tapi ada
        // karier legacy → panel migrasi satu klik (key lama utuh).
        return <GameCareerHubRoute />;
      case "quickplay":
        // F3: Quick Play NYATA di dalam shell (QUICKPLAY-WATCH).
        // START MATCH membuka match shell Phase 2 (/match/[id] atau
        // /match/direct/[id]) — matchday shell belum ada (dependensi
        // Gelombang 2/3), dicatat jujur di layar Quick Play.
        return <QuickPlayScreen />;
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
        return <ChallengeScreen />;
      case "training":
        return <TrainingScreen />;
      case "watch":
        // F3 (INTEGRATE-A): Watch Match NYATA di dalam shell — replay +
        // highlights + statistik dari laga tersimpan (bila belum ada laga,
        // state kosong yang jujur, bukan dummy).
        return <WatchScreen />;
      case "online":
        // F3 (INTEGRATE-A): Online NYATA di dalam shell — Draft Arena
        // lokal + Private Room. Vs pemain nyata tetap jujur "Segera
        // Hadir — Butuh Server" DI DALAM layar ini (tanpa server nyata
        // tidak ada matchmaking palsu).
        return <OnlineScreen />;
      case "legends":
        // F3 (INTEGRATE-A): Legends Collection NYATA di dalam shell —
        // 63 legenda + 10 skuad historis + Classic Match playable.
        return (
          <LegendsCollection legends={LEGENDS} squads={HISTORICAL_SQUADS} />
        );
      case "settings":
        return <SettingsScreen gfx={gfx} onGfxChange={handleGfxChange} />;
      case "profile":
        return (
          <PlaceholderScreen
            title="Profile"
            body="Profil manajer (riwayat karier, trofi, reputasi) mengikuti hub karier — Gelombang 1/3."
            owner="Gelombang 1/3 — CAREER"
            legacyHref="/creator"
            legacyLabel="Buka Manager Creator (versi lama)"
          />
        );
      case "load":
        return <LoadScreen onOpenCareerHub={() => goTo("career-hub")} />;
      case "legacy":
        return <LegacyScreen />;
      default:
        return (
          <PlaceholderScreen
            title="Layar belum dikenal"
            body="State layar tidak valid — kembali ke main menu."
            owner="INTRO-MENU"
          />
        );
    }
  };

  return (
    <div
      className={`cl-game-screen ${uiDensityClass(gfx.uiDensity)}`}
      data-testid="game-screen"
      data-screen={screen}
      data-ui-density={gfx.uiDensity}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={ready ? screen : "boot"}
          className="cl-screen-motion"
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.015 }}
          transition={{ duration: 0.22, ease: [0.2, 0.7, 0.3, 1] }}
        >
          {renderScreen()}
        </motion.div>
      </AnimatePresence>

      {!NO_BACK.includes(screen) ? (
        <button
          type="button"
          className="cl-back-btn"
          data-testid="game-back"
          aria-label="Kembali"
          onClick={back}
        >
          ← Kembali
        </button>
      ) : null}
    </div>
  );
}
