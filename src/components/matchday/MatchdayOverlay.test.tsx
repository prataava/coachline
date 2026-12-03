// Unit test: tombol replay HARUS tersedia setelah full-time (Temuan 2,
// verifikasi live 3 Des 2026 — laga 3D Atlético 6–4 Real Madrid: tombol
// manual "Tonton replay 10 detik terakhir" ada selama laga, hilang saat
// full-time; panel full-time hanya menawarkan "Tutup").
//
// Mensimulasikan urutan akhir laga yang sebenarnya di level overlay:
// playing + riwayat > 5 -> gol terakhir -> auto-replay terbuka -> tutup
// replay -> full-time -> tutup panel full-time -> tombol manual ADA dan
// BISA DIKLIK serta benar-benar membuka panel replay. Plus varian gol
// terakhir tepat di 90:00 (auto-replay terbuka bersamaan panel full-time).
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola tests/unit/ui-kit.test.tsx).
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MatchdayOverlay from "./MatchdayOverlay";
import type { MatchEvent, MatchState } from "@/lib/engine/live/types";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// MatchdayOverlay (seperti komponen Next lain) tidak mengimpor React —
// jsx: preserve + runtime otomatis Next. Di bawah vitest/esbuild, JSX-nya
// dikompilasi ke React.createElement, jadi sediakan React sebagai global
// untuk modul komponen ini.
(globalThis as unknown as { React: typeof React }).React = React;

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  vi.useRealTimers();
});

function render(el: ReactElement) {
  if (!root) root = createRoot(container);
  act(() => {
    root!.render(el);
  });
  return container;
}

