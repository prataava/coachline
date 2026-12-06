// Unit test: LiveMatchDay — layar laga live kaca (Rombak Total, Agen 2).
//
// Menegaskan: scoreboard kaca menampilkan skor/jam/fase dari state;
// strip statistik HANYA dari state.stats engine (tanpa angka karangan);
// panel pergantian memanggil onSubstitute induk dengan ID keluar/masuk;
// pengalih kamera + jeda/lanjutkan memanggil handler induk; tanpa state,
// semua stat tampil "—".
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola tests/unit/ui-kit.test.tsx).
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LiveMatchDay from "./LiveMatchDay";
import type { MatchEvent, MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Komponen Next mengompilasi JSX ke React.createElement — sediakan React
// sebagai global untuk modul komponen ini.
(globalThis as unknown as { React: typeof React }).React = React;

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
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

function byTestId(id: string): Element | null {
  return container.querySelector(`[data-testid="${id}"]`);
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

function makeState(over: Partial<MatchState> = {}): MatchState {
  return {
    clockSeconds: 2700,
    phase: "playing",
    score: [2, 1],
    possession: 0,
    ball: { x: 60, y: 30, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null },
    players: [
      {
        id: "p-out",
        team: 0,
        name: "Pemain Keluar",
        position: "CM",
        x: 50,
        y: 34,
        vx: 0,
        vy: 0,
        speed: 0,
        stamina: 62,
        hasBall: false,
      },
    ],
    events: [
      {
        id: "ev-1",
        minute: 23,
        second: 10,
        type: "goal",
        team: 0,
        description: "Gol! Striker mencetak gol",
      } as MatchEvent,
    ],
    stats: makeStats(),
    ...over,
  };
}

function makePlayer(id: string, name: string, detail: string): Player {
  return {
    id,
    name,
    clubId: "club-a",
    leagueId: "league-a",
    position: "CM",
    detail,
    number: 8,
    nationality: "Indonesia",
    dob: null,
    age: 24,
    overall: 75,
    potential: 80,
    attributes: {},
    fitness: 90,
    morale: 80,
    sharpness: 80,
    marketValue: 1000000,
  } as unknown as Player;
}

function baseProps(over: Partial<React.ComponentProps<typeof LiveMatchDay>> = {}) {
  return {
    state: makeState(),
    homeName: "Persija Jakarta",
    awayName: "Persib Bandung",
    score: [2, 1] as [number, number],
    clock: "45:00",
    phaseLabel: "Berlangsung",
    meta: "Stadion Utama · Cerah · Coach Mode",
    prematchDots: [],
    numbers: new Map<string, number | null>([
      ["p-out", 8],
      ["p-in", 10],
    ]),
    xiPlayers: [makePlayer("p-out", "Pemain Keluar", "CM")],
    benchPlayers: [makePlayer("p-in", "Pemain Masuk", "AM")],
    subsUsed: 1,
    maxSubs: 5,
    paused: false,
    disabled: false,
    onTogglePause: () => {},
    view: "2d" as const,
    onViewChange: () => {},
    onSubstitute: () => {},
    ...over,
  };
}

describe("LiveMatchDay — layar laga live kaca", () => {
  it("scoreboard menampilkan skor, jam, dan fase dari state (testid E2E dipertahankan)", () => {
    render(<LiveMatchDay {...baseProps()} />);
    expect(byTestId("live-matchday")).not.toBeNull();
    expect(byTestId("match-score")?.textContent).toContain("2 – 1");
    expect(byTestId("match-clock")?.textContent).toContain("45:00");
    expect(byTestId("live-scoreboard")?.textContent).toContain("Berlangsung");
    expect(byTestId("live-scoreboard")?.textContent).toContain("Persija Jakarta");
    expect(byTestId("live-scoreboard")?.textContent).toContain("Persib Bandung");
  });

  it("strip statistik HANYA dari state.stats engine — xG, penguasaan, tembakan, tepat sasaran, akurasi umpan", () => {
    render(<LiveMatchDay {...baseProps()} />);
    expect(byTestId("live-stat-xg")?.textContent).toContain("1.80 – 1.20");
    expect(byTestId("live-stat-possession")?.textContent).toContain("55% – 45%");
    expect(byTestId("live-stat-shots")?.textContent).toContain("12 – 9");
    expect(byTestId("live-stat-shots-on-target")?.textContent).toContain("6 – 4");
    expect(byTestId("live-stat-pass-accuracy")?.textContent).toContain("85% – 80%");
  });

  it("tanpa state: semua stat tampil '—' (tidak ada angka karangan)", () => {
    render(<LiveMatchDay {...baseProps({ state: null, score: [0, 0], clock: "00:00" })} />);
    for (const id of [
      "live-stat-xg",
      "live-stat-possession",
      "live-stat-shots",
      "live-stat-shots-on-target",
      "live-stat-pass-accuracy",
    ]) {
      expect(byTestId(id)?.textContent).toContain("—");
    }
    expect(byTestId("live-events-panel")?.textContent).toContain("Belum ada kejadian");
  });

  it("kejadian terakhir berasal dari state.events engine", () => {
    render(<LiveMatchDay {...baseProps()} />);
    expect(byTestId("live-events-panel")?.textContent).toContain(
      "Gol! Striker mencetak gol",
    );
  });

  it("panel pergantian: pilih keluar + masuk lalu Ganti memanggil onSubstitute induk", () => {
    const onSubstitute = vi.fn();
    render(<LiveMatchDay {...baseProps({ onSubstitute })} />);
    expect(byTestId("live-subs-panel")?.textContent).toContain("1/5 dipakai");

    // Pilih pemain keluar (GameSelect: klik tombol -> klik opsi).
    click(byTestId("live-sub-out"));
    const outOption = [...container.querySelectorAll('[role="option"]')].find((o) =>
      o.textContent?.includes("Pemain Keluar"),
    );
    click(outOption);
    // Pilih pemain masuk.
    click(byTestId("live-sub-in"));
    const inOption = [...container.querySelectorAll('[role="option"]')].find((o) =>
      o.textContent?.includes("Pemain Masuk"),
    );
    click(inOption);

    click(byTestId("live-sub-apply"));
    expect(onSubstitute).toHaveBeenCalledWith("p-out", "p-in");
  });

  it("jatah pergantian habis: tombol Ganti tidak ada, ada pesan habis", () => {
    render(<LiveMatchDay {...baseProps({ subsUsed: 5 })} />);
    expect(byTestId("live-subs-panel")?.textContent).toContain("Jatah pergantian habis");
    expect(byTestId("live-sub-apply")).toBeNull();
  });

  it("jeda/lanjutkan memanggil onTogglePause; label mengikuti paused", () => {
    const onTogglePause = vi.fn();
    render(<LiveMatchDay {...baseProps({ onTogglePause })} />);
    expect(byTestId("live-match-pause")?.textContent).toContain("Jeda");
    click(byTestId("live-match-pause"));
    expect(onTogglePause).toHaveBeenCalledTimes(1);

    render(<LiveMatchDay {...baseProps({ paused: true })} />);
    expect(byTestId("live-match-pause")?.textContent).toContain("Lanjutkan");
  });

  it("pengalih kamera 2D/3D memanggil onViewChange (testid E2E dipertahankan)", () => {
    const onViewChange = vi.fn();
    render(<LiveMatchDay {...baseProps({ onViewChange })} />);
    click(byTestId("view-3d"));
    expect(onViewChange).toHaveBeenCalledWith("3d");
    click(byTestId("view-2d"));
    expect(onViewChange).toHaveBeenCalledWith("2d");
  });
});
