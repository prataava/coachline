// COACHLINE — Mode selector (Wave B2-A, FM VIDEO REBUILD).
// SEMUA 9 mode tampil sekaligus dalam grid landscape (5 + 4) —
// BUKAN carousel yang terpotong di kanan (cacat audit: "Training"
// hanya sebagian, scrollbar abu-abu, ruang hitam besar). Semua kartu
// terlihat sekaligus, jadi tidak ada paginasi yang menyembunyikan
// mode dan tidak ada scroll horizontal. Tiap kartu berilustrasi
// (ModeArt SVG original) + label kata penuh — TANPA warna flat,
// TANPA singkatan 2 huruf "MC/PC/MY/QP/ON/CH", TANPA pola titik.
// Teks kartu membungkus penuh (tidak terpotong "Skuad Historis ·").
// Petunjuk abu-abu lama diganti chip tombol keyboard bergaya game.
// Navigasi: klik pilih, klik ganda / Enter masuk, panah ← → ±1,
// ↑ ↓ lompat satu baris (5 kolom).
"use client";

import { useCallback, useEffect, useState } from "react";
import type { GameScreen } from "@/lib/game/screens";
import { joinWithSpaces } from "@/lib/game/format";
import { GameButton } from "@/components/game/ui-kit";
import { gameSound } from "./sound-shim";
import ModeArt from "./ModeArt";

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
  /** true = bisa dimainkan sekarang; false = "Segera Hadir". */
  available: boolean;
  /** Label badge khusus bila mode hanya sebagian bisa dimainkan
   *  (mis. Online: Draft Arena lokal bisa, vs pemain nyata belum). */
  badge?: string;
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
    // JUJUR: kartu ini membuka hub Online — di dalamnya hanya Draft Arena
    // lokal yang bisa dimainkan; semua mode vs pemain nyata berlabel
    // "Segera Hadir — Butuh Server" dan tidak bisa diklik. Karena itu
    // badge-nya BUKAN "Main Sekarang": mode ini hanya sebagian bisa
    // dimainkan, dan klik tidak pernah mengaktifkan laga vs nyata.
    badge: "Sebagian bisa dimainkan",
  },
  {
    id: "challenge",
    title: "Challenge",
    tagline: "Avoid Relegation · Underdog · World Cup",
    description:
      "Skenario menantang: selamat dari degradasi, krisis cedera, menangkan liga sebagai underdog, atau bawa timnas juara dunia.",
    info: "5 skenario bisa dimainkan",
    target: "challenge",
    available: true,
  },
  {
    id: "training",
    title: "Training & Practice",
    tagline: "Shooting · Free Kick · Penalty",
    description:
      "Asah kemampuan: latihan individu/tim/taktik, tembakan, tendangan bebas, penalti, dan latihan kiper.",
    info: "Latihan mengubah atribut",
    target: "training",
    available: true,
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
  },
] as const;

/** Kolom grid — dipakai keyboard ↑/↓ untuk lompat satu baris. */
const MODE_COLUMNS = 5;

export default function ModeSelector({
  onNavigate,
}: {
  onNavigate: (screen: GameScreen) => void;
}) {
  const [selected, setSelected] = useState(0);
  const mode = GAME_MODES[selected];

  const select = useCallback((index: number) => {
    setSelected(Math.max(0, Math.min(GAME_MODES.length - 1, index)));
  }, []);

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
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        select(selected + MODE_COLUMNS);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        select(selected - MODE_COLUMNS);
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
        <div className="cl-modes-heading">
          <p className="cl-modes-eyebrow">Pilih Mode</p>
          <h2 className="cl-modes-title">Mau main apa hari ini?</h2>
        </div>
        <div className="cl-modes-steppers">
          <button
            type="button"
            className="cl-modes-step"
            data-testid="modes-prev"
            aria-label="Mode sebelumnya"
            disabled={selected === 0}
            onClick={() => {
              gameSound.playClick();
              select(selected - 1);
            }}
          >
            ‹ Sebelumnya
          </button>
          <p className="cl-modes-hints" aria-label="Cara memilih mode">
            <span className="cl-modes-kbd">←</span>
            <span className="cl-modes-kbd">→</span>
            <span className="cl-modes-hint-text">Pilih</span>
            <span className="cl-modes-kbd">Enter</span>
            <span className="cl-modes-hint-text">Masuk</span>
          </p>
          <button
            type="button"
            className="cl-modes-step"
            data-testid="modes-next"
            aria-label="Mode berikutnya"
            disabled={selected === GAME_MODES.length - 1}
            onClick={() => {
              gameSound.playClick();
              select(selected + 1);
            }}
          >
            Berikutnya ›
          </button>
        </div>
      </header>

      {/* Grid semua mode — 9 kartu sekaligus, tanpa carousel terpotong */}
      <div
        className="cl-modes-grid"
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
            onClick={() => {
              setSelected(i);
              gameSound.playClick();
            }}
            onDoubleClick={() => activate(m)}
          >
            <span className="cl-mode-card-art" aria-hidden>
              <ModeArt id={m.id} />
            </span>
            <span className="cl-mode-card-body">
              <span className="cl-mode-card-title">{m.title}</span>
              <span className="cl-mode-card-tagline">{m.tagline}</span>
              {!m.available ? (
                <>
                  <span className="cl-mode-card-badge">Segera Hadir</span>
                  <span
                    className="cl-mode-card-note"
                    style={{ fontSize: 12, lineHeight: 1.5, color: "#a1a1aa" }}
                  >
                    Belum dibangun — pilih untuk lihat penjelasan
                  </span>
                </>
              ) : m.badge ? (
                <span className="cl-mode-card-badge">{m.badge}</span>
              ) : (
                <span className="cl-mode-card-badge cl-mode-card-badge-live">
                  Main Sekarang
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      {/* Action Bar bawah (gaya FM): detail mode terpilih + tombol masuk */}
      <section
        className="cl-modes-detail"
        aria-live="polite"
        data-testid="mode-detail"
      >
        <div className="cl-modes-detail-text">
          <h3>{mode.title}</h3>
          <p className="cl-modes-detail-desc">{mode.description}</p>
          <p className="cl-modes-detail-info">{mode.info}</p>
        </div>
        {mode.available ? (
          <GameButton
            variant="primary"
            size="lg"
            data-testid="mode-enter"
            onClick={() => activate(mode)}
          >
            {joinWithSpaces("Masuk", mode.title, "→")}
          </GameButton>
        ) : (
          <p className="cl-modes-coming" data-testid="mode-coming-soon">
            Segera Hadir — mode ini belum dibangun; tidak ada layar kosong
            atau permainan palsu di sini.
          </p>
        )}
      </section>

      <div className="cl-modes-dots" role="group" aria-label="Pilih mode">
        {GAME_MODES.map((m, i) => (
          <button
            key={m.id}
            type="button"
            className={i === selected ? "cl-modes-dot-active" : ""}
            aria-label={joinWithSpaces("Pilih", m.title)}
            aria-pressed={i === selected}
            onClick={() => select(i)}
          />
        ))}
      </div>
    </div>
  );
}