function click(el: Element | null | undefined) {
  expect(el).not.toBeNull();
  expect(el).not.toBeUndefined();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function manualReplayButton(): Element | null {
  return [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Tonton replay 10 detik terakhir"),
  ) ?? null;
}

function fulltimeCloseButton(): Element | null {
  const panel = container.querySelector('[data-testid="overlay-fulltime"]');
  return (
    [...(panel?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent?.trim() === "Tutup",
    ) ?? null
  );
}

function makeStats() {
  return {
    possession: [55, 45] as [number, number],
    shots: [12, 9] as [number, number],
    shotsOnTarget: [6, 4] as [number, number],
    xG: [1.8, 1.2] as [number, number],
    passAccuracy: [85, 80] as [number, number],
    tackles: [10, 12] as [number, number],
    interceptions: [8, 7] as [number, number],
    fouls: [9, 11] as [number, number],
    corners: [5, 3] as [number, number],
    offsides: [2, 1] as [number, number],
  };
}

function goalEvent(id: string, minute: number, second: number, description: string): MatchEvent {
  return { id, minute, second, type: "goal", team: 0, description };
}

function makeState(over: Partial<MatchState> & { events?: MatchEvent[] }): MatchState {
  return {
    clockSeconds: 0,
    phase: "playing",
    score: [0, 0],
    possession: 0,
    ball: { x: 52, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null },
    players: [],
    events: [],
    stats: makeStats(),
    ...over,
  };
}

/** Riwayat ~10 detik terakhir: n state dengan jam menanjak. */
function makeHistory(n: number, fromClock: number, phase: MatchState["phase"]): MatchState[] {
  return Array.from({ length: n }, (_, i) =>
    makeState({ clockSeconds: fromClock + i, phase, score: [6, 4] }),
  );
}

function overlayProps(state: MatchState, history: MatchState[]) {
  return {
    state,
    homeName: "Atlético Madrid",
    awayName: "Real Madrid",
    homeLineup: ["Oblak"],
    awayLineup: ["Courtois"],
    replayHistory: history,
  };
}

describe("MatchdayOverlay — replay setelah full-time (Temuan 2)", () => {
  it("urutan akhir laga: gol 89:30 -> auto-replay -> tutup replay -> full-time -> tutup panel -> tombol ADA, bisa diklik, membuka panel replay", () => {
    const goal = goalEvent("ev-10", 89, 30, "Gol! Julián Álvarez mencetak gol");
    const history = makeHistory(10, 5360, "playing");

    // 1. Laga berjalan, riwayat > 5: tombol manual ada.
    const playing = makeState({
      clockSeconds: 5365,
      phase: "playing",
      score: [5, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(playing, history)} />);
    expect(manualReplayButton()).not.toBeNull();
    expect(container.querySelector('[data-testid="overlay-replay"]')).toBeNull();

    // 2. Gol terakhir 89:30 -> auto-replay terbuka sendiri.
    const playingGoal = makeState({
      clockSeconds: 5372,
      phase: "playing",
      score: [6, 4],
      events: [goal],
    });
    const historyGoal = [...history, playingGoal];
    render(<MatchdayOverlay {...overlayProps(playingGoal, historyGoal)} />);
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
    expect(manualReplayButton()).toBeNull();

    // 3. Tutup replay -> laga lanjut, tombol manual kembali ada.
    const closeReplay = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Tutup replay"),
    );
    click(closeReplay);
    expect(container.querySelector('[data-testid="overlay-replay"]')).toBeNull();
    expect(manualReplayButton()).not.toBeNull();

    // 4. Full-time (jam 90:00, gol terakhir sudah 30 detik sim lalu):
    // panel full-time tampil DAN tombol manual tetap ada.
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [6, 4],
      events: [goal],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, [...historyGoal, fulltime])} />);
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="overlay-replay"]')).toBeNull();
    expect(manualReplayButton()).not.toBeNull();

    // 5. Tutup panel full-time saja TIDAK boleh menghilangkan tombol replay.
    click(fulltimeCloseButton());
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).toBeNull();
    expect(manualReplayButton()).not.toBeNull();

    // 6. Klik tombol manual -> panel replay benar-benar terbuka.
    click(manualReplayButton());
    const panel = container.querySelector('[data-testid="overlay-replay"]');
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain("REPLAY");
  });

  it("varian gol tepat di 90:00: auto-replay terbuka bersama panel full-time; setelah replay ditutup tombol manual muncul", () => {
    const goal = goalEvent("ev-10", 89, 59, "Gol! Antoine Griezmann mencetak gol");
    const history = makeHistory(10, 5385, "playing");
    const playing = makeState({
      clockSeconds: 5395,
      phase: "playing",
      score: [5, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(playing, history)} />);
    expect(manualReplayButton()).not.toBeNull();

    // Gol di tick yang sama dengan peluit akhir: full-time + auto-replay.
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [6, 4],
      events: [goal],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, [...history, fulltime])} />);
    // Replay HARUS bisa dibuka: entah panel auto-replay sudah terbuka,
    // atau tombol manual tersedia. Salah satu jalannya harus ada.
    const panelOpen = container.querySelector('[data-testid="overlay-replay"]') !== null;
    const buttonOpen = manualReplayButton() !== null;
    expect(panelOpen || buttonOpen).toBe(true);
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).not.toBeNull();
    // Tombol primer DI DALAM panel full-time tetap ada walau replay sedang
    // terbuka (auto-replay) — kondisinya hanya riwayat, bukan replayOpen.
    const inPanel = [...(container.querySelector('[data-testid="overlay-fulltime"]')?.querySelectorAll("button") ?? [])].find((b) =>
      b.textContent?.includes("Tonton Ulang Gol"),
    );
    expect(inPanel).not.toBeNull();

    // Bila panel auto-replay yang terbuka, menutupnya harus memunculkan tombol.
    if (panelOpen) {
      const closeReplay = [...container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Tutup replay"),
      );
      click(closeReplay);
      expect(container.querySelector('[data-testid="overlay-replay"]')).toBeNull();
      expect(manualReplayButton()).not.toBeNull();
    }

    // Tombol manual membuka panel replay.
    click(manualReplayButton());
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });

  it("full-time tanpa gol akhir: tombol manual langsung ada dan membuka replay", () => {
    const history = makeHistory(10, 5385, "playing");
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [2, 1],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, [...history, fulltime])} />);
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).not.toBeNull();
    expect(manualReplayButton()).not.toBeNull();
    click(manualReplayButton());
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });

  it("fase ended (bukan hanya fulltime): tombol manual tetap ada", () => {
    const history = makeHistory(10, 5385, "playing");
    const ended = makeState({
      clockSeconds: 5400,
      phase: "ended",
      score: [6, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(ended, [...history, ended])} />);
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).not.toBeNull();
    expect(manualReplayButton()).not.toBeNull();
  });

  it("regresi: tanpa riwayat (tampilan 2D) tombol replay tidak ada — perilaku lama dipertahankan", () => {
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [6, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, [])} />);
    expect(container.querySelector('[data-testid="overlay-fulltime"]')).not.toBeNull();
    expect(manualReplayButton()).toBeNull();
    // Panel full-time pun tidak menawarkan replay tanpa riwayat.
    const inPanel = [...(container.querySelector('[data-testid="overlay-fulltime"]')?.querySelectorAll("button") ?? [])].find((b) =>
      b.textContent?.includes("Tonton Ulang Gol"),
    );
    expect(inPanel ?? null).toBeNull();
  });

  it("regresi: riwayat <= 5 frame tombol tidak tampil (riwayat terlalu pendek)", () => {
    const short = makeHistory(5, 5395, "playing");
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [6, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, short)} />);
    expect(manualReplayButton()).toBeNull();
  });

  it("panel full-time sendiri menawarkan replay sebagai aksi primer", () => {
    const history = makeHistory(10, 5385, "playing");
    const fulltime = makeState({
      clockSeconds: 5400,
      phase: "fulltime",
      score: [6, 4],
      events: [],
    });
    render(<MatchdayOverlay {...overlayProps(fulltime, [...history, fulltime])} />);
    const panel = container.querySelector('[data-testid="overlay-fulltime"]');
    expect(panel).not.toBeNull();
    const inPanel = [...(panel?.querySelectorAll("button") ?? [])].find((b) =>
      b.textContent?.includes("Tonton Ulang Gol"),
    );
    expect(inPanel).not.toBeNull();
    click(inPanel ?? null);
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });
});

