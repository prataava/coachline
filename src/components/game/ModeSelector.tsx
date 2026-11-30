// COACHLINE Phase 3 — Mode selector horizontal (INTRO-MENU + INTEGRATE-A).
// Panels/carousel: bisa digeser (scroll/drag), tombol panah, keyboard
// (←/→/Enter). 9 mode, tiap mode artwork CSS/SVG original + judul +
// deskripsi + info singkat. Semua 9 mode kini membuka layar NYATA di
// dalam shell (INTEGRATE-A F3): Manager Career, Player Career, My Club,
// Quick Play, Online (Draft Arena lokal + Private Room; vs pemain nyata
// tetap jujur "Segera Hadir — Butuh Server" DI DALAM layar online),
// Challenge, Training, Watch, Legends. Mode yang belum dibangun di
// gelombang ini tampil JUJUR "Segera Hadir" dan TIDAK bisa diklik masuk
// — saat ini tidak ada mode seperti itu lagi; cabang itu dipertahankan
// sebagai pengaman bila satu mode dimatikan lagi.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameScreen } from "@/lib/game/screens";
import { gameSound } from "./sound-shim";

export type GameModeId =
  | "manager-career"
  | "player-career"
  | "myclub"
  | "quickplay"
  | "online"
  | "challenge"
  | "training"
  | "watch"
  | "legends";

export interface GameMode {
  id: GameModeId;
  title: string;
  tagline: string;
  description: string;
  info: string;
  /** Screen tujuan bila mode sudah tersedia. */
  target: GameScreen;
  /** true = bisa dimainkan sekarang; false = "Segera Hadir — Gelombang 2". */
  available: boolean;
  /** Gradient artwork (CSS murni, identitas Touchline). */
  art: string;
  /** Monogram lencana (bukan emoji — standar fotorealistik: tanpa ikon kartun). */
  monogram: string;
}

export const GAME_MODES: readonly GameMode[] = [
  {
    id: "manager-career",
    title: "Manager Career",
    tagline: "Club · International · Unemployed",
    description:
      "Bangun karier pelatih dari nol sampai legenda: pilih klub, susun taktik, latih skuad, dan menangkan pertandingan.",
    info: "Wizard 13 langkah · 250 klub · 13 liga",
    target: "career-wizard",
    available: true,
    art: "linear-gradient(150deg,#0c612c,#22b45c 55%,#0a2e1a)",
    monogram: "MC",
  },
  {
    id: "player-career",
    title: "Player Career",
    tagline: "Player Creator · Kontrak · Timnas",
    description:
      "Jalani karier sebagai pemain: akademi awal, kontrak, latihan, persaingan posisi, transfer, cedera, dan panggilan timnas.",
    info: "Creator 3D · Latihan · Transfer · Timnas",
    target: "player-career",
    available: true,
    art: "linear-gradient(150deg,#123a5c,#2f7fc4 55%,#0a1a2e)",
    monogram: "PC",
  },
  {
    id: "myclub",
    title: "My Club",
    tagline: "Create Your Club",
    description:
      "Bangun klubmu sendiri: nama, logo original, warna kit, stadion, fasilitas, keuangan awal, dan skuad.",
    info: "Wizard 10 langkah · Logo original · Stadion sendiri · Club Hub",
    target: "myclub",
    available: true,
    art: "linear-gradient(150deg,#4a2c12,#c47f2f 55%,#241203)",
    monogram: "MY",
  },
  {
    id: "quickplay",
    title: "Quick Play",
    tagline: "Friendly · Direct Play · Coach Match",
    description:
      "Langsung main: pertandingan persahabatan 11v11 lawan AI, Direct Play, Coach Match, atau adu penalti.",
    info: "Engine live · AI lawan · 4x speed",
    target: "quickplay",
    available: true,
    art: "linear-gradient(150deg,#0c5c46,#1fb98a 55%,#062b21)",
    monogram: "QP",
  },
  {
    id: "online",
    title: "Online",
    tagline: "Versus · Liga Manajer · Draft Arena",
    description:
      "Main lawan pelatih lain: Online Friendly, Versus, Manager League, Draft Arena, dan turnamen. Tanpa server nyata, mode ini tidak dipalsukan.",
    info: "Draft Arena lokal bisa dimainkan · Vs pemain nyata: Segera Hadir (butuh server)",
    target: "online",
    available: true,
    art: "linear-gradient(150deg,#3a2c5c,#7c5cc4 55%,#170f2e)",
    monogram: "ON",
  },
  {
    id: "challenge",
    title: "Challenge",
    tagline: "Avoid Relegation · Underdog · World Cup",
    description:
      "Skenario menantang: selamat dari degradasi, krisis cedera, menangkan liga sebagai underdog, atau bawa timnas juara dunia.",
    info: "Gelombang 2 · 5 skenario bisa dimainkan",
    target: "challenge",
    available: true,
    art: "linear-gradient(150deg,#5c1212,#c42f2f 55%,#2e0505)",
    monogram: "CH",
  },
  {
    id: "training",
    title: "Training & Practice",
    tagline: "Shooting · Free Kick · Penalty",
    description:
      "Asah kemampuan: latihan individu/tim/taktik, tembakan, tendangan bebas, penalti, dan latihan kiper.",
    info: "Gelombang 2 · Latihan mengubah atribut",
    target: "training",
    available: true,
    art: "linear-gradient(150deg,#5c4a12,#c4a72f 55%,#2e2505)",
    monogram: "TR",
  },
  {
    id: "watch",
    title: "Watch Match",
    tagline: "Replay · Highlights · Tactical View",
    description:
      "Tonton ulang pertandingan: full match replay, highlights, tactical view, statistik, dan performa pemain.",
    info: "Replay + highlights + statistik dari laga tersimpan",
    target: "watch",
    available: true,
    art: "linear-gradient(150deg,#12283a,#3a6f8f 55%,#071420)",
    monogram: "WM",
  },
  {
    id: "legends",
    title: "Legends",
    tagline: "Koleksi Legenda · Skuad Historis · Classic Match",
    description:
      "Koleksi 63 legenda sepak bola dunia dan 10 skuad historis: jelajahi prestasi dan sumbernya, lalu mainkan Classic Match lewat engine live.",
    info: "63 legenda · 10 skuad historis · Classic Match playable",
    target: "legends",
    available: true,
    art: "linear-gradient(150deg,#5c4a12,#d4af37 55%,#2e2505)",
    monogram: "LG",
  },
] as const;

