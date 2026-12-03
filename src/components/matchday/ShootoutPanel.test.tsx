// Unit test: panel adu penalti (Batch B4) — skor penalti, ronde,
// penendang aktif + daftar tendangan, hanya saat phase "penalties".
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola MatchdayOverlay.test.tsx).
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ShootoutPanel from "./ShootoutPanel";
import type { MatchState } from "@/lib/engine/live/types";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// React global untuk JSX di bawah vitest/esbuild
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

function player(id: string, team: 0 | 1, name: string) {
  return {
    id, team, name, position: "MF",
    x: 52, y: 34, vx: 0, vy: 0, speed: 0, stamina: 90, hasBall: false,
  };
}

function makeShootoutState(round: number): MatchState {
  return {
    clockSeconds: 6300,
    phase: "penalties",
    score: [2, 2],
    possession: 0,
    ball: { x: 52, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null },
    players: [
      player("p1", 0, "Bruno Fernandes"),
      player("p2", 1, "Bukayo Saka"),
      player("p3", 0, "Marcus Rashford"),
    ],
    events: [],
    stats: {
      possession: [50, 50],
      shots: [10, 8],
      shotsOnTarget: [5, 4],
      xG: [1.5, 1.1],
      passAccuracy: [84, 81],
      tackles: [9, 11],
      interceptions: [7, 6],
      fouls: [8, 10],
      corners: [4, 3],
      offsides: [1, 2],
    },
    shootout: {
      score: [2, 1],
      round,
      currentTeam: 0,
      currentShooterId: "p3",
      currentShooterName: "Marcus Rashford",
      stage: "setup",
      kicks: [
        { team: 0, shooterId: "p1", result: "goal" },
        { team: 1, shooterId: "p2", result: "miss" },
        { team: 0, shooterId: "p1", result: "goal" },
        { team: 1, shooterId: "p2", result: "goal" },
      ],
    },
  };
}

describe("ShootoutPanel (Batch B4)", () => {
  it("menampilkan skor penalti, ronde, penendang aktif + daftar tendangan saat penalties", () => {
    render(
      <ShootoutPanel
        state={makeShootoutState(3)}
        homeName="Manchester United"
        awayName="Arsenal"
      />,
    );
    const panel = container.querySelector('[data-testid="shootout-panel"]');
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain("ADU PENALTI");
    expect(panel!.textContent).toContain("RONDE 3");
    expect(panel!.textContent).toContain("2 – 1");
    expect(panel!.textContent).toContain("Marcus Rashford");
    expect(panel!.textContent).toContain("Bruno Fernandes");
    expect(panel!.textContent).toContain("Bukayo Saka");
    expect(panel!.textContent).toContain("Meleset");
    expect(panel!.textContent).not.toContain("SUDDEN DEATH");
  });

  it("ronde 6+ dilabeli SUDDEN DEATH", () => {
    render(
      <ShootoutPanel
        state={makeShootoutState(7)}
        homeName="Manchester United"
        awayName="Arsenal"
      />,
    );
    const panel = container.querySelector('[data-testid="shootout-panel"]');
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain("RONDE 7");
    expect(panel!.textContent).toContain("SUDDEN DEATH");
  });

  it("tidak tampil bila fase bukan penalties (mis. fulltime setelah shootout selesai)", () => {
    const st = makeShootoutState(3);
    render(
      <ShootoutPanel
        state={{ ...st, phase: "fulltime" }}
        homeName="Manchester United"
        awayName="Arsenal"
      />,
    );
    expect(container.querySelector('[data-testid="shootout-panel"]')).toBeNull();
  });

  it("tidak tampil bila tidak ada shootout / state null", () => {
    const st = makeShootoutState(3);
    render(
      <ShootoutPanel
        state={{ ...st, shootout: null }}
        homeName="Manchester United"
        awayName="Arsenal"
      />,
    );
    expect(container.querySelector('[data-testid="shootout-panel"]')).toBeNull();
    render(
      <ShootoutPanel state={null} homeName="Manchester United" awayName="Arsenal" />,
    );
    expect(container.querySelector('[data-testid="shootout-panel"]')).toBeNull();
  });
});