describe("MatchdayOverlay — replay di extra time & adu penalti (Batch B4)", () => {
  it("tombol manual tampil selama extratime dan penalties (bukan hanya playing/fulltime/ended)", () => {
    const historyET = makeHistory(10, 5400, "extratime");
    const et = makeState({ clockSeconds: 5410, phase: "extratime", score: [1, 1], events: [] });
    render(<MatchdayOverlay {...overlayProps(et, historyET)} />);
    expect(manualReplayButton()).not.toBeNull();
    click(manualReplayButton());
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });

  it("tombol manual tampil selama penalties dan membuka replay", () => {
    const history = makeHistory(10, 6300, "penalties");
    const pen = makeState({ clockSeconds: 6305, phase: "penalties", score: [1, 1], events: [] });
    render(<MatchdayOverlay {...overlayProps(pen, history)} />);
    expect(manualReplayButton()).not.toBeNull();
    click(manualReplayButton());
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });

  it("penalties: gol penalti TIDAK memicu auto-replay dan TIDAK menampilkan kartu GOOOL!", () => {
    const onReplayOpenChange = vi.fn();
    // Gol penalti baru (5 detik sim lalu) + riwayat > 5: sebelum B4,
    // efek auto-replay langsung membuka panel replay dan kartu gol tampil.
    const goal = goalEvent("ev-90", 105, 0, "Penalti masuk — Manchester United");
    const history = makeHistory(10, 6300, "penalties");
    const pen = makeState({
      clockSeconds: 6305,
      phase: "penalties",
      score: [2, 1],
      events: [goal],
    });
    render(
      <MatchdayOverlay
        {...overlayProps(pen, [...history, pen])}
        onReplayOpenChange={onReplayOpenChange}
      />,
    );
    // Kartu selebrasi tidak tampil (gol dicatat di panel shootout + log).
    expect(container.querySelector('[data-testid="overlay-goal"]')).toBeNull();
    // Panel replay tidak terbuka sendiri — dan loop tidak dijeda karenanya.
    expect(container.querySelector('[data-testid="overlay-replay"]')).toBeNull();
    expect(onReplayOpenChange).not.toHaveBeenCalledWith(true);
    // Tombol manual tetap tersedia (dibuka hanya bila pengguna menekannya).
    expect(manualReplayButton()).not.toBeNull();
  });

  it("penalties + riwayat <= 5: tombol manual tetap tidak tampil", () => {
    const short = makeHistory(5, 6300, "penalties");
    const pen = makeState({ clockSeconds: 6305, phase: "penalties", score: [1, 1], events: [] });
    render(<MatchdayOverlay {...overlayProps(pen, short)} />);
    expect(manualReplayButton()).toBeNull();
  });

  it("playing: gol biasa MASIH memicu auto-replay + kartu gol (regresi B4)", () => {
    const goal = goalEvent("ev-11", 45, 0, "Gol! Bruno Fernandes mencetak gol");
    const history = makeHistory(10, 2690, "playing");
    const playing = makeState({
      clockSeconds: 2695,
      phase: "playing",
      score: [1, 0],
      events: [goal],
    });
    render(<MatchdayOverlay {...overlayProps(playing, [...history, playing])} />);
    expect(container.querySelector('[data-testid="overlay-goal"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="overlay-replay"]')).not.toBeNull();
  });
});