export default function ModeSelector({
  onNavigate,
}: {
  onNavigate: (screen: GameScreen) => void;
}) {
  const [selected, setSelected] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const mode = GAME_MODES[selected];

  const scrollTo = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.children[index] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, []);

  const select = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(GAME_MODES.length - 1, index));
      setSelected(clamped);
      scrollTo(clamped);
    },
    [scrollTo],
  );

  const activate = useCallback(
    (m: GameMode) => {
      if (!m.available) {
        // Jujur: tidak navigasi — panel info di bawah menjelaskan status.
        gameSound.playBack();
        return;
      }
      gameSound.playConfirm();
      onNavigate(m.target);
    },
    [onNavigate],
  );

  // Keyboard: panah geser, Enter aktifkan mode terpilih.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        select(selected + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        select(selected - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        activate(GAME_MODES[selected]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, select, activate]);

  return (
    <div
      className="cl-modes"
      role="region"
      aria-label="Pilih mode permainan"
      data-testid="mode-selector"
    >
      <header className="cl-modes-header">
        <p className="cl-modes-eyebrow">Pilih Mode</p>
        <h2 className="cl-modes-title">Mau main apa hari ini?</h2>
        <p className="cl-modes-hint">
          Geser, pakai panah ← →, atau tombol di bawah.
        </p>
      </header>

      <div className="cl-modes-carousel">
        <button
          type="button"
          className="cl-modes-arrow"
          data-testid="modes-prev"
          aria-label="Mode sebelumnya"
          disabled={selected === 0}
          onClick={() => {
            gameSound.playClick();
            select(selected - 1);
          }}
        >
          ‹
        </button>

        <div
          ref={trackRef}
          className="cl-modes-track"
          role="listbox"
          aria-label="Mode permainan"
          aria-activedescendant={`mode-${mode.id}`}
        >
          {GAME_MODES.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="option"
              id={`mode-${m.id}`}
              aria-selected={i === selected}
              data-testid={`mode-${m.id}`}
              data-available={m.available}
              className={`cl-mode-card ${i === selected ? "cl-mode-card-active" : ""}`}
              style={{ background: m.art }}
              onClick={() => {
                setSelected(i);
                gameSound.playClick();
              }}
              onDoubleClick={() => activate(m)}
            >
              <span className="cl-mode-card-icon" aria-hidden>
                {m.monogram}
              </span>
              <span className="cl-mode-card-title">{m.title}</span>
              <span className="cl-mode-card-tagline">{m.tagline}</span>
              {!m.available ? (
                <span className="cl-mode-card-badge">Segera Hadir · Gel. 2</span>
              ) : (
                <span className="cl-mode-card-badge cl-mode-card-badge-live">
                  Main Sekarang
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="cl-modes-arrow"
          data-testid="modes-next"
          aria-label="Mode berikutnya"
          disabled={selected === GAME_MODES.length - 1}
          onClick={() => {
            gameSound.playClick();
            select(selected + 1);
          }}
        >
          ›
        </button>
      </div>

      {/* Panel detail mode terpilih */}
      <section
        className="cl-modes-detail"
        aria-live="polite"
        data-testid="mode-detail"
      >
        <h3>{mode.title}</h3>
        <p className="cl-modes-detail-desc">{mode.description}</p>
        <p className="cl-modes-detail-info">{mode.info}</p>
        {mode.available ? (
          <button
            type="button"
            className="cl-modes-enter"
            data-testid="mode-enter"
            onClick={() => activate(mode)}
          >
            Masuk {mode.title} →
          </button>
        ) : (
          <p className="cl-modes-coming" data-testid="mode-coming-soon">
            Segera Hadir — mode ini belum dibangun; tidak ada layar kosong
            atau permainan palsu di sini.
          </p>
        )}
      </section>

      <div className="cl-modes-dots" aria-hidden>
        {GAME_MODES.map((m, i) => (
          <span
            key={m.id}
            className={i === selected ? "cl-modes-dot-active" : ""}
            onClick={() => select(i)}
          />
        ))}
      </div>
    </div>
  );
}
