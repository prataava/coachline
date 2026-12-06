// Unit test: DirectScoreboard + DirectSubsPanel (Rombak Total, Agen M).
//
// Menegaskan: scoreboard menampilkan nama tim UTUH tanpa truncate
// (cacat D4 "Al-H…"), skor + jam + fase dari props, tombol Jeda/Keluar
// memanggil handler; panel pergantian menampilkan cadangan + riwayat
// event engine, tombol Ganti nonaktif sebelum kedua pemain dipilih,
// dan memanggil onSubstitute dengan ID keluar/masuk.
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola LiveMatchDay.test.tsx).
import React, { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DirectScoreboard from "./DirectScoreboard";
import DirectSubsPanel from "./DirectSubsPanel";
import type { MatchEvent, MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";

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

function makeState(over: Partial<MatchState> = {}): MatchState {
  return {
    clockSeconds: 4020,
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
        id: "ev-sub",
        minute: 62,
        second: 0,
        type: "substitution",
        team: 0,
        description: "Pergantian: Pemain Lama keluar, Pemain Baru masuk",
      } as MatchEvent,
    ],
    stats: {
      possession: [55, 45],
      shots: [12, 9],
      shotsOnTarget: [6, 4],
      xG: [1.8, 1.2],
      passAccuracy: [85, 80],
      tackles: [10, 12],
      interceptions: [8, 7],
      fouls: [9, 11],
      corners: [5, 3],
      offsides: [2, 1],
    } as MatchState["stats"],
    ...over,
  };
}

describe("DirectScoreboard", () => {
  it("nama tim tampil utuh tanpa truncate (D4) + skor/jam/fase", () => {
    render(
      <DirectScoreboard
        homeName="Persija Jakarta"
        awayName="Al-Hilal SFC"
        score={[2, 1]}
        clock="67:00"
        phaseLabel="Berlangsung"
        paused={false}
        onTogglePause={() => {}}
        onExit={() => {}}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("Al-Hilal SFC");
    expect(text).not.toContain("Al-H…");
    expect(byTestId("direct-score")?.textContent).toContain("2");
    expect(byTestId("direct-clock")?.textContent).toContain("67:00");
    expect(byTestId("direct-clock")?.textContent).toContain("Berlangsung");
  });

  it("tombol Jeda dan Keluar memanggil handler", () => {
    const onTogglePause = vi.fn();
    const onExit = vi.fn();
    render(
      <DirectScoreboard
        homeName="A"
        awayName="B"
        score={[0, 0]}
        clock="00:00"
        phaseLabel="Berlangsung"
        paused={false}
        onTogglePause={onTogglePause}
        onExit={onExit}
      />,
    );
    click(byTestId("direct-pause-top"));
    expect(onTogglePause).toHaveBeenCalledTimes(1);
    click(byTestId("direct-exit-top"));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("saat jeda tombol berubah jadi Lanjutkan", () => {
    render(
      <DirectScoreboard
        homeName="A"
        awayName="B"
        score={[0, 0]}
        clock="10:00"
        phaseLabel="Jeda"
        paused
        onTogglePause={() => {}}
        onExit={() => {}}
      />,
    );
    expect(byTestId("direct-pause-top")?.textContent).toContain("Lanjutkan");
  });
});

describe("DirectSubsPanel", () => {
  const xi = [makePlayer("p-out", "Pemain Keluar", "CM")];
  const bench = [makePlayer("p-in", "Pemain Baru", "ST")];

  it("menampilkan jatah, cadangan, dan riwayat pergantian dari event engine", () => {
    render(
      <DirectSubsPanel
        state={makeState()}
        homeXi={xi}
        bench={bench}
        subsUsed={1}
        maxSubs={5}
        onSubstitute={() => {}}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("1/5 dipakai");
    expect(text).toContain("Pemain Baru");
    expect(text).toContain("Pergantian: Pemain Lama keluar, Pemain Baru masuk");
    expect(byTestId("direct-subs-history")).not.toBeNull();
  });

  it("tombol Ganti nonaktif sebelum kedua pemain dipilih; aktif lalu memanggil onSubstitute", () => {
    const onSubstitute = vi.fn();
    render(
      <DirectSubsPanel
        state={makeState()}
        homeXi={xi}
        bench={bench}
        subsUsed={0}
        maxSubs={5}
        onSubstitute={onSubstitute}
      />,
    );
    const apply = byTestId("direct-sub-apply") as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    // GameSelect = dropdown custom (bukan <select>): klik tombolnya,
    // lalu klik option berdasarkan teks (pola LiveMatchDay.test.tsx).
    click(byTestId("direct-sub-out"));
    const outOption = [...container.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.includes("Pemain Keluar"),
    );
    click(outOption);
    click(byTestId("direct-sub-in"));
    const inOption = [...container.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.includes("Pemain Baru"),
    );
    click(inOption);
    expect(apply.disabled).toBe(false);
    click(apply);
    expect(onSubstitute).toHaveBeenCalledWith("p-out", "p-in");
  });

  it("tanpa state engine: pergantian tidak tersedia, tanpa angka karangan", () => {
    render(
      <DirectSubsPanel
        state={null}
        homeXi={xi}
        bench={bench}
        subsUsed={0}
        maxSubs={5}
        onSubstitute={() => {}}
      />,
    );
    expect(container.textContent).toContain("Menunggu match engine");
    expect(byTestId("direct-sub-apply")).toBeNull();
  });

  it("jatah habis: pesan jujur, tanpa tombol Ganti", () => {
    render(
      <DirectSubsPanel
        state={makeState()}
        homeXi={xi}
        bench={bench}
        subsUsed={5}
        maxSubs={5}
        onSubstitute={() => {}}
      />,
    );
    expect(container.textContent).toContain("Jatah pergantian habis");
    expect(byTestId("direct-sub-apply")).toBeNull();
  });
});
